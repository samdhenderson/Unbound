/**
 * @module sidepanel/flows/groupLookup
 * @description Which read flows mention a group, by its id or its name, in the text of a field.
 */
import { catalogIndexOf } from './catalogIndex';
import type { FlowListRow } from './flowModel';
import type { FlowContentState, FlowsCatalog } from './flowsStore';
import { placesMentioning } from './searchContent';

/** Flows that mention the group, in folder order, with every place that does. */
export function flowsMentioning(
  catalog: FlowsCatalog,
  contents: ReadonlyMap<number, FlowContentState>,
  group: { id: string; name: string },
): FlowListRow[] {
  return catalogIndexOf(catalog).sorted.folder.flatMap(({ row }) => {
    const state = contents.get(row.flow.id);
    if (state?.status !== 'read') return [];
    const places = placesMentioning(state.content, group);
    return places.length > 0 ? [{ ...row, places }] : [];
  });
}

/**
 * The flows that hold the group's id, and those that hold only its name. Every flow is in one of
 * the two.
 */
export function splitMentions(rows: readonly FlowListRow[]): {
  byId: FlowListRow[];
  byName: FlowListRow[];
} {
  const holdsId = ({ places }: FlowListRow) => places.some(({ by }) => by === 'id');
  return { byId: rows.filter(holdsId), byName: rows.filter((row) => !holdsId(row)) };
}
