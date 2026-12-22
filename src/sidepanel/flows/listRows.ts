/**
 * @module sidepanel/flows/listRows
 * @description The Flows list after a search, its filters and a sort.
 */
import { catalogIndexOf, type IndexedFlow } from './catalogIndex';
import type { FlowFilters, FlowListRow, FlowMatchPlace, FlowSort } from './flowModel';
import type { FlowContentState, FlowsCatalog } from './flowsStore';
import { memoByIdentity } from './memoByIdentity';
import { distinctPlaces, placesMatching } from './searchContent';

interface ListOptions {
  query: string;
  filters: FlowFilters;
  sort: FlowSort;
}

function passes({ row: { flow }, apps }: IndexedFlow, filters: FlowFilters): boolean {
  if (filters.status !== 'all' && flow.on !== (filters.status === 'on')) return false;
  if (filters.helpersOnly && !flow.helper) return false;
  return filters.app === null || apps.has(filters.app);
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
  const cards = cardNames.filter((name) => name.toLowerCase().includes(lower));
  if (inside.length === 0 && cards.length === 0) return [];
  // The flow's own steps come first: they are in reading order, and the listed cards are not.
  return distinctPlaces([...inside, ...cards.map((step) => ({ step, field: null }))]);
}

/** The matching flows, sorted. A flow found by name, description or folder carries no places. */
export function listRows(
  catalog: FlowsCatalog,
  contents: ReadonlyMap<number, FlowContentState>,
  { query, filters, sort }: ListOptions,
): FlowListRow[] {
  const wanted = query.trim();
  const lower = wanted.toLowerCase();
  const rows: FlowListRow[] = [];
  for (const entry of catalogIndexOf(catalog).sorted[sort]) {
    if (!passes(entry, filters)) continue;
    if (wanted === '' || entry.searchText.includes(lower)) {
      rows.push(entry.row);
      continue;
    }
    const places = placesInside(entry, catalog, contents.get(entry.row.flow.id), wanted);
    if (places.length > 0) rows.push({ ...entry.row, places });
  }
  return rows;
}

export interface FlowFilterCounts {
  all: number;
  on: number;
  off: number;
  helpers: number;
  /** Most used first. A flow counts once for each app it uses. */
  apps: { app: string; count: number }[];
}

/** How many listed flows each filter holds. */
export const filterCounts = memoByIdentity((catalog: FlowsCatalog): FlowFilterCounts => {
  const apps = new Map<string, number>();
  let on = 0;
  let helpers = 0;
  for (const { row, apps: used } of catalogIndexOf(catalog).byId.values()) {
    if (row.flow.on) on += 1;
    if (row.flow.helper) helpers += 1;
    for (const app of used) apps.set(app, (apps.get(app) ?? 0) + 1);
  }
  const all = catalog.flows.size;
  return {
    all,
    on,
    off: all - on,
    helpers,
    apps: [...apps]
      .map(([app, count]) => ({ app, count }))
      .sort((a, b) => b.count - a.count || a.app.localeCompare(b.app)),
  };
});
