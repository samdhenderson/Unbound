/**
 * @module sidepanel/flows/groupLookup
 * @description Which read flows hold a group's id in the text of a field.
 */
import { catalogIndexOf } from './catalogIndex';
import type { FlowListRow } from './flowModel';
import type { FlowContentState, FlowsCatalog } from './flowsStore';
import { placesHoldingId } from './searchContent';

/** Flows holding this exact id, in folder order, with every place that holds it. */
export function flowsHoldingId(
  catalog: FlowsCatalog,
  contents: ReadonlyMap<number, FlowContentState>,
  id: string,
): FlowListRow[] {
  return catalogIndexOf(catalog).sorted.folder.flatMap(({ row }) => {
    const state = contents.get(row.flow.id);
    if (state?.status !== 'read') return [];
    const places = placesHoldingId(state.content, id);
    return places.length > 0 ? [{ ...row, places }] : [];
  });
}
