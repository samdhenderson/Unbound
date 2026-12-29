/**
 * @module sidepanel/flows/unreadFields
 * @description Which read flows still hold a field the panel could not read. A search or a
 * list of callers is not settled while one does. @see docs/claims.md
 */
import { valuesInside } from '../../shared/workflows/fieldValue';
import type { FlowContent } from '../../shared/workflows/types';
import type { FlowContentState, FlowsCatalog } from './flowsStore';
import { memoByIdentity } from './memoByIdentity';

const unreadIn = memoByIdentity((content: FlowContent) => {
  const found = { field: false, flowReference: false };
  for (const value of content.steps
    .flatMap((step) => step.fields)
    .flatMap((field) => valuesInside(field.value))) {
    if (value.kind !== 'unrecognised') continue;
    found.field = true;
    if (value.flowReference) found.flowReference = true;
  }
  return found;
});

/** Whether the flow names a flow to call in a way the panel could not read. */
export const holdsUnreadCall = (state: FlowContentState | undefined): boolean =>
  state?.status === 'read' && unreadIn(state.content).flowReference;

/** How many listed flows hold a field of any kind, or a call, that was not read. */
export function countUnreadFields(
  catalog: FlowsCatalog,
  contents: ReadonlyMap<number, FlowContentState>,
): { flows: number; callers: number } {
  const count = { flows: 0, callers: 0 };
  for (const id of catalog.flows.keys()) {
    const state = contents.get(id);
    if (state?.status !== 'read') continue;
    const unread = unreadIn(state.content);
    if (unread.field) count.flows += 1;
    if (unread.flowReference) count.callers += 1;
  }
  return count;
}
