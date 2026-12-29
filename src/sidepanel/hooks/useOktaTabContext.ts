/**
 * @module sidepanel/hooks/useOktaTabContext
 * @description Generic engine behind the side panel's per-entity page-context hooks. It finds
 * the window's Okta tab (`pickOktaTab`), resolves its origin, delegates entity detection to a
 * caller-supplied `loadEntity`, and refetches (debounced) as the user navigates or switches tabs.
 *
 * @remarks
 * - Transient content-script failures retry with exponential backoff (at most `MAX_RETRIES`
 *   retries, capped at `MAX_RETRY_DELAY_MS`). A stale response never clobbers a newer one.
 * - The same-entity suppression latch is armed only after a successful probe, and a failure
 *   clears it, so the very next event for the same URL still refetches. A document (re)load
 *   (`status: 'complete'` with no `changeInfo.url`) forces a re-probe past the latch, because a
 *   reload means a brand-new content script.
 * - Every probe message races a deadline ({@link PROBE_TIMEOUT_MS}), so a reply that never
 *   arrives counts as a failed attempt.
 * - A tab event for the same tab and entity arriving while an attempt chain is in flight
 *   continues that chain's count instead of restarting it at zero, so the retry budget always
 *   runs out. A navigation to a different entity, or a different tab, starts a fresh chain.
 * - A background Okta tab that is not the one in use never triggers a probe. A sleeping tab is
 *   reloaded once, in the background, before it is probed, whether it was asleep when picked or
 *   fell asleep in use.
 * - A target on another org drops the old origin at once, so no read is filed under it.
 * - While `enabled` is `false`, or the panel is hidden, navigation events only record that a
 *   resync is owed. It runs once the hook is enabled again and the panel is visible.
 *
 * @see docs/architecture.md
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import type { MessageResponse } from '../../shared/types';
import { createLogger } from '../../shared/utils/logger';
import { isSleepingTab, pickOktaTab } from '../../shared/utils/oktaTabs';
import { isOktaUrl, oktaOrgKeyOf, oktaOriginOf } from '../../shared/utils/oktaUrl';
import {
  claimWake,
  getOktaTabInUse,
  releaseWake,
  replaceTabId,
  setOktaTabInUse,
} from './oktaTabInUse';

/** Liveness of the side panel's link to the target Okta tab. */
export type ConnectionStatus = 'connecting' | 'connected' | 'error';

/** Tools handed to an entity loader so it can talk to the content script. */
export interface EntityLoadContext {
  tabId: number;
  /** Send an action to the content script in the target tab. */
  sendToTab: <R>(action: string) => Promise<MessageResponse<R>>;
  /** True once a newer fetch has superseded this one; bail early if so. */
  isStale: () => boolean;
  log: ReturnType<typeof createLogger>;
}

/** Per-entity configuration for {@link useOktaTabContext}. */
export interface OktaTabContextConfig<T> {
  /** Logger scope, e.g. 'useGroupContext'. */
  scope: string;
  /** Initial data, also restored when no Okta tab is reachable (hard error). */
  initialData: T;
  /** Data to store after content-script comms fail past the retry budget. */
  commsFailedData: T;
  /**
   * Fetch the entity-specific state from the content script. Runs after a tab is
   * selected and the Okta origin has been resolved. Throwing triggers the retry
   * path; returning stores the data and marks the connection as connected.
   */
  loadEntity: (ctx: EntityLoadContext) => Promise<T>;
  /**
   * When `false`, navigation events only record that a resync is owed, run once the
   * hook is enabled again and the panel is visible. Defaults to `true`.
   */
  enabled?: boolean;
}

/** What {@link useOktaTabContext} returns to a per-entity wrapper hook. */
export interface OktaTabContext<T> {
  data: T;
  connectionStatus: ConnectionStatus;
  targetTabId: number | null;
  error: string | null;
  isLoading: boolean;
  /**
   * How many probes have landed (connected) since mount. Rises once per successful
   * probe, so a consumer can act on "the tab just answered again" without its own
   * tab listener.
   */
  landedProbes: number;
  refetch: () => Promise<void>;
  oktaOrigin: string | null;
}

// A freshly-loaded Okta page (or one orphaned by an extension reload) can take a
// moment before its `onMessage` listener is live, so the retry budget is generous.
const MAX_RETRIES = 5;
const MAX_RETRY_DELAY_MS = 4000;
const DEBOUNCE_MS = 150;
/**
 * Deadline for one content-script probe message. `chrome.tabs.sendMessage` has none
 * of its own, so a reply that never arrives would otherwise hold "Connecting" forever.
 */
const PROBE_TIMEOUT_MS = 8000;

/** Race a content-script message against {@link PROBE_TIMEOUT_MS}, clearing the timer when it settles. */
function withProbeDeadline<R>(message: Promise<R>, action: string): Promise<R> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Content script did not answer ${action} in time`)),
      PROBE_TIMEOUT_MS,
    );
  });
  return Promise.race([message, deadline]).finally(() => clearTimeout(timer));
}

/**
 * Reduce a tab URL to its entity identity: `origin + pathname + search`, without the
 * `#fragment`. Okta's in-page section tabs only change the fragment, so hash-only
 * navigation yields the same value and the engine can skip refetching.
 *
 * @returns `null` when no URL was given; the raw string if it cannot be parsed.
 */
function normalizeEntityUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

/**
 * Shared machinery for the side panel's page-context hooks. The per-entity hooks
 * (`useGroupContext`, `useUserContext`, `useOktaPageContext`) are thin wrappers that
 * supply `loadEntity` and rename `data`.
 *
 * @param config - Every field must be stable per hook instance; they are effect
 *   dependencies.
 */
export function useOktaTabContext<T>(config: OktaTabContextConfig<T>): OktaTabContext<T> {
  const { scope, initialData, commsFailedData, loadEntity, enabled = true } = config;
  const log = useRef(createLogger(scope)).current;

  const [data, setData] = useState<T>(initialData);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [targetTabId, setTargetTabId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [oktaOrigin, setOriginState] = useState<string | null>(null);
  const [landedProbes, setLandedProbes] = useState(0);

  // The tab this instance last targeted, for the listeners.
  const targetRef = useRef<number | null>(null);
  const moveTarget = useCallback((tabId: number | null) => {
    targetRef.current = tabId;
    setTargetTabId(tabId);
  }, []);

  // The origin last resolved, for a fetch that started before this render.
  const originRef = useRef<string | null>(null);
  const setOktaOrigin = useCallback((origin: string | null) => {
    originRef.current = origin;
    setOriginState(origin);
  }, []);

  // True while the window's tabs are being looked up, before a chain names its tab.
  const lookingUpRef = useRef(false);

  // Track in-flight requests so a stale fetch can't clobber a newer one.
  const fetchIdRef = useRef(0);
  // Entity URL (fragment-stripped) of the last *successful* fetch, to skip hash-only
  // navigation. Cleared on terminal failure: a failed attempt must never suppress a
  // later event for the same URL, or a disconnect becomes unrecoverable.
  const lastEntityUrlRef = useRef<string | null>(null);
  // Set when a navigation was observed while suppressed (hidden/disabled) and a
  // catch-up fetch is owed once the hook is enabled + visible again.
  const pendingResyncRef = useRef(false);
  // Pending backoff retry, so a manual refetch (or unmount) cancels it instead of
  // racing it.
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The attempt chain currently probing a tab: which tab and entity, and the attempt
  // number the next one would be. Cleared when the chain connects or gives up. A tab
  // event for the same tab + entity continues from here rather than from zero.
  const chainRef = useRef<{ tabId: number; entityUrl: string | null; nextAttempt: number } | null>(
    null,
  );

  const fetchContext = useCallback(
    async (retryCount = 0) => {
      // Cancel any scheduled retry: whoever called us owns the attempt chain now.
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      const currentFetchId = ++fetchIdRef.current;
      const isStale = () => currentFetchId !== fetchIdRef.current;
      // The tab in use is still open but off Okta: nothing to target, and still the same org.
      let sameOrg = false;
      lookingUpRef.current = true;

      try {
        log.debug('Fetching context', { attempt: retryCount + 1 });
        setIsLoading(true);
        setError(null);

        const currentWindow = await chrome.windows.getCurrent();
        const allTabsInWindow = await chrome.tabs.query({ windowId: currentWindow.id });

        // Before anything is acted on: a slow lookup must not undo a newer tab change.
        if (isStale()) {
          log.debug('Skipping stale request');
          return;
        }
        lookingUpRef.current = false;

        const inUse = getOktaTabInUse();
        const tab = pickOktaTab(allTabsInWindow, inUse);
        const orgKey = oktaOrgKeyOf(tab?.url);
        if (tab?.id === undefined || orgKey === null) {
          sameOrg = inUse !== null && allTabsInWindow.some((t) => t.id === inUse.tabId);
          if (!sameOrg) setOktaTabInUse(null);
          throw new Error('Please open an Okta admin page in this window');
        }
        const tabId = tab.id;

        setOktaTabInUse({ tabId, orgKey });
        if (originRef.current !== null && oktaOrgKeyOf(originRef.current) !== orgKey) {
          setOktaOrigin(null);
          setConnectionStatus('connecting');
        }
        moveTarget(tabId);

        if (isSleepingTab(tab) && claimWake(tabId)) {
          log.debug('Reloading a sleeping Okta tab', { tabId });
          // Not awaited: the retries below, and the load event, find the new content script.
          chrome.tabs.reload(tabId).catch(() => {
            log.debug('A sleeping Okta tab could not be reloaded', { tabId });
          });
        }

        const sendToTab = <R>(action: string): Promise<MessageResponse<R>> =>
          withProbeDeadline(chrome.tabs.sendMessage(tabId, { action }), action);

        chainRef.current = {
          tabId,
          entityUrl: normalizeEntityUrl(tab.url),
          nextAttempt: retryCount + 1,
        };

        try {
          // A chain continued by tab events can arrive here with its budget already
          // spent by attempts that were superseded before they could fail.
          if (retryCount > MAX_RETRIES) throw new Error('Probe retry budget spent');

          const originResponse = await sendToTab<string>('getOktaOrigin');
          if (isStale()) return;

          // The reply is a string from the content script; only an origin that parses
          // as an Okta org is kept.
          const origin = originResponse.success ? oktaOriginOf(originResponse.data) : null;
          if (origin) setOktaOrigin(origin);

          const entity = await loadEntity({ tabId, sendToTab, isStale, log });

          if (isStale()) return;

          // Arm the same-entity latch only now that the probe actually landed, so
          // hash-only navigation is skipped without ever suppressing recovery from
          // a failed attempt.
          lastEntityUrlRef.current = normalizeEntityUrl(tab.url);
          chainRef.current = null;
          releaseWake(tabId);
          setConnectionStatus('connected');
          setError(null);
          setData(entity);
          setLandedProbes((n) => n + 1);
        } catch {
          // Content script not yet listening (page still loading, or the script was
          // orphaned by an extension reload). Retry with capped exponential backoff.
          // Debug level: a transient miss the retry resolves is not noteworthy.
          // A superseded attempt (one that hung past its deadline after a newer
          // fetch started) must not schedule a retry over the newer chain's.
          if (isStale()) return;
          if (retryCount < MAX_RETRIES) {
            const delay = Math.min(Math.pow(2, retryCount) * 500, MAX_RETRY_DELAY_MS);
            log.debug('Content script not ready; retrying', {
              attempt: retryCount + 1,
              delayMs: delay,
            });
            retryTimerRef.current = setTimeout(() => fetchContext(retryCount + 1), delay);
            return; // Leave loading state until the retry settles.
          }

          // Unreachable after the full budget. `targetTabId` is left set so a
          // reconnect affordance knows which tab to reload.
          log.warn('Content script unreachable after retries', { attempts: retryCount + 1 });
          // Terminal failure: drop the latch so the next event for this same URL
          // (typically the user reloading the tab) is allowed through.
          lastEntityUrlRef.current = null;
          chainRef.current = null;
          setConnectionStatus('error');
          setData(commsFailedData);
          setError('Can’t reach the Okta tab — reload it to reconnect.');
        }
      } catch (err) {
        if (isStale()) return;
        lookingUpRef.current = false;
        // Fixed string and the error's class: its message can echo Okta field values.
        log.error('Context fetch failed', { name: err instanceof Error ? err.name : 'unknown' });
        // Terminal failure — see above; never leave a latch behind on a failure.
        lastEntityUrlRef.current = null;
        chainRef.current = null;
        setError(err instanceof Error ? err.message : 'Unknown error');
        setConnectionStatus('error');
        setData(initialData);
        if (!sameOrg) setOktaOrigin(null);
        // No reachable Okta tab — clear the target so a reconnect affordance
        // knows there is nothing to reload (vs. the comms-failure path above,
        // which keeps targetTabId set for exactly that reason).
        moveTarget(null);
      } finally {
        if (!isStale()) {
          setIsLoading(false);
        }
      }
    },
    // config values are stable per hook instance
    [scope, initialData, commsFailedData, loadEntity, log, moveTarget, setOktaOrigin],
  );

  // Mirror the latest enablement + fetcher into refs so the always-on listeners
  // read current values without being torn down and re-registered each render.
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const fetchContextRef = useRef(fetchContext);
  fetchContextRef.current = fetchContext;

  useEffect(() => {
    // Initial fetch, gated by enablement + panel visibility. When suppressed we
    // remember a sync is owed and run it once the panel is shown / re-enabled.
    if (enabledRef.current && !document.hidden) {
      fetchContextRef.current();
    } else {
      pendingResyncRef.current = true;
    }

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const debouncedFetch = (tabId: number, nextUrl?: string) => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        // An event for the tab + entity a chain is already probing continues that
        // chain's count, so repeated events cannot restart a failing chain forever.
        // A different tab or a different entity is a genuine change: start at zero.
        const chain = chainRef.current;
        const continues =
          chain !== null &&
          chain.tabId === tabId &&
          (nextUrl === undefined || normalizeEntityUrl(nextUrl) === chain.entityUrl);
        fetchContextRef.current(continues ? chain.nextAttempt : 0);
      }, DEBOUNCE_MS);
    };

    // Fetch only for a genuine entity change while active + visible; otherwise record
    // that a resync is owed. `force` bypasses the same-entity latch (a document reload
    // installs a new content script); the enabled/hidden deferral still applies.
    const requestFetch = (tabId: number, nextUrl?: string, force = false) => {
      // The latch speaks only for a settled panel on this very tab. While a probe is out, it
      // may be for another tab, and coming back here has to win.
      const settledHere =
        tabId === targetRef.current && !lookingUpRef.current && chainRef.current === null;
      if (
        !force &&
        settledHere &&
        nextUrl &&
        normalizeEntityUrl(nextUrl) === lastEntityUrlRef.current
      ) {
        return; // hash-only / same-page navigation — nothing to refetch
      }
      if (!enabledRef.current || document.hidden) {
        pendingResyncRef.current = true;
        return;
      }
      debouncedFetch(tabId, nextUrl);
    };

    // Refetch when the user navigates within, or switches to, an Okta tab.
    const handleTabUpdate = (
      tabId: number,
      changeInfo: { url?: string; status?: string; discarded?: boolean },
      tab: chrome.tabs.Tab,
    ) => {
      const target = targetRef.current;
      if (tabId === target && (changeInfo.discarded || changeInfo.status === 'unloaded')) {
        // Chrome put the tab in use to sleep and its content script went with it.
        requestFetch(tabId, undefined, true);
        return;
      }
      if (!changeInfo.url && changeInfo.status !== 'complete') return;
      if (tabId === target && !isOktaUrl(tab.url)) {
        // The tab in use left for a site that cannot answer for the org. Off Okta, Chrome
        // withholds the URL, so a missing one counts.
        // A tab standing in for it starts a chain of its own.
        chainRef.current = null;
        requestFetch(tabId, undefined, true);
        return;
      }
      // Another tab loading behind the one in front is not a reason to look again.
      if (target !== null && tabId !== target && !tab.active) return;
      if (isOktaUrl(tab.url)) {
        // A `complete` with no URL change is a document (re)load, which installs a
        // fresh content script: force past the latch, the exit path out of `error`.
        // Hash-only navigation arrives as `{ url }` with no status and stays suppressed.
        const isDocumentLoad = changeInfo.status === 'complete' && !changeInfo.url;
        requestFetch(tabId, changeInfo.url ?? tab.url, isDocumentLoad);
      }
    };

    const handleTabActivated = (activeInfo: { tabId: number; windowId: number }) => {
      chrome.tabs.get(activeInfo.tabId, (tab) => {
        // The tab can close before this answers.
        if (chrome.runtime.lastError || !tab) return;
        if (isOktaUrl(tab.url)) requestFetch(activeInfo.tabId, tab.url);
      });
    };

    const handleTabRemoved = (tabId: number, removeInfo: { isWindowClosing: boolean }) => {
      // The tab in use can have no target: one that went to Workflows is still the org's.
      const wasInUse = tabId === targetRef.current || tabId === getOktaTabInUse()?.tabId;
      if (!wasInUse || removeInfo.isWindowClosing) return;
      // Its probe can never answer, so whichever tab is next starts a chain of its own.
      if (chainRef.current?.tabId === tabId) chainRef.current = null;
      requestFetch(tabId, undefined, true);
    };

    const handleTabReplaced = (addedTabId: number, removedTabId: number) => {
      replaceTabId(addedTabId, removedTabId);
      if (removedTabId !== targetRef.current) return;
      moveTarget(addedTabId);
      // Chrome swaps the id when it unloads a tab, so the script behind it is gone.
      requestFetch(addedTabId, undefined, true);
    };

    // When the panel is shown again after being hidden, run any owed resync once.
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        enabledRef.current &&
        pendingResyncRef.current
      ) {
        pendingResyncRef.current = false;
        fetchContextRef.current();
      }
    };

    chrome.tabs.onUpdated.addListener(handleTabUpdate);
    chrome.tabs.onActivated.addListener(handleTabActivated);
    chrome.tabs.onRemoved.addListener(handleTabRemoved);
    chrome.tabs.onReplaced.addListener(handleTabReplaced);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      // Drop any in-flight backoff retry so it can't fire after unmount.
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      chrome.tabs.onUpdated.removeListener(handleTabUpdate);
      chrome.tabs.onActivated.removeListener(handleTabActivated);
      chrome.tabs.onRemoved.removeListener(handleTabRemoved);
      chrome.tabs.onReplaced.removeListener(handleTabReplaced);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
    // Registered once per hook instance; enablement/fetcher reached via refs.
  }, [moveTarget]);

  // Catch up an owed resync when the hook becomes enabled while the panel is shown.
  useEffect(() => {
    if (enabled && !document.hidden && pendingResyncRef.current) {
      pendingResyncRef.current = false;
      fetchContext();
    }
  }, [enabled, fetchContext]);

  return {
    data,
    connectionStatus,
    targetTabId,
    error,
    isLoading,
    landedProbes,
    refetch: fetchContext,
    oktaOrigin,
  };
}
