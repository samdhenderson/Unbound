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
import { lookupTextOf, putContextRequest, type ContextRequest } from '../shared/contextRequest';
import { createLogger } from '../shared/utils/logger';

const log = createLogger('ContextMenus');

const OPEN_PANEL_ID = 'openSidebar';

/** The highlighted-text items, by menu id. */
const FIND_USER: Record<string, ContextRequest['destination']> = {
  findUserInUnbound: 'unbound',
  findUserInOktaAdmin: 'okta-admin',
};

/** Web pages only: these items must not show inside the extension's own pages. */
const ANY_WEB_PAGE = ['http://*/*', 'https://*/*'];

const ITEMS: chrome.contextMenus.CreateProperties[] = [
  {
    id: OPEN_PANEL_ID,
    title: 'Open Unbound for Okta',
    contexts: ['page'],
    documentUrlPatterns: [
      'https://*.okta.com/*',
      'https://*.oktapreview.com/*',
      'https://*.okta-emea.com/*',
    ],
  },
  {
    id: 'findUserInUnbound',
    title: 'Find user in Unbound',
    contexts: ['selection'],
    documentUrlPatterns: ANY_WEB_PAGE,
  },
  {
    id: 'findUserInOktaAdmin',
    title: 'Find user in Okta Admin',
    contexts: ['selection'],
    documentUrlPatterns: ANY_WEB_PAGE,
  },
];

/** Create every item afresh. Chrome keeps items across updates, so old ones go first. */
export function registerContextMenus(): void {
  chrome.contextMenus.removeAll(() => {
    for (const item of ITEMS) chrome.contextMenus.create(item);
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
  const { windowId } = tab;
  if (info.menuItemId === OPEN_PANEL_ID) {
    void openPanel(windowId);
    return;
  }
  const destination = FIND_USER[info.menuItemId];
  if (!destination) return;
  void openPanel(windowId);
  const text = lookupTextOf(info.selectionText);
  if (text) void putContextRequest(windowId, { kind: 'find-user', text, destination });
}
