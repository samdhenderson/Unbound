/**
 * @module sidepanel/flows/listRows
 * @description The Flows list after a search, its filters and a sort, and how many flows each
 * filter would leave.
 *
 * @see docs/component-primitives.md
 */
import { catalogIndexOf, type IndexedFlow } from './catalogIndex';
import {
  flowTypeOf,
  type FlowFilters,
  type FlowGroup,
  type FlowListRow,
  type FlowMatchPlace,
  type FlowSort,
  type FlowType,
} from './flowModel';
import type { FlowContentState, FlowsCatalog } from './flowsStore';
import { distinctPlaces, placesMatching } from './searchContent';

/** A flow the search found, before any filter. */
export interface FoundFlow {
  row: FlowListRow;
  apps: ReadonlySet<string>;
  type: FlowType;
  /** The folder it is in and every folder above that. */
  folders: ReadonlySet<number>;
}

function placesInside(
  { cardNames }: IndexedFlow,
  catalog: FlowsCatalog,
  state: FlowContentState | undefined,
  query: string,
): FlowMatchPlace[] {
  const inside =
    state?.status === 'read' ? placesMatching(state.content, catalog.connections, query) : [];
  const lower = query.toLowerCase();
  const read = new Set(inside.filter(({ part }) => part === 'card').map(({ step }) => step));
  const cards = cardNames.filter((name) => name.toLowerCase().includes(lower) && !read.has(name));
  if (inside.length === 0 && cards.length === 0) return [];
  // The flow's own steps come first: they are in reading order, and the listed cards are not.
  return distinctPlaces([
    ...inside,
    ...cards.map((step): FlowMatchPlace => ({
      place: null,
      step,
      part: 'card',
      field: null,
      text: null,
    })),
  ]);
}

/** The flows a search finds, sorted. One found by name, description or folder carries no places. */
export function findFlows(
  catalog: FlowsCatalog,
  contents: ReadonlyMap<number, FlowContentState>,
  query: string,
  sort: FlowSort,
): FoundFlow[] {
  const wanted = query.trim();
  const lower = wanted.toLowerCase();
  const foldersOf = new Map<number, ReadonlySet<number>>();
  const found: FoundFlow[] = [];
  for (const entry of catalogIndexOf(catalog).sorted[sort]) {
    const { flow } = entry.row;
    let { row } = entry;
    if (wanted !== '' && !entry.searchText.includes(lower)) {
      const places = placesInside(entry, catalog, contents.get(flow.id), wanted);
      if (places.length === 0) continue;
      row = { ...row, places };
    }
    let folders = foldersOf.get(flow.folderId);
    if (!folders) {
      const above = catalog.folders.get(flow.folderId)?.parentPath ?? [];
      folders = new Set([...above, flow.folderId]);
      foldersOf.set(flow.folderId, folders);
    }
    found.push({ row, apps: entry.apps, type: flowTypeOf(flow), folders });
  }
  return found;
}

/** Whether a flow passes every filter, or every one but `except`. */
function passes(
  { row, apps, type, folders }: FoundFlow,
  filters: FlowFilters,
  except?: keyof FlowFilters,
): boolean {
  if (
    except !== 'status' &&
    filters.status !== 'all' &&
    row.flow.on !== (filters.status === 'on')
  ) {
    return false;
  }
  if (except !== 'type' && filters.type !== 'all' && type !== filters.type) return false;
  if (except !== 'apps' && filters.apps.length > 0 && !filters.apps.some((app) => apps.has(app))) {
    return false;
  }
  return except === 'folderId' || filters.folderId === null || folders.has(filters.folderId);
}

export function filterFlows(found: readonly FoundFlow[], filters: FlowFilters): FlowListRow[] {
  return found.filter((flow) => passes(flow, filters)).map(({ row }) => row);
}

/** How many flows each choice leaves, with the search and every other filter as they are. */
export interface FlowFilterCounts {
  status: Record<FlowFilters['status'], number>;
  type: Record<FlowFilters['type'], number>;
  /** Every app a listed flow uses, most flows first. */
  apps: { app: string; count: number }[];
  /** By folder id, subfolders included. A folder with none is absent. */
  folders: ReadonlyMap<number, number>;
}

export function filterCounts(
  catalog: FlowsCatalog,
  found: readonly FoundFlow[],
  filters: FlowFilters,
): FlowFilterCounts {
  const status = { all: 0, on: 0, off: 0 };
  const type = { all: 0, standard: 0, helper: 0, connector: 0 };
  const apps = new Map<string, number>();
  const folders = new Map<number, number>();
  for (const { apps: used } of catalogIndexOf(catalog).byId.values()) {
    for (const app of used) apps.set(app, 0);
  }
  for (const flow of found) {
    if (passes(flow, filters, 'status')) {
      status.all += 1;
      status[flow.row.flow.on ? 'on' : 'off'] += 1;
    }
    if (passes(flow, filters, 'type')) {
      type.all += 1;
      type[flow.type] += 1;
    }
    if (passes(flow, filters, 'apps')) {
      for (const app of flow.apps) apps.set(app, (apps.get(app) ?? 0) + 1);
    }
    if (passes(flow, filters, 'folderId')) {
      for (const id of flow.folders) folders.set(id, (folders.get(id) ?? 0) + 1);
    }
  }
  return {
    status,
    type,
    apps: [...apps]
      .map(([app, count]) => ({ app, count }))
      .sort((a, b) => b.count - a.count || a.app.localeCompare(b.app)),
    folders,
  };
}

/** The rows under their folders, in folder order with connector projects last. */
export function groupByFolder(catalog: FlowsCatalog, rows: readonly FlowListRow[]): FlowGroup[] {
  const { folderRank } = catalogIndexOf(catalog);
  const groups = new Map<number, FlowGroup>();
  for (const row of rows) {
    const { folderId } = row.flow;
    const group = groups.get(folderId);
    if (group) group.rows.push(row);
    else {
      const folder = catalog.folders.get(folderId);
      groups.set(folderId, {
        folderId,
        name: folder?.name ?? '',
        path: row.folderPath,
        inProject: folder?.inProject ?? false,
        rows: [row],
      });
    }
  }
  const rankOf = ({ folderId }: FlowGroup) => folderRank.get(folderId) ?? Number.MAX_SAFE_INTEGER;
  return [...groups.values()].sort(
    (a, b) => Number(a.inProject) - Number(b.inProject) || rankOf(a) - rankOf(b),
  );
}
