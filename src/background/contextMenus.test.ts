/** Tests for the right-click items: registration, and what a click leaves for the panel. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleContextMenuClick, registerContextMenus } from './contextMenus';

const calls: string[] = [];
const create = vi.fn(() => calls.push('create'));
const removeAll = vi.fn((done: () => void) => {
  calls.push('removeAll');
  done();
});
const open = vi.fn(async () => {
  calls.push('open');
});
const set = vi.fn(async () => {
  calls.push('set');
});

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  Object.assign(chrome, { contextMenus: { create, removeAll }, sidePanel: { open } });
  vi.mocked(chrome.storage.session.set).mockImplementation(set as never);
});

const click = (menuItemId: string, selectionText?: string, windowId = 3) =>
  handleContextMenuClick(
    { menuItemId, selectionText } as chrome.contextMenus.OnClickData,
    { id: 7, windowId } as chrome.tabs.Tab,
  );

describe('registerContextMenus', () => {
  it('clears the old items before creating the new ones', () => {
    registerContextMenus();
    expect(calls[0]).toBe('removeAll');
    expect(calls.filter((call) => call === 'removeAll')).toHaveLength(1);
    const ids = (create.mock.calls as unknown as [{ id: string }][]).map(([{ id }]) => id);
    expect(ids).toHaveLength(12);
    expect(new Set(ids).size).toBe(12);
  });

  it('offers the find items on highlighted text on any web page', () => {
    registerContextMenus();
    for (const title of ['Find user in Unbound', 'Find user in Okta Admin']) {
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          title,
          contexts: ['selection'],
          documentUrlPatterns: ['http://*/*', 'https://*/*'],
        }),
      );
    }
  });
});

describe('handleContextMenuClick', () => {
  // Asserted with nothing awaited: Chrome opens the panel only inside the click itself.
  it('opens the panel before it leaves the request', () => {
    click('findUserInUnbound', 'Ada <ada@example.com>');
    expect(calls).toEqual(['open', 'set']);
    expect(open).toHaveBeenCalledWith({ windowId: 3 });
    expect(set).toHaveBeenCalledWith({
      context_request_3: expect.objectContaining({
        text: 'ada@example.com',
        destination: 'unbound',
      }),
    });
  });

  it('asks for Okta Admin from the Okta Admin item', () => {
    click('findUserInOktaAdmin', 'ada@example.com');
    expect(set).toHaveBeenCalledWith({
      context_request_3: expect.objectContaining({ destination: 'okta-admin' }),
    });
  });

  it('only opens the panel from the Okta page item', () => {
    click('openSidebar');
    expect(calls).toEqual(['open']);
  });

  it('does nothing for a click with no browser window', () => {
    click('findUserInUnbound', 'ada@example.com', -1);
    expect(calls).toEqual([]);
  });

  it('still leaves the request when the panel refuses to open', () => {
    open.mockRejectedValueOnce(new Error('no side panel'));
    click('findUserInUnbound', 'ada@example.com');
    expect(set).toHaveBeenCalledTimes(1);
  });
});

describe('entity items', () => {
  const ORG = 'https://example.okta.com';
  const ADA = '00uFAKE0000000000001';
  const GRACE = '00uFAKE0000000000002';
  const TEAM = '00gFAKE0000000000001';
  const userUrl = (id: string) => `https://example-admin.okta.com/admin/user/profile/view/${id}`;
  const GROUP_URL = `https://example-admin.okta.com/admin/group/${TEAM}`;

  const clickOn = (menuItemId: string, pageUrl: string, linkUrl?: string) =>
    handleContextMenuClick(
      { menuItemId, pageUrl, linkUrl } as chrome.contextMenus.OnClickData,
      { id: 7, windowId: 3 } as chrome.tabs.Tab,
    );
  const left = () =>
    (set.mock.calls as unknown as [Record<string, { at: number }>][]).map(([items]) => {
      const { at: _at, ...action } = items.context_request_3;
      return action;
    });

  it.each([
    ['openPageUser', userUrl(ADA), undefined, { kind: 'open-user', userId: ADA }],
    ['openPageGroup', GROUP_URL, undefined, { kind: 'open-group', groupId: TEAM }],
    ['comparePageUser', userUrl(ADA), undefined, { kind: 'compare-users', userId: ADA }],
    ['openLinkUser', GROUP_URL, userUrl(ADA), { kind: 'open-user', userId: ADA }],
    ['openLinkGroup', userUrl(ADA), GROUP_URL, { kind: 'open-group', groupId: TEAM }],
    [
      'openLinkUser',
      'https://help.example.com/ticket/1',
      userUrl(ADA),
      { kind: 'open-user', userId: ADA },
    ],
    ['compareLinkUser', GROUP_URL, userUrl(ADA), { kind: 'compare-users', userId: ADA }],
    [
      'compareLinkUserWithPage',
      userUrl(ADA),
      userUrl(GRACE),
      { kind: 'compare-users', userId: ADA, withUserId: GRACE },
    ],
    [
      'compareLinkUserWithPage',
      userUrl(ADA),
      `${userUrl(ADA)}#tab-groups`,
      { kind: 'compare-users', userId: ADA },
    ],
    [
      'checkLinkUser',
      GROUP_URL,
      userUrl(ADA),
      { kind: 'check-membership', userId: ADA, groupId: TEAM },
    ],
    [
      'checkLinkGroup',
      userUrl(ADA),
      GROUP_URL,
      { kind: 'check-membership', userId: ADA, groupId: TEAM },
    ],
  ])('%s on %s with link %s', (item, page, link, action) => {
    clickOn(item, page, link);
    expect(calls).toEqual(['open', 'set']);
    expect(left()).toEqual([{ ...action, orgKey: ORG }]);
  });

  it('only opens the panel when the page and the link are in different orgs', () => {
    clickOn('checkLinkUser', GROUP_URL, `https://other.okta.com/admin/user/${ADA}`);
    expect(calls).toEqual(['open']);
  });

  it('only opens the panel when the link names no well-formed id', () => {
    clickOn('openLinkUser', GROUP_URL, `${ORG}/admin/user/00uSHORT`);
    expect(calls).toEqual(['open']);
  });
});
