/**
 * @module sidepanel/hooks/useRefreshSubject
 * @description Who the app's one refresh control is currently pointed at.
 *
 * @remarks
 * - The app has one refresh control, in the top bar, and its subject is whatever the panel is
 *   showing. Only the rung knows what "again" means for itself, so the rung registers it
 *   through {@link useRefreshSubject} and the chrome reads the current registration through
 *   {@link useCurrentRefreshSubject}.
 * - A module store rather than a context: the control lives in the panel top, which `App`
 *   renders as a sibling of every tab, so a provider inside `App`'s tree could not be read by
 *   `App`'s own body. `sidepanel/cache/entityCache` uses the same shape for panel-wide session
 *   state.
 * - Registrations form a stack in mount order and the innermost enabled one wins, because a
 *   detail rung nests over a list rung and popping it restores the list's subject. A rung keeps
 *   its place while hidden: a tab shown again enables the detail rung before the list (React
 *   runs child effects first), so ordering by enable time would hand the list the control.
 * - Callers gate `enabled` on the same `isActive` their fetches use, so a hidden rung never
 *   claims the control.
 * - Nothing here logs, and a subject carries a display name only, never an id.
 */
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

/** What the app-level refresh control acts on right now. */
export interface RefreshSubject {
  /**
   * What the control is pointed at, in the reader's words, such as `Payments Team`
   * or `the apps list`.
   *
   * Used **only** for the control's tooltip and accessible name
   * (`Refresh Payments Team`), never as visible label text in the chrome band:
   * that band describes the live Okta tab, not the entity being browsed.
   */
  name: string;
  /** Re-read whatever the rung is showing. Fired on press; never called on its own. */
  run: () => void;
}

/** A mounted rung's registration. The object identity is the stack token. */
interface Entry {
  /** `null` while the rung is hidden or has no subject, so the control passes it over. */
  name: string | null;
  /** Read at press time, so a rung may pass an inline closure without re-registering. */
  runRef: { current: () => void };
}

/** Registration stack, innermost last. */
let stack: Entry[] = [];
const listeners = new Set<() => void>();

/** The entry the chrome should act on, or `null` when no rung has claimed it. */
function currentEntry(): (Entry & { name: string }) | null {
  const claims = (entry: Entry): entry is Entry & { name: string } => entry.name !== null;
  return stack.filter(claims).pop() ?? null;
}

/** The published snapshot. Kept as a stable object so `useSyncExternalStore` settles. */
let snapshot: RefreshSubject | null = null;

/** Recompute the snapshot, preserving identity when nothing observable changed. */
function republish(): void {
  const entry = currentEntry();
  if (entry === null) {
    if (snapshot === null) return;
    snapshot = null;
  } else if (snapshot === null || snapshot.name !== entry.name) {
    snapshot = { name: entry.name, run: () => entry.runRef.current() };
  } else {
    // Same rung, same name: keep the identity so consumers memoized on the
    // subject do not re-render.
    return;
  }
  for (const listener of listeners) listener();
}

/** Subscribe to subject changes. */
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Read the current subject. */
function getSnapshot(): RefreshSubject | null {
  return snapshot;
}

/**
 * Declare what the app-level refresh control means on this rung.
 *
 * Registration is a stack entry for as long as the rung is mounted; the chrome acts
 * on the innermost one that is enabled and named. `run` is read through a ref at
 * press time, so an inline closure is fine and does not churn the registration.
 *
 * @param name - The subject, in the reader's words. See {@link RefreshSubject.name}.
 *   Pass `null` to register nothing (a rung with no answer yet).
 * @param run - Re-read whatever this rung is showing.
 * @param enabled - Whether this rung is the one on screen. Gate it on the same
 *   `isActive` the rung's fetches are gated on, or a hidden tab re-reads data
 *   nobody is looking at. Defaults to `true`.
 *
 * @example
 * ```ts
 * useRefreshSubject('the apps list', () => void loadApps(true), isActive);
 * ```
 */
export function useRefreshSubject(name: string | null, run: () => void, enabled = true): void {
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });

  const entryRef = useRef<Entry | null>(null);
  useEffect(() => {
    const entry: Entry = { name: null, runRef };
    entryRef.current = entry;
    stack = [...stack, entry];
    return () => {
      stack = stack.filter((candidate) => candidate !== entry);
      republish();
    };
  }, []);

  // After the mount effect above, so the entry exists; it changes in place.
  const claimed = enabled ? name : null;
  useEffect(() => {
    if (entryRef.current) entryRef.current.name = claimed;
    republish();
  }, [claimed]);
}

/**
 * The subject the app-level refresh control is currently pointed at.
 *
 * @returns The current subject, or `null` when no rung has claimed the control,
 *   in which case a press is the context re-probe alone.
 */
export function useCurrentRefreshSubject(): RefreshSubject | null {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Compose the app-level refresh press: the context half and the data half.
 *
 * The two halves are independent: re-probing page context says nothing about
 * whether the roster on screen is current, so both halves run on every press.
 *
 * @param refetchPageContext - The page-context engine's `refetch`.
 * @returns `subjectName` for the control's accessible name (`null` when no rung
 *   has claimed it) and `refresh`, the press handler.
 */
export function useAppRefresh(refetchPageContext: () => Promise<unknown> | void): {
  subjectName: string | null;
  refresh: () => void;
} {
  const subject = useCurrentRefreshSubject();
  const refresh = useCallback(() => {
    void refetchPageContext();
    subject?.run();
  }, [refetchPageContext, subject]);

  return { subjectName: subject?.name ?? null, refresh };
}
