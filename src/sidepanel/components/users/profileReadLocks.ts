/**
 * @module sidepanel/components/users/profileReadLocks
 * @description Which locked attributes the Profile pane names outside edit mode: only those an
 * outside source owns, and only once the reads behind that claim have settled. See docs/claims.md.
 */
import type { AttributeEditability, LockReason, LockedEditability } from './profileEditability';

/** The reasons that say who owns a value. The rest lock on every user and would be noise. */
const OWNERSHIP_REASONS: ReadonlySet<LockReason> = new Set([
  'externally-mastered',
  'account-mastered',
]);

/**
 * The read-mode lock for one verdict, or `undefined` for no chip.
 *
 * @param sourcesSettled - Whether the user's profile-source read has finished, done or failed.
 *   Until then a lock held for want of it is withheld rather than shown.
 */
export function readModeLock(
  editability: AttributeEditability,
  sourcesSettled: boolean,
): LockedEditability | undefined {
  if (editability.editable || !OWNERSHIP_REASONS.has(editability.reason)) return undefined;
  // No provider reported: the pane's "Password checked by" row is absent too.
  if (editability.missing === 'password-provider') return undefined;
  if (editability.missing === 'profile-sources' && !sourcesSettled) return undefined;
  return editability;
}

/** Attribute name → read-mode lock, for every verdict that earns a chip. */
export function readModeLocks(
  verdicts: ReadonlyMap<string, AttributeEditability>,
  sourcesSettled: boolean,
): Readonly<Record<string, LockedEditability>> {
  const locks: Record<string, LockedEditability> = {};
  for (const [name, editability] of verdicts) {
    const lock = readModeLock(editability, sourcesSettled);
    if (lock !== undefined) locks[name] = lock;
  }
  return locks;
}
