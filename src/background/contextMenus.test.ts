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
    expect(calls).toEqual(['removeAll', 'create', 'create', 'create']);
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
