import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useGroupContext } from './useGroupContext';
import { useUserContext } from './useUserContext';
import { useOktaPageContext } from './useOktaPageContext';

type SendResponse = { success: boolean; data?: unknown };

/** Grab the most recently registered listener from a mocked `addListener`. */
function lastListener<T>(addListener: unknown): T {
  const calls = (addListener as { mock: { calls: unknown[][] } }).mock.calls;
  return calls[calls.length - 1][0] as T;
}

/** Count of content-script messages sent so far (a proxy for "did we refetch"). */
function sendCount(): number {
  return (chrome.tabs.sendMessage as unknown as { mock: { calls: unknown[] } }).mock.calls.length;
}

/** Override document visibility (jsdom exposes both as read-only getters). */
function setVisibility(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  Object.defineProperty(document, 'hidden', { value: state === 'hidden', configurable: true });
}

/** Wait one debounce window plus slack, then let microtasks settle. */
const afterDebounce = () => new Promise((r) => setTimeout(r, 250));

/** Wire chrome.* mocks for a single active Okta tab, with a per-action responder. */
function mockOktaTab(responder: (action: string) => SendResponse, tabs?: unknown[]) {
  (chrome as unknown as { windows: unknown }).windows = {
    getCurrent: vi.fn().mockResolvedValue({ id: 1 }),
  };
  chrome.tabs.query = vi
    .fn()
    .mockResolvedValue(
      tabs ?? [{ id: 42, url: 'https://acme.okta.com/admin/groups', active: true }],
    );
  chrome.tabs.sendMessage = vi
    .fn()
    .mockImplementation((_tabId: number, msg: { action: string }) =>
      Promise.resolve(responder(msg.action)),
    ) as unknown as typeof chrome.tabs.sendMessage;
  chrome.tabs.get = vi.fn();
}

/**
 * The composition `App` runs: one engine, narrowed to the group on screen.
 * `useGroupContext` starts no probe of its own — it is a selector over the single
 * `useOktaPageContext` engine — so these cases drive the engine and assert the
 * narrowed result, along with its listener, latch and backoff machinery.
 */
const useGroupContextEngine = () => useGroupContext(useOktaPageContext());

const origin = (action: string): SendResponse =>
  action === 'getOktaOrigin'
    ? { success: true, data: 'https://acme.okta.com' }
    : { success: false };

describe('useOktaTabContext (via context hooks)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('useGroupContext connects and returns group info on a group page', async () => {
    mockOktaTab((action) => {
      if (action === 'getGroupInfo')
        return { success: true, data: { groupId: '00g1', groupName: 'Engineering' } };
      return origin(action);
    });

    const { result } = renderHook(() => useGroupContextEngine());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.connectionStatus).toBe('connected');
    expect(result.current.groupInfo).toEqual({ groupId: '00g1', groupName: 'Engineering' });
    expect(result.current.oktaOrigin).toBe('https://acme.okta.com');
    expect(result.current.targetTabId).toBe(42);
    expect(result.current.error).toBeNull();
  });

  it('keeps no origin when the tab answers with one that is not an Okta org', async () => {
    mockOktaTab((action) =>
      action === 'getOktaOrigin'
        ? { success: true, data: 'https://okta.com.evil.example.com' }
        : { success: false },
    );

    const { result } = renderHook(() => useGroupContextEngine());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.oktaOrigin).toBeNull();
  });

  it('reports connected-with-null when on Okta admin but not a group page', async () => {
    mockOktaTab(origin); // getGroupInfo → { success: false }

    const { result } = renderHook(() => useGroupContextEngine());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.connectionStatus).toBe('connected');
    expect(result.current.groupInfo).toBeNull();
  });

  it('surfaces an error when no Okta tab is open', async () => {
    mockOktaTab(origin, []); // no tabs in the window

    const { result } = renderHook(() => useUserContext());

    await waitFor(() => expect(result.current.connectionStatus).toBe('error'));
    expect(result.current.error).toMatch(/Okta admin page/);
    expect(result.current.userInfo).toBeNull();
  });

  it('useOktaPageContext detects a user page', async () => {
    mockOktaTab((action) => {
      if (action === 'getUserInfo')
        return { success: true, data: { userId: '00u1', userName: 'Jane Doe' } };
      return origin(action);
    });

    const { result } = renderHook(() => useOktaPageContext());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.pageType).toBe('user');
    expect(result.current.userInfo).toEqual({ userId: '00u1', userName: 'Jane Doe' });
    expect(result.current.groupInfo).toBeNull();
    expect(result.current.appInfo).toBeNull();
  });

  it('reports error (not a fake "connected") when the content script is unreachable', async () => {
    vi.useFakeTimers();
    try {
      (chrome as unknown as { windows: unknown }).windows = {
        getCurrent: vi.fn().mockResolvedValue({ id: 1 }),
      };
      chrome.tabs.query = vi
        .fn()
        .mockResolvedValue([{ id: 42, url: 'https://acme.okta.com/admin/groups', active: true }]);
      chrome.tabs.get = vi.fn();
      // Every message rejects, like a tab whose content script never loaded /
      // was orphaned by an extension reload.
      chrome.tabs.sendMessage = vi
        .fn()
        .mockRejectedValue(
          new Error('Could not establish connection. Receiving end does not exist.'),
        ) as unknown as typeof chrome.tabs.sendMessage;

      const { result } = renderHook(() => useGroupContextEngine());

      // Exhaust the full capped-backoff retry budget (~11.5s of timers). Wrapped
      // in act so React flushes the state updates fired from timer callbacks.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20000);
      });

      expect(result.current.connectionStatus).toBe('error');
      expect(result.current.groupInfo).toBeNull();
      expect(result.current.error).toMatch(/reconnect/i);
    } finally {
      vi.useRealTimers();
    }
  });

  it('useOktaPageContext falls back to admin when no entity is detected', async () => {
    mockOktaTab(origin); // all entity probes → { success: false }

    const { result } = renderHook(() => useOktaPageContext());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.pageType).toBe('admin');
    expect(result.current.connectionStatus).toBe('connected');
  });

  it('reports pageType "unknown" — never "admin" — when the probe never landed', async () => {
    // Why the two failure semantics stay two fields: `admin` is the successful
    // answer "an admin console page carrying no entity", so a probe that learnt
    // nothing must not claim it. A failed probe says it knows nothing.
    vi.useFakeTimers();
    try {
      (chrome as unknown as { windows: unknown }).windows = {
        getCurrent: vi.fn().mockResolvedValue({ id: 1 }),
      };
      chrome.tabs.query = vi
        .fn()
        .mockResolvedValue([{ id: 42, url: 'https://acme.okta.com/admin/groups', active: true }]);
      chrome.tabs.get = vi.fn();
      chrome.tabs.sendMessage = vi
        .fn()
        .mockRejectedValue(
          new Error('Could not establish connection. Receiving end does not exist.'),
        ) as unknown as typeof chrome.tabs.sendMessage;

      const { result } = renderHook(() => useOktaPageContext());
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20000);
      });

      expect(result.current.connectionStatus).toBe('error');
      expect(result.current.pageType).toBe('unknown');
    } finally {
      vi.useRealTimers();
    }
  });

  it('narrows the one engine to null on a non-group page, keeping tab + origin', async () => {
    // `useGroupContext` is a selector, not a probe: the group is dropped because
    // the page is a user page, while the transport state every feature tab consumes
    // comes straight through.
    mockOktaTab((action) => {
      if (action === 'getUserInfo')
        return { success: true, data: { userId: '00u1', userName: 'Jane Doe' } };
      return origin(action);
    });

    const { result } = renderHook(() => useGroupContextEngine());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.groupInfo).toBeNull();
    expect(result.current.connectionStatus).toBe('connected');
    expect(result.current.targetTabId).toBe(42);
    expect(result.current.oktaOrigin).toBe('https://acme.okta.com');
  });
});

describe('useOktaTabContext detection hygiene', () => {
  const groupResponder = (action: string): SendResponse =>
    action === 'getGroupInfo'
      ? { success: true, data: { groupId: '00g1', groupName: 'Engineering' } }
      : origin(action);

  beforeEach(() => {
    vi.clearAllMocks();
    setVisibility('visible');
  });

  afterEach(() => {
    setVisibility('visible');
  });

  it('does not refetch on a hash-only URL change', async () => {
    mockOktaTab(groupResponder); // initial tab url: .../admin/groups
    const { result } = renderHook(() => useGroupContextEngine());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const before = sendCount();
    const onUpdated = lastListener<
      (id: number, change: { url?: string }, tab: chrome.tabs.Tab) => void
    >(chrome.tabs.onUpdated.addListener);

    // Same page, new fragment — Okta's in-page section tabs.
    const hashUrl = 'https://acme.okta.com/admin/groups#assignments';
    onUpdated(42, { url: hashUrl }, { url: hashUrl } as chrome.tabs.Tab);

    await afterDebounce();
    expect(sendCount()).toBe(before);
  });

  it('refetches when navigating to a different entity URL', async () => {
    mockOktaTab(groupResponder);
    const { result } = renderHook(() => useGroupContextEngine());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const before = sendCount();
    const onUpdated = lastListener<
      (id: number, change: { url?: string }, tab: chrome.tabs.Tab) => void
    >(chrome.tabs.onUpdated.addListener);

    const nextUrl = 'https://acme.okta.com/admin/groups/00gOTHER';
    onUpdated(42, { url: nextUrl }, { url: nextUrl } as chrome.tabs.Tab);

    await waitFor(() => expect(sendCount()).toBeGreaterThan(before));
  });

  it('defers refetch while the panel is hidden and catches up when shown', async () => {
    mockOktaTab(groupResponder);
    const { result } = renderHook(() => useGroupContextEngine());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const before = sendCount();
    const onUpdated = lastListener<
      (id: number, change: { url?: string }, tab: chrome.tabs.Tab) => void
    >(chrome.tabs.onUpdated.addListener);

    // Hidden: a real navigation must NOT fetch.
    setVisibility('hidden');
    const nextUrl = 'https://acme.okta.com/admin/groups/00gHIDDEN';
    onUpdated(42, { url: nextUrl }, { url: nextUrl } as chrome.tabs.Tab);
    await afterDebounce();
    expect(sendCount()).toBe(before);

    // Shown again: exactly one catch-up fetch runs.
    setVisibility('visible');
    document.dispatchEvent(new globalThis.Event('visibilitychange'));
    await waitFor(() => expect(sendCount()).toBeGreaterThan(before));
  });
});

describe('useOktaTabContext reload recovery', () => {
  /** The tab URL `mockOktaTab` uses by default — the "same entity" for these tests. */
  const groupUrl = 'https://acme.okta.com/admin/groups';

  const groupResponder = (action: string): SendResponse =>
    action === 'getGroupInfo'
      ? { success: true, data: { groupId: '00g1', groupName: 'Engineering' } }
      : origin(action);

  type OnUpdated = (
    id: number,
    change: { url?: string; status?: string },
    tab: chrome.tabs.Tab,
  ) => void;

  /**
   * Wire chrome.* for one Okta tab whose content script never answers, mirroring a
   * page that is still loading or whose script was orphaned by an extension reload.
   * Returns the `sendMessage` mock so a test can later let it succeed ("tab reloaded").
   */
  function mockUnreachableTab() {
    (chrome as unknown as { windows: unknown }).windows = {
      getCurrent: vi.fn().mockResolvedValue({ id: 1 }),
    };
    chrome.tabs.query = vi.fn().mockResolvedValue([{ id: 42, url: groupUrl, active: true }]);
    chrome.tabs.get = vi.fn();
    const sendMessage = vi
      .fn()
      .mockRejectedValue(
        new Error('Could not establish connection. Receiving end does not exist.'),
      );
    chrome.tabs.sendMessage = sendMessage as unknown as typeof chrome.tabs.sendMessage;
    return sendMessage;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    setVisibility('visible');
  });

  afterEach(() => {
    setVisibility('visible');
    vi.useRealTimers();
  });

  it('recovers from error when the Okta tab is reloaded at the same URL', async () => {
    vi.useFakeTimers();
    const sendMessage = mockUnreachableTab();

    const { result } = renderHook(() => useGroupContextEngine());

    // Burn the whole retry budget so the hook lands in the terminal error state.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000);
    });
    expect(result.current.connectionStatus).toBe('error');

    // The user hits F5: a fresh content script is now listening.
    sendMessage.mockImplementation((_tabId: number, msg: { action: string }) =>
      Promise.resolve(groupResponder(msg.action)),
    );

    // Chrome reports a document load as `status: 'complete'` with NO changeInfo.url.
    const onUpdated = lastListener<OnUpdated>(chrome.tabs.onUpdated.addListener);
    await act(async () => {
      onUpdated(42, { status: 'complete' }, { url: groupUrl } as chrome.tabs.Tab);
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(result.current.connectionStatus).toBe('connected');
    expect(result.current.groupInfo).toEqual({ groupId: '00g1', groupName: 'Engineering' });
    expect(result.current.error).toBeNull();
  });

  it('re-probes on a same-URL document reload while already connected', async () => {
    mockOktaTab(groupResponder);
    const { result } = renderHook(() => useGroupContextEngine());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.connectionStatus).toBe('connected');

    const before = sendCount();
    const onUpdated = lastListener<OnUpdated>(chrome.tabs.onUpdated.addListener);

    onUpdated(42, { status: 'complete' }, { url: groupUrl } as chrome.tabs.Tab);

    await waitFor(() => expect(sendCount()).toBeGreaterThan(before));
  });

  it('does not latch the entity URL after a failed attempt', async () => {
    vi.useFakeTimers();
    mockUnreachableTab();

    const { result } = renderHook(() => useGroupContextEngine());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000);
    });
    expect(result.current.connectionStatus).toBe('error');

    const before = sendCount();
    const onUpdated = lastListener<OnUpdated>(chrome.tabs.onUpdated.addListener);

    // A plain (non-forced) event for the *same* entity URL still refetches, because
    // the failed attempt left no suppression latch behind.
    await act(async () => {
      onUpdated(42, { url: groupUrl }, { url: groupUrl } as chrome.tabs.Tab);
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(sendCount()).toBeGreaterThan(before);
  });

  it('gives up with an error, not "Connecting" forever, when probe replies never arrive', async () => {
    vi.useFakeTimers();
    const sendMessage = mockUnreachableTab();
    // The content script accepts the message and never answers.
    sendMessage.mockImplementation(() => new Promise(() => {}));

    const { result } = renderHook(() => useGroupContextEngine());

    // Six attempts at the 8s probe deadline plus ~11.5s of backoff.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(70000);
    });

    expect(result.current.connectionStatus).toBe('error');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.targetTabId).toBe(42);
  });

  it('does not restart a failing chain from zero on events for the same tab', async () => {
    vi.useFakeTimers();
    const sendMessage = mockUnreachableTab();
    sendMessage.mockImplementation(() => new Promise(() => {}));

    const { result } = renderHook(() => useGroupContextEngine());
    const onUpdated = lastListener<OnUpdated>(chrome.tabs.onUpdated.addListener);

    // The same tab keeps reporting loads mid-chain (every 5s, inside each 8s hang).
    // Each superseding attempt still spends the budget, so the chain must end.
    for (let i = 0; i < 30 && result.current.connectionStatus !== 'error'; i++) {
      await act(async () => {
        onUpdated(42, { status: 'complete' }, { url: groupUrl } as chrome.tabs.Tab);
        await vi.advanceTimersByTimeAsync(5000);
      });
    }

    expect(result.current.connectionStatus).toBe('error');
    expect(result.current.isLoading).toBe(false);
  });

  it('clears a pending backoff retry on unmount', async () => {
    vi.useFakeTimers();
    mockUnreachableTab();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { unmount } = renderHook(() => useGroupContextEngine());

    // Let the first attempt fail and schedule a backoff retry (first delay: 500ms).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    const afterFirstAttempt = sendCount();
    expect(afterFirstAttempt).toBeGreaterThan(0);

    unmount();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000);
    });

    expect(sendCount()).toBe(afterFirstAttempt);
    // Guards a retry timer firing after teardown. React 19 deleted the
    // "unmounted component" warning in favour of the act() one, so only the act()
    // message can actually fire and only it is named here.
    expect(
      consoleError.mock.calls.filter(([first]) => /not wrapped in act/i.test(String(first))),
    ).toEqual([]);
    consoleError.mockRestore();
  });
});

/**
 * The engine's dual-axis `enabled` gate, exercised through its one live caller:
 * `useUsersTabState` passes the Users tab's `isActive` to `useUserContext`.
 * (`useOktaPageContext`, the panel top's feed, takes no `enabled` — it is always on.)
 */
describe('useUserContext enablement', () => {
  const userResponder = (action: string): SendResponse =>
    action === 'getUserInfo'
      ? { success: true, data: { userId: '00u1', userName: 'Ada' } }
      : origin(action);

  beforeEach(() => {
    vi.clearAllMocks();
    setVisibility('visible');
  });

  afterEach(() => {
    setVisibility('visible');
  });

  /** Fire a real cross-entity navigation at the most recent `onUpdated` listener. */
  function navigateTo(url: string): void {
    const onUpdated = lastListener<
      (id: number, change: { url?: string }, tab: chrome.tabs.Tab) => void
    >(chrome.tabs.onUpdated.addListener);
    onUpdated(42, { url }, { url } as chrome.tabs.Tab);
  }

  it('re-detects on navigation while enabled', async () => {
    // An active Users tab must not go stale when the browser moves to another entity.
    mockOktaTab(userResponder);
    const { result } = renderHook(() => useUserContext(true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const before = sendCount();
    navigateTo('https://acme.okta.com/admin/users/00uOTHER');
    await waitFor(() => expect(sendCount()).toBeGreaterThan(before));
  });

  it('stays inert once disabled', async () => {
    // The engine's own contract: once disabled, a navigation must not move it.
    mockOktaTab(userResponder);
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useUserContext(enabled),
      { initialProps: { enabled: true } },
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    rerender({ enabled: false });
    const before = sendCount();
    navigateTo('https://acme.okta.com/admin/users/00uOTHER');
    await afterDebounce();
    expect(sendCount()).toBe(before);
  });

  it('stays inert while the panel is hidden, even though it is always enabled', async () => {
    // Always-enabled must not mean always-probing: a side panel nobody is looking
    // at costs nothing.
    mockOktaTab(userResponder);
    const { result } = renderHook(() => useUserContext(true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const before = sendCount();
    setVisibility('hidden');
    navigateTo('https://acme.okta.com/admin/users/00uHIDDEN');
    await afterDebounce();
    expect(sendCount()).toBe(before);

    setVisibility('visible');
    document.dispatchEvent(new globalThis.Event('visibilitychange'));
    await waitFor(() => expect(sendCount()).toBeGreaterThan(before));
  });
});

/** Which tab the panel works through as tabs come to the front, close, sleep and move. */
describe('useOktaTabContext tab choice', () => {
  const ACME = 'https://acme.okta.com';
  const OTHER = 'https://other.okta.com';
  type Tab = Partial<chrome.tabs.Tab> & { id: number };

  let tabs: Tab[];
  /** Tabs whose content script does not answer. */
  let silent: Set<number>;
  let reload: ReturnType<typeof vi.fn>;

  const originOf = (id: number) => new URL(tabs.find((t) => t.id === id)?.url ?? ACME).origin;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    setVisibility('visible');
    silent = new Set();
    mockOktaTab(origin);
    chrome.tabs.query = vi.fn(async () => tabs.map((t) => ({ ...t }))) as never;
    chrome.tabs.get = vi.fn((id: number, done: (tab?: Tab) => void) =>
      done(tabs.find((t) => t.id === id)),
    ) as never;
    chrome.tabs.sendMessage = vi.fn(async (id: number, msg: { action: string }) => {
      if (silent.has(id)) throw new Error('Receiving end does not exist.');
      return msg.action === 'getOktaOrigin'
        ? { success: true, data: originOf(id) }
        : { success: false };
    }) as never;
    reload = vi.fn(async () => {});
    chrome.tabs.reload = reload as never;
  });

  afterEach(() => vi.useRealTimers());

  const settle = (ms = 1000) => act(() => vi.advanceTimersByTimeAsync(ms));

  async function mount() {
    const view = renderHook(() => useOktaPageContext());
    await settle();
    return view.result;
  }

  function toFront(id: number) {
    tabs = tabs.map((t) => ({ ...t, active: t.id === id }));
    lastListener<(info: { tabId: number; windowId: number }) => void>(
      chrome.tabs.onActivated.addListener,
    )({ tabId: id, windowId: 1 });
  }

  function updated(id: number, change: { url?: string; status?: string; discarded?: boolean }) {
    lastListener<(id: number, change: object, tab: Tab) => void>(chrome.tabs.onUpdated.addListener)(
      id,
      change,
      tabs.find((t) => t.id === id) as Tab,
    );
  }

  function close(id: number) {
    tabs = tabs.filter((t) => t.id !== id);
    lastListener<(id: number, info: { isWindowClosing: boolean }) => void>(
      chrome.tabs.onRemoved.addListener,
    )(id, { isWindowClosing: false });
  }

  it('connects to the Okta tab behind another site', async () => {
    tabs = [
      { id: 9, active: true },
      { id: 1, url: `${ACME}/admin` },
    ];
    const result = await mount();
    expect(result.current.connectionStatus).toBe('connected');
    expect(result.current.targetTabId).toBe(1);
    expect(result.current.oktaOrigin).toBe(ACME);
  });

  it('keeps its org while another site is in front, through a refresh and a background load', async () => {
    tabs = [
      { id: 2, url: `${OTHER}/admin`, lastAccessed: 99 },
      { id: 1, url: `${ACME}/admin`, active: true, lastAccessed: 5 },
      { id: 9 },
    ];
    const result = await mount();

    toFront(9);
    await settle();
    updated(2, { status: 'complete' });
    await settle();
    await act(() => result.current.refetch());

    expect(result.current.targetTabId).toBe(1);
    expect(result.current.oktaOrigin).toBe(ACME);
  });

  it('follows another org’s tab when it comes to the front', async () => {
    tabs = [
      { id: 1, url: `${ACME}/admin`, active: true },
      { id: 2, url: `${OTHER}/admin` },
    ];
    const result = await mount();
    toFront(2);
    await settle();
    expect(result.current.targetTabId).toBe(2);
    expect(result.current.oktaOrigin).toBe(OTHER);
  });

  it('moves to the next Okta tab when the one in use closes, and says so when none is left', async () => {
    tabs = [
      { id: 9, active: true },
      { id: 1, url: `${ACME}/admin`, lastAccessed: 9 },
      { id: 2, url: `${OTHER}/admin`, lastAccessed: 1 },
    ];
    const result = await mount();
    expect(result.current.targetTabId).toBe(1);

    close(1);
    await settle();
    expect(result.current.targetTabId).toBe(2);
    expect(result.current.oktaOrigin).toBe(OTHER);

    close(2);
    await settle();
    expect(result.current.targetTabId).toBeNull();
    expect(result.current.oktaOrigin).toBeNull();
    expect(result.current.connectionStatus).toBe('error');
  });

  it('passes over a Workflows tab in front', async () => {
    tabs = [
      { id: 3, url: 'https://acme.workflows.okta.com/app/folders' },
      { id: 1, url: `${ACME}/admin`, active: true },
    ];
    const result = await mount();
    toFront(3);
    await settle();
    expect(result.current.targetTabId).toBe(1);
  });

  it('stops using a tab that goes to Workflows, without moving to another org', async () => {
    tabs = [
      { id: 1, url: `${ACME}/admin`, active: true },
      { id: 2, url: `${OTHER}/admin`, lastAccessed: 99 },
    ];
    const result = await mount();

    tabs[0].url = 'https://acme.workflows.okta.com/app/folders';
    updated(1, { status: 'complete' });
    await settle();
    expect(result.current.targetTabId).toBeNull();
    expect(result.current.connectionStatus).toBe('error');
    // Still the same org, so nothing the reader selected on it is dropped.
    expect(result.current.oktaOrigin).toBe(ACME);

    tabs[0].url = `${ACME}/admin`;
    updated(1, { status: 'complete' });
    await settle();
    expect(result.current.targetTabId).toBe(1);
    expect(result.current.connectionStatus).toBe('connected');
  });

  it('moves on when a tab that went to Workflows closes', async () => {
    tabs = [
      { id: 1, url: `${ACME}/admin`, active: true },
      { id: 2, url: `${OTHER}/admin` },
      { id: 9 },
    ];
    const result = await mount();
    tabs[0].url = 'https://acme.workflows.okta.com/app/folders';
    updated(1, { status: 'complete' });
    await settle();
    expect(result.current.targetTabId).toBeNull();

    close(1);
    await settle();
    expect(result.current.targetTabId).toBe(2);
    expect(result.current.oktaOrigin).toBe(OTHER);
  });

  it('moves to another tab on the org when the one in use leaves Okta', async () => {
    tabs = [
      { id: 1, url: `${ACME}/admin`, active: true },
      { id: 2, url: `${ACME}/admin/users` },
      { id: 3, url: `${OTHER}/admin`, lastAccessed: 99 },
    ];
    const result = await mount();
    // Off Okta, Chrome withholds the tab's URL.
    tabs[0].url = undefined;
    updated(1, { status: 'complete' });
    await settle();
    expect(result.current.targetTabId).toBe(2);
    expect(result.current.connectionStatus).toBe('connected');

    tabs[1].url = undefined;
    updated(2, { status: 'complete' });
    await settle();
    expect(result.current.targetTabId).toBeNull();
    expect(result.current.connectionStatus).toBe('error');
    expect(result.current.oktaOrigin).toBe(ACME);
  });

  it('gives the tab that stands in its own tries, not what the last one had left', async () => {
    tabs = [
      { id: 1, url: `${ACME}/admin`, active: true },
      { id: 2, url: `${ACME}/admin/users` },
    ];
    silent.add(1);
    silent.add(2);
    const result = await mount();
    await settle(9000);
    expect(result.current.connectionStatus).toBe('connecting');

    tabs[0].url = undefined;
    updated(1, { status: 'complete' });
    await settle(4000);
    expect(result.current.targetTabId).toBe(2);
    silent.clear();
    await settle(4000);
    expect(result.current.connectionStatus).toBe('connected');
  });

  it('drops the old org’s origin while another org’s tab has not answered', async () => {
    tabs = [
      { id: 9, active: true },
      { id: 1, url: `${ACME}/admin` },
      { id: 2, url: `${OTHER}/admin`, discarded: true },
    ];
    const result = await mount();
    expect(result.current.oktaOrigin).toBe(ACME);

    silent.add(2);
    close(1);
    await settle();
    expect(result.current.targetTabId).toBe(2);
    expect(result.current.oktaOrigin).toBeNull();
    expect(result.current.connectionStatus).toBe('connecting');

    await settle(20000);
    expect(result.current.connectionStatus).toBe('error');
    expect(result.current.oktaOrigin).toBeNull();
  });

  it.each([
    ['keeps its id', { discarded: true }],
    ['reports it unloaded', { status: 'unloaded' }],
  ])('wakes the tab in use when it falls asleep and Chrome %s', async (_case, change) => {
    tabs = [
      { id: 9, active: true },
      { id: 1, url: `${ACME}/admin` },
    ];
    const result = await mount();
    expect(result.current.connectionStatus).toBe('connected');

    tabs[1].discarded = true;
    silent.add(1);
    updated(1, change);
    await settle(200);
    expect(reload).toHaveBeenCalledExactlyOnceWith(1);

    tabs[1].discarded = false;
    silent.clear();
    updated(1, { status: 'complete' });
    await settle();
    expect(result.current.connectionStatus).toBe('connected');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('wakes the tab in use when it falls asleep under a new id', async () => {
    tabs = [
      { id: 9, active: true },
      { id: 1, url: `${ACME}/admin` },
    ];
    await mount();
    tabs[1] = { id: 11, url: `${ACME}/admin`, discarded: true };
    silent.add(11);
    act(() =>
      lastListener<(added: number, removed: number) => void>(chrome.tabs.onReplaced.addListener)(
        11,
        1,
      ),
    );
    await settle(200);
    expect(reload).toHaveBeenCalledExactlyOnceWith(11);
  });

  it('reloads a sleeping tab once and uses it when it wakes', async () => {
    tabs = [
      { id: 9, active: true },
      { id: 1, url: `${ACME}/admin`, discarded: true },
    ];
    silent.add(1);
    const result = await mount();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith(1);

    tabs[1].discarded = false;
    silent.clear();
    updated(1, { status: 'complete' });
    await settle();
    expect(result.current.connectionStatus).toBe('connected');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload a sleeping tab again while it stays silent', async () => {
    tabs = [
      { id: 9, active: true },
      { id: 1, url: `${ACME}/admin`, discarded: true },
    ];
    silent.add(1);
    const result = await mount();
    await settle(20000);
    expect(result.current.connectionStatus).toBe('error');
    await act(() => result.current.refetch());
    await settle(20000);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('never reloads an awake tab that does not answer', async () => {
    tabs = [
      { id: 9, active: true },
      { id: 1, url: `${ACME}/admin`, discarded: false },
    ];
    silent.add(1);
    const result = await mount();
    await settle(20000);
    expect(result.current.connectionStatus).toBe('error');
    expect(reload).not.toHaveBeenCalled();
  });

  it('follows the tab in use when Chrome gives it a new id', async () => {
    tabs = [
      { id: 9, active: true },
      { id: 1, url: `${ACME}/admin`, lastAccessed: 5 },
      { id: 2, url: `${OTHER}/admin`, lastAccessed: 1 },
    ];
    const result = await mount();
    tabs[1].id = 11;
    tabs[2].lastAccessed = 99;
    act(() =>
      lastListener<(added: number, removed: number) => void>(chrome.tabs.onReplaced.addListener)(
        11,
        1,
      ),
    );
    expect(result.current.targetTabId).toBe(11);
    await act(() => result.current.refetch());
    expect(result.current.targetTabId).toBe(11);
  });

  it('lets a newer tab change win over a slow lookup', async () => {
    tabs = [
      { id: 1, url: `${ACME}/admin`, active: true },
      { id: 2, url: `${OTHER}/admin` },
    ];
    const result = await mount();

    // The lookup for the second tab answers late, still naming it as the one in front.
    let answerLate: (tabs: Tab[]) => void = () => {};
    const late = new Promise<Tab[]>((resolve) => (answerLate = resolve));
    (chrome.tabs.query as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(() => late);
    toFront(2);
    const asSeenThen = tabs.map((t) => ({ ...t }));
    await settle(200);

    // Back to the first tab, at the very page the panel last read.
    toFront(1);
    await settle();
    await act(async () => answerLate(asSeenThen));
    await settle();

    expect(result.current.targetTabId).toBe(1);
    expect(result.current.oktaOrigin).toBe(ACME);
    expect(result.current.connectionStatus).toBe('connected');
  });

  it('does not let a late "no Okta tab" lookup disconnect the tab found since', async () => {
    tabs = [{ id: 9, active: true }];
    let answerLate: (tabs: Tab[]) => void = () => {};
    const late = new Promise<Tab[]>((resolve) => (answerLate = resolve));
    (chrome.tabs.query as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(() => late);
    const result = await mount();

    tabs = [...tabs, { id: 1, url: `${ACME}/admin` }];
    toFront(1);
    await settle();
    await act(async () => answerLate([{ id: 9, active: true }]));

    expect(result.current.targetTabId).toBe(1);
    expect(result.current.connectionStatus).toBe('connected');
  });
});
