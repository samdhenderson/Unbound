/**
 * @module sidepanel/components/members/formatReadAt
 * @description The clock time a roster was read at, as the member list and its notices state it.
 */

/** e.g. `3:42 PM`, in the reader's locale. */
export function formatReadAt(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
