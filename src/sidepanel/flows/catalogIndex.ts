/**
 * @module sidepanel/flows/catalogIndex
 * @description The flow list worked out once per catalog: each flow's row, its searchable text and
 * its place in every sort order.
 */
import type { FlowListRow, FlowSort } from './flowModel';
import type { FlowsCatalog } from './flowsStore';
import { folderPathOf } from './folderPath';
import { memoByIdentity } from './memoByIdentity';

/** The card every helper starts with. The Helper badge already says it. */
const HELPER_START = 'Helper Flow';

const LAST = Number.MAX_SAFE_INTEGER;
const { compare } = new Intl.Collator(undefined, { numeric: true });

export interface IndexedFlow {
  /** The row with no places, reused so an unchanged row keeps its identity. */
  row: FlowListRow;
  /** Name, description and folder path, lower-cased, one a line. */
  searchText: string;
  cardNames: string[];
  apps: ReadonlySet<string>;
  editedAt: number | null;
}

interface CatalogIndex {
  sorted: Record<FlowSort | 'folder', IndexedFlow[]>;
  byId: ReadonlyMap<number, IndexedFlow>;
  /** Each flow's position in the folder order. */
  position: ReadonlyMap<number, number>;
  /** Each folder's position, a parent before its subfolders. Without one, a parent did not load. */
  folderRank: ReadonlyMap<number, number>;
}

function comparePaths(a: string[], b: string[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    const order = compare(a[i], b[i]);
    if (order !== 0) return order;
  }
  return a.length - b.length;
}

function folderRanks(catalog: FlowsCatalog): Map<number, number> {
  const known = [...catalog.folders.keys()].flatMap((id) => {
    const path = folderPathOf(catalog, id);
    return path ? [{ id, path }] : [];
  });
  known.sort((a, b) => comparePaths(a.path, b.path) || a.id - b.id);
  return new Map(known.map(({ id }, rank) => [id, rank]));
}

function timeOf(value: string | null): number | null {
  const time = value === null ? NaN : Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

/** Everything the list and the chain look up about a catalog. */
export const catalogIndexOf = memoByIdentity((catalog: FlowsCatalog): CatalogIndex => {
  const byId = new Map<number, IndexedFlow>();
  for (const flow of catalog.flows.values()) {
    const folderPath = folderPathOf(catalog, flow.folderId);
    const cardNames = [...new Set(flow.cards.map((card) => card.name))].sort(compare);
    byId.set(flow.id, {
      row: {
        flow,
        folderPath,
        uses: cardNames.filter((name) => !(flow.helper && name === HELPER_START)),
        places: [],
      },
      searchText: [flow.name, flow.description ?? '', folderPath?.join(' › ') ?? '']
        .join('\n')
        .toLowerCase(),
      cardNames,
      apps: new Set(flow.cards.flatMap((card) => card.app ?? [])),
      editedAt: timeOf(flow.editedAt),
    });
  }

  const ranks = folderRanks(catalog);
  const rankOf = ({ row }: IndexedFlow) => ranks.get(row.flow.folderId) ?? LAST;
  const name = [...byId.values()].sort(
    (a, b) => compare(a.row.flow.name, b.row.flow.name) || a.row.flow.id - b.row.flow.id,
  );
  // Both start from the name order, which a stable sort keeps within a tie.
  const folder = [...name].sort((a, b) => rankOf(a) - rankOf(b));
  const edited = [...name].sort((a, b) => (b.editedAt ?? -LAST) - (a.editedAt ?? -LAST));
  return {
    sorted: { name, folder, edited },
    byId,
    position: new Map(folder.map(({ row }, at) => [row.flow.id, at])),
    folderRank: ranks,
  };
});
