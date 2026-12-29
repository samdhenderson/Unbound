/**
 * @module sidepanel/flows/groupLookup
 * @description Which read flows mention a group, by its id or its name, in the text of a field.
 */
import { catalogIndexOf } from './catalogIndex';
import type { FlowListRow } from './flowModel';
import type { FlowContentState, FlowsCatalog } from './flowsStore';
import type { SavedMentions } from './savedFlowsSchema';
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
 * Flows whose steps are not in hand, and that mentioned the group when last read. A name counts
 * only while the group still has it.
 */
export function flowsThatMentioned(
  catalog: FlowsCatalog,
  contents: ReadonlyMap<number, FlowContentState>,
  savedMentions: ReadonlyMap<number, SavedMentions>,
  group: { id: string; name: string },
): { rows: FlowListRow[]; oldestReadAt: number | null } {
  let oldestReadAt: number | null = null;
  const rows = catalogIndexOf(catalog).sorted.folder.flatMap(({ row }) => {
    const saved = savedMentions.get(row.flow.id);
    if (!saved || contents.get(row.flow.id)?.status === 'read') return [];
    const places = saved.groups
      .filter(
        ({ groupId, name }) =>
          groupId === group.id && (name === null || name === group.name.trim()),
      )
      .flatMap(({ name, steps }) =>
        steps.map(({ place, card }) => ({
          place,
          step: card,
          part: 'value' as const,
          field: null,
          text: null,
          by: name === null ? ('id' as const) : ('name' as const),
        })),
      );
    if (places.length === 0) return [];
    oldestReadAt = Math.min(oldestReadAt ?? saved.readAt, saved.readAt);
    return [{ ...row, places }];
  });
  return { rows, oldestReadAt };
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
