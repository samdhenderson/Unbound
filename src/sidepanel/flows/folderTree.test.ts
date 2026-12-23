/** @module sidepanel/flows/folderTree.test */
import { describe, expect, it } from 'vitest';
import type { WorkflowsFolder } from '../../shared/workflows/types';
import { makeFlow } from '../../test/factories/flows';
import { makeCatalog } from './flowFixtures';
import type { FlowsCatalog } from './flowsStore';
import { folderTreeOf, layOutTree, type TreeFolder } from './folderTree';

const folder = (id: number, name: string, parentPath: number[] = []): WorkflowsFolder => ({
  id,
  externalId: `folderFAKE${id}`,
  name,
  parentPath,
  hasSubfolders: null,
  inProject: false,
});

/** People › Onboarding › Sales, with a flow at each level, beside an empty Archive. */
const FOLDERS = [
  folder(1, 'People'),
  folder(2, 'Onboarding', [1]),
  folder(3, 'Sales', [1, 2]),
  folder(4, 'Archive'),
];
const FLOWS = [
  makeFlow(11, 'In people', { folderId: 1 }),
  makeFlow(12, 'In onboarding', { folderId: 2 }),
  makeFlow(13, 'B in sales', { folderId: 3, editedAt: '2026-12-01T00:00:00.000Z' }),
  makeFlow(14, 'A in sales', { folderId: 3, editedAt: '2026-01-01T00:00:00.000Z' }),
];
const catalogOf = (over: Partial<FlowsCatalog> = {}, folders = FOLDERS) =>
  makeCatalog(FLOWS, folders, over);

const names = (folders: readonly TreeFolder[]): string[] =>
  folders.flatMap((entry) => [
    entry.node.name,
    ...names(entry.folders),
    ...entry.flows.map(({ flow }) => flow.name),
  ]);

describe('folderTreeOf', () => {
  it('nests folders A to Z and counts the flows under each', () => {
    const { folders, byId } = folderTreeOf(catalogOf());
    expect(folders.map(({ name, total }) => [name, total])).toEqual([
      ['Archive', 0],
      ['People', 4],
    ]);
    expect(byId.get(2)).toMatchObject({ own: 1, total: 3 });
  });

  it('withholds the count of a folder that failed and of every folder above it', () => {
    const { byId } = folderTreeOf(
      catalogOf({ failedFolders: new Map([[2, { code: 'server', status: 503 }]]) }),
    );
    expect([1, 2, 3, 4].map((id) => byId.get(id)?.total)).toEqual([null, null, 2, 0]);
    expect([1, 2].map((id) => byId.get(id)?.failed)).toEqual([false, true]);
  });

  it('keeps projects and folders with no loaded parent apart', () => {
    const tree = folderTreeOf(
      catalogOf({}, [
        ...FOLDERS,
        { ...folder(5, 'Badge system'), inProject: true },
        folder(6, 'Lost', [99]),
      ]),
    );
    expect(tree.projects.map(({ name }) => name)).toEqual(['Badge system']);
    expect(tree.unplaced.map(({ name }) => name)).toEqual(['Lost']);
    expect(tree.folders).toHaveLength(2);
  });
});

describe('layOutTree', () => {
  const lay = (open: number[], sort: 'name' | 'edited' = 'name', limit = 50) => {
    const catalog = catalogOf();
    return layOutTree(catalog, folderTreeOf(catalog).folders, { open: new Set(open), sort, limit });
  };

  it('shows only top folders until one is opened, then subfolders before flows', () => {
    expect(names(lay([]).folders)).toEqual(['Archive', 'People']);
    expect(names(lay([1]).folders)).toEqual(['Archive', 'People', 'Onboarding', 'In people']);
  });

  it('sorts the flows in each folder', () => {
    const inSales = (sort: 'name' | 'edited') => names(lay([1, 2, 3], sort).folders).slice(4, 6);
    expect(inSales('name')).toEqual(['A in sales', 'B in sales']);
    expect(inSales('edited')).toEqual(['B in sales', 'A in sales']);
  });

  it('mounts the first rows in reading order and counts them all', () => {
    const laid = lay([1, 2, 3], 'name', 5);
    expect(names(laid.folders)).toEqual(['Archive', 'People', 'Onboarding', 'Sales', 'A in sales']);
    expect(laid.total).toBe(8);
  });

  it('does not open an empty folder', () => {
    expect(lay([4]).folders[0].open).toBe(false);
  });
});
