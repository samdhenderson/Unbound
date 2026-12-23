/**
 * @module sidepanel/flows/folderPath
 * @description Where a folder sits, as names from the root down.
 */
import type { FlowsCatalog } from './flowsStore';
import { memoByIdentity } from './memoByIdentity';

const pathsOf = memoByIdentity((folders: FlowsCatalog['folders']) => {
  const paths = new Map<number, string[] | null>();
  for (const folder of folders.values()) {
    const names: string[] = [];
    for (const id of [...folder.parentPath, folder.id]) {
      const name = folders.get(id)?.name;
      if (name !== undefined) names.push(name);
    }
    paths.set(folder.id, names.length === folder.parentPath.length + 1 ? names : null);
  }
  return paths;
});

/** Folder names, root first and this folder last. `null` when it or a parent did not load. */
export function folderPathOf(catalog: FlowsCatalog, folderId: number): string[] | null {
  return pathsOf(catalog.folders).get(folderId) ?? null;
}
