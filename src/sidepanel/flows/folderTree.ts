/**
 * @module sidepanel/flows/folderTree
 * @description The folders as a tree, with the flows directly in each and a count that includes
 * its subfolders.
 *
 * @see docs/claims.md
 */
import { catalogIndexOf } from './catalogIndex';
import type { FlowListRow, FlowSort } from './flowModel';
import type { FlowsCatalog } from './flowsStore';
import { folderPathOf } from './folderPath';
import { memoByIdentity } from './memoByIdentity';

export interface FolderNode {
  id: number;
  name: string;
  /** Subfolders, A to Z. */
  children: FolderNode[];
  /** Flows directly in this folder. */
  own: number;
  /** Flows here and in every folder below, or `null` when some of them did not load. */
  total: number | null;
  /** This folder's own flows or subfolders did not load. */
  failed: boolean;
}

export interface FolderTree {
  byId: ReadonlyMap<number, FolderNode>;
  folders: FolderNode[];
  /** Integration Builder projects, which Workflows keeps apart from folders. */
  projects: FolderNode[];
  /** Folders whose parent did not load, so their place is unknown. */
  unplaced: FolderNode[];
}

/** The whole tree. Every listed folder is in it once. */
export const folderTreeOf = memoByIdentity((catalog: FlowsCatalog): FolderTree => {
  const { folderRank } = catalogIndexOf(catalog);
  const own = new Map<number, number>();
  for (const { folderId } of catalog.flows.values()) {
    own.set(folderId, (own.get(folderId) ?? 0) + 1);
  }

  const byId = new Map<number, FolderNode>();
  for (const { id, name } of catalog.folders.values()) {
    const count = own.get(id) ?? 0;
    const failed = catalog.failedFolders.has(id);
    byId.set(id, { id, name, children: [], own: count, total: failed ? null : count, failed });
  }

  const tree: FolderTree = { byId, folders: [], projects: [], unplaced: [] };
  const rankOf = (id: number) => folderRank.get(id) ?? Number.MAX_SAFE_INTEGER;
  const ordered = [...catalog.folders.values()].sort((a, b) => rankOf(a.id) - rankOf(b.id));
  for (const folder of ordered) {
    const node = byId.get(folder.id);
    if (!node) continue;
    const parent = byId.get(folder.parentPath.at(-1) ?? -1);
    if (parent) parent.children.push(node);
    else if (folderPathOf(catalog, folder.id) === null) tree.unplaced.push(node);
    else (folder.inProject ? tree.projects : tree.folders).push(node);
  }
  // Deepest first, so a parent adds up children that are already whole.
  for (const { id, parentPath } of [...ordered].sort(
    (a, b) => b.parentPath.length - a.parentPath.length,
  )) {
    const node = byId.get(id);
    const parent = byId.get(parentPath.at(-1) ?? -1);
    if (!node || !parent) continue;
    parent.total = parent.total === null || node.total === null ? null : parent.total + node.total;
  }
  return tree;
});

/** One folder of the open tree, with what is mounted inside it. */
export interface TreeFolder {
  node: FolderNode;
  open: boolean;
  folders: TreeFolder[];
  flows: FlowListRow[];
}

/** Whether a folder has anything to open. */
export const opens = (node: FolderNode): boolean => node.children.length > 0 || node.own > 0;

const rowsByFolder = memoByIdentity((catalog: FlowsCatalog) => {
  const { sorted } = catalogIndexOf(catalog);
  const split = (sort: FlowSort) => {
    const rows = new Map<number, FlowListRow[]>();
    for (const { row } of sorted[sort]) {
      const own = rows.get(row.flow.folderId);
      if (own) own.push(row);
      else rows.set(row.flow.folderId, [row]);
    }
    return rows;
  };
  return { name: split('name'), edited: split('edited') };
});

/**
 * Lay out the open part of the tree in reading order: a folder, its subfolders, then its flows.
 *
 * @param limit - How many rows to mount, folders included.
 * @returns The mounted folders, and how many rows there are in all.
 */
export function layOutTree(
  catalog: FlowsCatalog,
  roots: readonly FolderNode[],
  { open, sort, limit }: { open: ReadonlySet<number>; sort: FlowSort; limit: number },
): { folders: TreeFolder[]; total: number } {
  const rows = rowsByFolder(catalog)[sort];
  let total = 0;
  const level = (nodes: readonly FolderNode[]): TreeFolder[] => {
    const laid: TreeFolder[] = [];
    for (const node of nodes) {
      const mounted = total < limit;
      total += 1;
      const isOpen = open.has(node.id) && opens(node);
      const entry: TreeFolder = { node, open: isOpen, folders: [], flows: [] };
      if (isOpen) {
        entry.folders = level(node.children);
        const own = rows.get(node.id) ?? [];
        entry.flows = own.slice(0, Math.max(0, limit - total));
        total += own.length;
      }
      if (mounted) laid.push(entry);
    }
    return laid;
  };
  return { folders: level(roots), total };
}
