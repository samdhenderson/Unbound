/**
 * @module background/contextMenus
 * @description The right-click items: which exist, where each shows, and what a click does.
 *
 * @remarks
 * - A click opens the panel first, with nothing awaited before it, because Chrome only opens
 *   it inside the click. The request follows through `shared/contextRequest`.
 * - Highlighted text is never logged.
 *
 * @see docs/architecture.md
 */
import { lookupTextOf, putContextRequest, type ContextAction } from '../shared/contextRequest';
import { createLogger } from '../shared/utils/logger';
import { oktaEntityOf, type OktaUrlEntity } from '../shared/utils/oktaEntityUrl';

const log = createLogger('ContextMenus');

const OKTA_DOMAINS = ['okta.com', 'oktapreview.com', 'okta-emea.com'];
const onOkta = (...paths: string[]) =>
  OKTA_DOMAINS.flatMap((domain) => paths.map((path) => `https://*.${domain}${path}`));

/** Web pages only: these items must not show inside the extension's own pages. */
const ANY_WEB_PAGE = ['http://*/*', 'https://*/*'];

// Which pages and links an item shows on. `oktaEntityOf` still decides what was clicked.
const USER_URLS = onOkta('/admin/user*/00u*', '/admin/directory/people/00u*');
const GROUP_URLS = onOkta('/admin/group*/00g*');

/** What one click has to go on: the link clicked, if any, and the page it was on. */
interface Clicked {
  text: string | null;
  link: OktaUrlEntity | null;
  page: OktaUrlEntity | null;
}

interface MenuItem extends Omit<chrome.contextMenus.CreateProperties, 'onclick'> {
  id: string;
  /** What the panel is asked to do; `null` only opens it. */
  ask: (clicked: Clicked) => ContextAction | null;
}

const findUser =
  (destination: 'unbound' | 'okta-admin'): MenuItem['ask'] =>
  ({ text }) =>
    text ? { kind: 'find-user', text, destination } : null;

const open = (entity: OktaUrlEntity | null): ContextAction | null => {
  if (!entity) return null;
  const { kind, id, orgKey } = entity;
  return kind === 'user'
    ? { kind: 'open-user', userId: id, orgKey }
    : { kind: 'open-group', groupId: id, orgKey };
};

const compare = (user: OktaUrlEntity | null): ContextAction | null =>
  user?.kind === 'user' ? { kind: 'compare-users', userId: user.id, orgKey: user.orgKey } : null;

/** The page's user on the left, the link's on the right. */
const compareWithPage: MenuItem['ask'] = ({ link, page }) => {
  if (link?.kind !== 'user' || page?.kind !== 'user' || link.orgKey !== page.orgKey) return null;
  // The page's own user linked from their page: there is no second person yet.
  if (link.id === page.id) return compare(page);
  return { kind: 'compare-users', userId: page.id, withUserId: link.id, orgKey: page.orgKey };
};

const checkMembership: MenuItem['ask'] = ({ link, page }) => {
  if (!link || !page || link.orgKey !== page.orgKey) return null;
  const user = [link, page].find(({ kind }) => kind === 'user');
  const group = [link, page].find(({ kind }) => kind === 'group');
  if (!user || !group) return null;
  return { kind: 'check-membership', userId: user.id, groupId: group.id, orgKey: page.orgKey };
};

const OPEN_USER = 'Open user in Unbound';
const OPEN_GROUP = 'Open group in Unbound';
const COMPARE = 'Compare user with…';
const CHECK = 'Check group membership';

// A page and a link need an item each: Chrome requires every pattern an item names to match.
const ITEMS: MenuItem[] = [
  {
    id: 'openSidebar',
    title: 'Open Unbound for Okta',
    contexts: ['page'],
    documentUrlPatterns: onOkta('/*'),
    ask: () => null,
  },
  {
    id: 'findUserInUnbound',
    title: 'Find user in Unbound',
    contexts: ['selection'],
    documentUrlPatterns: ANY_WEB_PAGE,
    ask: findUser('unbound'),
  },
  {
    id: 'findUserInOktaAdmin',
    title: 'Find user in Okta Admin',
    contexts: ['selection'],
    documentUrlPatterns: ANY_WEB_PAGE,
    ask: findUser('okta-admin'),
  },
  {
    id: 'openPageUser',
    title: OPEN_USER,
    contexts: ['page'],
    documentUrlPatterns: USER_URLS,
    ask: ({ page }) => open(page),
  },
  {
    id: 'comparePageUser',
    title: COMPARE,
    contexts: ['page'],
    documentUrlPatterns: USER_URLS,
    ask: ({ page }) => compare(page),
  },
  {
    id: 'openPageGroup',
    title: OPEN_GROUP,
    contexts: ['page'],
    documentUrlPatterns: GROUP_URLS,
    ask: ({ page }) => open(page),
  },
  {
    id: 'openLinkUser',
    title: OPEN_USER,
    contexts: ['link'],
    documentUrlPatterns: ANY_WEB_PAGE,
    targetUrlPatterns: USER_URLS,
    ask: ({ link }) => open(link),
  },
  {
    id: 'compareLinkUser',
    title: COMPARE,
    contexts: ['link'],
    documentUrlPatterns: ANY_WEB_PAGE,
    targetUrlPatterns: USER_URLS,
    ask: ({ link }) => compare(link),
  },
  {
    id: 'compareLinkUserWithPage',
    title: 'Compare with the user on this page',
    contexts: ['link'],
    documentUrlPatterns: USER_URLS,
    targetUrlPatterns: USER_URLS,
    ask: compareWithPage,
  },
  {
    id: 'checkLinkUser',
    title: CHECK,
    contexts: ['link'],
    documentUrlPatterns: GROUP_URLS,
    targetUrlPatterns: USER_URLS,
    ask: checkMembership,
  },
  {
    id: 'openLinkGroup',
    title: OPEN_GROUP,
    contexts: ['link'],
    documentUrlPatterns: ANY_WEB_PAGE,
    targetUrlPatterns: GROUP_URLS,
    ask: ({ link }) => open(link),
  },
  {
    id: 'checkLinkGroup',
    title: CHECK,
    contexts: ['link'],
    documentUrlPatterns: USER_URLS,
    targetUrlPatterns: GROUP_URLS,
    ask: checkMembership,
  },
];

/** Create every item afresh. Chrome keeps items across updates, so old ones go first. */
export function registerContextMenus(): void {
  chrome.contextMenus.removeAll(() => {
    for (const { ask: _ask, ...item } of ITEMS) chrome.contextMenus.create(item);
  });
}

async function openPanel(windowId: number): Promise<void> {
  try {
    await chrome.sidePanel.open({ windowId });
    log.debug('Side panel opened from context menu');
  } catch {
    // A popup window has no side panel to open.
    log.warn('Side panel did not open from context menu', { windowId });
  }
}

/** Answer one click. */
export function handleContextMenuClick(
  info: chrome.contextMenus.OnClickData,
  tab?: chrome.tabs.Tab,
): void {
  if (!tab?.windowId || tab.windowId < 0) return;
  const item = ITEMS.find(({ id }) => id === info.menuItemId);
  if (!item) return;
  const { windowId } = tab;
  void openPanel(windowId);
  const action = item.ask({
    text: lookupTextOf(info.selectionText),
    link: oktaEntityOf(info.linkUrl),
    page: oktaEntityOf(info.pageUrl),
  });
  if (action) void putContextRequest(windowId, action);
}
