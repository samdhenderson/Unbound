/**
 * @module shared/utils/oktaTabs
 * @description Picks which browser tab the panel works through: the Okta tab for an org, and
 * the Workflows tab beside it. Same window only.
 *
 * @see docs/architecture.md
 */

import { isOktaUrl, oktaOrgKeyOf, workflowsOriginFor } from './oktaUrl';

/** The Okta tab the panel is working through, and the org it was on when picked. */
export interface OktaTabInUse {
  tabId: number;
  /** From `oktaOrgKeyOf`. */
  orgKey: string;
}

/** The tab in front, else the most recently viewed, else the first. */
function mostRecentTab(tabs: chrome.tabs.Tab[]): chrome.tabs.Tab | null {
  const front = tabs.find((tab) => tab.active);
  if (front) return front;
  return tabs.reduce<chrome.tabs.Tab | null>(
    (best, tab) =>
      best === null || (tab.lastAccessed ?? 0) > (best.lastAccessed ?? 0) ? tab : best,
    null,
  );
}

/**
 * Pick the Okta tab to work through: the one in front, then the one in use, then the most
 * recently viewed, then the first. A Workflows tab is never picked.
 *
 * While the tab in use is still open but has left Okta, only another tab on the same org may
 * stand in for it, so the panel never moves to another org by itself.
 *
 * @param tabs - Every tab in the panel's window.
 */
export function pickOktaTab(
  tabs: chrome.tabs.Tab[],
  inUse: OktaTabInUse | null,
): chrome.tabs.Tab | null {
  const oktaTabs = tabs.filter((tab) => tab.id !== undefined && isOktaUrl(tab.url));
  const front = oktaTabs.find((tab) => tab.active);
  if (front) return front;

  if (inUse && tabs.some((tab) => tab.id === inUse.tabId)) {
    return (
      oktaTabs.find((tab) => tab.id === inUse.tabId) ??
      mostRecentTab(oktaTabs.filter((tab) => oktaOrgKeyOf(tab.url) === inUse.orgKey))
    );
  }
  return mostRecentTab(oktaTabs);
}

/**
 * Whether Chrome has unloaded the tab, so it holds no content script. The tab in front is never
 * asleep: Chrome loads it itself.
 */
export function isSleepingTab(tab: chrome.tabs.Tab): boolean {
  return !tab.active && (tab.discarded === true || tab.status === 'unloaded');
}

/**
 * The Workflows tab for an org in the current window, matched on its exact host.
 *
 * @returns `null` when none is open, or when the org has no known Workflows address.
 */
export async function findWorkflowsTab(orgOrigin: string): Promise<chrome.tabs.Tab | null> {
  const origin = workflowsOriginFor(orgOrigin);
  if (origin === null) return null;
  const tabs = await chrome.tabs.query({ currentWindow: true });
  return mostRecentTab(
    tabs.filter((tab) => {
      if (tab.id === undefined || !tab.url) return false;
      try {
        return new URL(tab.url).origin === origin;
      } catch {
        return false;
      }
    }),
  );
}
