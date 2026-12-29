/**
 * @module sidepanel/flows/useWorkflowsTab
 * @description Follows the Workflows tab that belongs to the org in use, and whether it is
 * signed in. Asks Chrome about tabs only; it sends Okta nothing.
 *
 * @see docs/state-management.md
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createLogger } from '../../shared/utils/logger';
import { findWorkflowsTab, isSleepingTab } from '../../shared/utils/oktaTabs';
import { workflowsOriginFor } from '../../shared/utils/oktaUrl';
import type { WorkflowsTabState } from './flowsStore';

const log = createLogger('WorkflowsTab');

/** How long a read waits for a sleeping tab to load. The scheduler's own retries follow. */
const WAKE_TIMEOUT_MS = 15_000;

interface FoundTab {
  origin: string;
  tabId: number;
}

/** Whether the tab in use is still a tab on `origin` in the same window as `other`. */
async function stillThere(held: FoundTab, other: chrome.tabs.Tab): Promise<boolean> {
  try {
    const tab = await chrome.tabs.get(held.tabId);
    return (
      tab.windowId === other.windowId &&
      tab.url !== undefined &&
      new URL(tab.url).origin === held.origin
    );
  } catch {
    // Closed since: Chrome rejects an unknown tab id.
    return false;
  }
}

/** Reload a tab Chrome put to sleep, and wait until it has loaded. */
async function reloadAndWait(tabId: number): Promise<void> {
  let finish = () => {};
  const loaded = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const onUpdated = (updatedId: number, change: { status?: string }) => {
    if (updatedId === tabId && change.status === 'complete') finish();
  };
  const timer = setTimeout(finish, WAKE_TIMEOUT_MS);
  chrome.tabs.onUpdated.addListener(onUpdated);
  try {
    await chrome.tabs.reload(tabId);
    await loaded;
  } finally {
    clearTimeout(timer);
    chrome.tabs.onUpdated.removeListener(onUpdated);
  }
}

export interface WorkflowsTab {
  tab: WorkflowsTabState;
  open: () => void;
  /** Load the tab if Chrome put it to sleep, so it can answer. For a read, never a look. */
  wake: () => Promise<void>;
  /** Counts the tab's navigations. */
  visit: () => number;
  /** Record a 401 from a read sent during `visit`. Ignored once the tab has navigated. */
  markSignedOut: (visit: number) => void;
  markSignedIn: () => void;
}

export function useWorkflowsTab(oktaOrigin: string | null): WorkflowsTab {
  const origin = oktaOrigin === null ? null : workflowsOriginFor(oktaOrigin);
  const [found, setFound] = useState<FoundTab | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  // The same two facts for the listeners below, which outlive a render.
  const heldRef = useRef<FoundTab | null>(null);
  const signedOutRef = useRef(false);
  const visitRef = useRef(0);
  const wakingRef = useRef<{ tabId: number; done: Promise<void> } | null>(null);

  const setSignIn = useCallback((isSignedOut: boolean) => {
    signedOutRef.current = isSignedOut;
    setSignedOut(isSignedOut);
  }, []);

  useEffect(() => {
    if (oktaOrigin === null || origin === null) return undefined;
    let latest = 0;
    let stopped = false;

    const hold = (next: FoundTab | null) => {
      const held = heldRef.current;
      if (held?.tabId === next?.tabId && held?.origin === next?.origin) return;
      heldRef.current = next;
      visitRef.current += 1;
      setSignIn(false);
      setFound(next);
    };

    const refresh = async () => {
      const request = ++latest;
      let tab: chrome.tabs.Tab | null = null;
      try {
        tab = await findWorkflowsTab(oktaOrigin);
      } catch (error) {
        log.warn('Could not look for a Workflows tab', {
          name: error instanceof Error ? error.name : 'unknown',
        });
      }
      const held = heldRef.current;
      // A second Workflows tab coming forward must not end a run on the first.
      const keep =
        tab !== null &&
        held !== null &&
        held.origin === origin &&
        held.tabId !== tab.id &&
        !signedOutRef.current &&
        (await stillThere(held, tab));
      if (stopped || request !== latest || keep) return;
      hold(tab?.id === undefined ? null : { origin, tabId: tab.id });
    };

    const onUpdated = (tabId: number, change: { url?: string; status?: string }) => {
      if (change.url === undefined && change.status === undefined) return;
      const navigated = change.url !== undefined || change.status === 'loading';
      // A reload of ours is not the admin signing in again.
      const ours = tabId === wakingRef.current?.tabId;
      if (navigated && !ours && tabId === heldRef.current?.tabId) {
        visitRef.current += 1;
        setSignIn(false);
      }
      void refresh();
    };
    const onChanged = () => void refresh();

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onActivated.addListener(onChanged);
    chrome.tabs.onRemoved.addListener(onChanged);
    // Chrome can give a tab a new id when it puts it to sleep.
    chrome.tabs.onReplaced.addListener(onChanged);
    void refresh();
    return () => {
      stopped = true;
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onActivated.removeListener(onChanged);
      chrome.tabs.onRemoved.removeListener(onChanged);
      chrome.tabs.onReplaced.removeListener(onChanged);
    };
  }, [oktaOrigin, origin, setSignIn]);

  // `found` can still name the last org's tab for a render, so its origin is checked.
  const tabId = found !== null && found.origin === origin ? found.tabId : null;
  const tab = useMemo((): WorkflowsTabState => {
    if (oktaOrigin !== null && origin === null) return { status: 'unsupported' };
    if (tabId === null || origin === null) return { status: 'none' };
    return signedOut ? { status: 'signed-out', tabId } : { status: 'ready', tabId, origin };
  }, [oktaOrigin, origin, tabId, signedOut]);

  const open = useCallback(() => {
    if (origin === null) return;
    const show = async () => {
      try {
        if (tabId === null) await chrome.tabs.create({ url: origin });
        else await chrome.tabs.update(tabId, { active: true });
      } catch (error) {
        log.warn('Could not show the Workflows tab', {
          name: error instanceof Error ? error.name : 'unknown',
        });
      }
    };
    void show();
  }, [origin, tabId]);

  const wake = useCallback(async () => {
    if (tabId === null) return;
    try {
      if (wakingRef.current?.tabId !== tabId) {
        if (!isSleepingTab(await chrome.tabs.get(tabId))) return;
      }
      if (wakingRef.current?.tabId !== tabId) {
        const done = reloadAndWait(tabId).finally(() => {
          wakingRef.current = null;
        });
        wakingRef.current = { tabId, done };
      }
      await wakingRef.current.done;
    } catch (error) {
      // The read that follows says why the tab did not answer.
      log.warn('Could not wake the Workflows tab', {
        name: error instanceof Error ? error.name : 'unknown',
      });
    }
  }, [tabId]);

  const visit = useCallback(() => visitRef.current, []);
  const markSignedOut = useCallback(
    (during: number) => {
      if (during === visitRef.current) setSignIn(true);
    },
    [setSignIn],
  );
  const markSignedIn = useCallback(() => setSignIn(false), [setSignIn]);

  return { tab, open, wake, visit, markSignedOut, markSignedIn };
}
