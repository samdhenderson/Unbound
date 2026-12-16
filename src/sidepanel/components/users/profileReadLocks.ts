/**
 * @module sidepanel/components/users/profileReadLocks
 * @description Which locked attributes the Profile pane names outside edit mode, and how: only
 * those an outside source owns, decided by the verdict's `basis`. See docs/claims.md.
 */
import type { AttributeEditability } from './profileEditability';

/**
 * The read-mode chip label for one verdict, or `undefined` for no chip.
 *
 * A master type alone, an imported hash (Okta checks it) and every unread fact earn none: the
 * first two name no outside owner, and the pane states an unread profile source once, not per row.
 */
export function readModeLock(editability: AttributeEditability): string | undefined {
  if (editability.editable) return undefined;
  switch (editability.basis) {
    case 'profile-source':
      return editability.explanation;
    case 'password-provider':
      // The pane's "Password checked by" row already says who; the chip says it is locked.
      return editability.source === undefined ? undefined : `Locked · ${editability.source}`;
    case 'identity-provider':
      return 'Locked · an identity provider';
    default:
      return undefined;
  }
}

/** Attribute name → read-mode chip label, for every verdict that earns one. */
export function readModeLocks(
  verdicts: ReadonlyMap<string, AttributeEditability>,
): Readonly<Record<string, string>> {
  const locks: Record<string, string> = {};
  for (const [name, editability] of verdicts) {
    const lock = readModeLock(editability);
    if (lock !== undefined) locks[name] = lock;
  }
  return locks;
}
