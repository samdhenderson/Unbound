/**
 * @module sidepanel/hooks/oktaTabInUse
 * @description The one Okta tab the panel is working through, and which sleeping tabs it has
 * already woken. Module state, so every `useOktaTabContext` instance agrees.
 *
 * @see docs/architecture.md
 */

import type { OktaTabInUse } from '../../shared/utils/oktaTabs';

let inUse: OktaTabInUse | null = null;
const wokenTabIds = new Set<number>();

export const getOktaTabInUse = (): OktaTabInUse | null => inUse;

export function setOktaTabInUse(next: OktaTabInUse | null): void {
  inUse = next;
}

/** Follow a tab Chrome gave a new id, which it can do when it discards one. */
export function replaceTabId(addedTabId: number, removedTabId: number): void {
  if (inUse?.tabId === removedTabId) inUse = { ...inUse, tabId: addedTabId };
  if (wokenTabIds.delete(removedTabId)) wokenTabIds.add(addedTabId);
}

/**
 * Claim the one background reload a sleeping tab gets.
 *
 * @returns `false` when it was already spent and the tab has not answered since.
 */
export function claimWake(tabId: number): boolean {
  if (wokenTabIds.has(tabId)) return false;
  wokenTabIds.add(tabId);
  return true;
}

/** The tab answered, so a later sleep earns a reload of its own. */
export function releaseWake(tabId: number): void {
  wokenTabIds.delete(tabId);
}

export function resetOktaTabInUse(): void {
  inUse = null;
  wokenTabIds.clear();
}
