/**
 * @module sidepanel/flows/flowsWalk
 * @description Lists every Workflows folder, connector project and flow, level by level, into one
 * catalog.
 *
 * @see docs/state-management.md
 */
import { readFailureOf, type ReadFailure } from '../../shared/readFailure';
import type {
  FlowContent,
  WorkflowsConnection,
  WorkflowsFlow,
  WorkflowsFolder,
  WorkflowsRead,
} from '../../shared/workflows/types';
import type { FlowsCatalog, WorkflowsReader } from './flowsStore';

const LIST_REASON = 'Listing flows';

/** Missing flows asked at a time for the folder they are in. */
const PROBES_AT_ONCE = 5;
/** Probes in a row that lead to no new folder before the rest are left as missing. */
const FRUITLESS_PROBES = 20;

type FolderRead = Extract<WorkflowsRead, { kind: 'flows' | 'folders' | 'projectParts' }>;

/** `dropped` is a walk whose org or tab went away: its answer belongs to nobody. */
export type WalkOutcome =
  | { status: 'done'; catalog: FlowsCatalog }
  | { status: 'failed'; failure: ReadFailure }
  | { status: 'dropped' };

/** Failures that end a whole run: every read after one would fail the same way. */
export function endsRun(failure: ReadFailure): boolean {
  return (
    failure.code === 'cancelled' || failure.code === 'session-expired' || failure.code === 'no-tab'
  );
}

const byId = <T extends { id: number }>(rows: readonly T[]): Map<number, T> =>
  new Map(rows.map((row) => [row.id, row]));

/** One read whose failure is an answer, not an exception. */
async function settle<T>(
  read: Promise<T>,
): Promise<{ ok: true; data: T } | { ok: false; failure: ReadFailure }> {
  try {
    return { ok: true, data: await read };
  } catch (error) {
    return { ok: false, failure: readFailureOf(error) };
  }
}

interface Unlisted {
  reader: WorkflowsReader;
  signal: AbortController['signal'];
  missing: () => number[];
  folders: Map<number, WorkflowsFolder>;
  flows: Map<number, WorkflowsFlow>;
  failedFolders: Map<number, ReadFailure>;
  onFolder: () => void;
}

/**
 * List flows no folder or project holds, such as those of a project the org did not name. A
 * missing flow says which folder it is in, and that folder then lists all of its flows.
 *
 * @returns The failure that ends the whole walk, or `null`. A flow that leads nowhere stays missing.
 */
async function listUnlisted(walk: Unlisted): Promise<ReadFailure | null> {
  const { reader, signal, missing, folders, flows, failedFolders, onFolder } = walk;
  const asked = new Set<number>();
  let fruitless = 0;
  let ended: ReadFailure | null = null;
  const readEach = async <K extends 'flow' | 'flows'>(
    reads: Extract<WorkflowsRead, { kind: K }>[],
    onSettled: Parameters<typeof reader.readMany<K>>[2],
  ) => {
    const run = await settle(
      reader.readMany<K>(
        LIST_REASON,
        reads,
        (read, result) => {
          if (signal.aborted) return;
          if (!result.ok && endsRun(result.failure)) {
            if (ended?.code !== 'session-expired') ended = result.failure;
          } else onSettled(read, result);
        },
        signal,
      ),
    );
    if (!run.ok) ended ??= run.failure;
    else if (run.data.cancelled) ended ??= { code: 'cancelled' };
  };

  while (fruitless < FRUITLESS_PROBES) {
    const left = missing().filter((id) => !asked.has(id));
    if (left.length === 0) return null;
    // Spread out: flows made together sit together, and one answers for its whole folder.
    const step = Math.max(1, Math.floor(left.length / PROBES_AT_ONCE));
    const probes = left.filter((_, at) => at % step === 0).slice(0, PROBES_AT_ONCE);
    const found = new Map<number, NonNullable<FlowContent['folder']>>();
    for (const id of probes) asked.add(id);
    await readEach<'flow'>(
      probes.map((flowId) => ({ kind: 'flow', flowId })),
      (_, result) => {
        const folder = result.ok ? result.data.folder : undefined;
        if (folder && !folders.has(folder.id)) found.set(folder.id, folder);
      },
    );
    if (signal.aborted || ended) return ended;
    fruitless = found.size > 0 ? 0 : fruitless + probes.length;
    if (found.size === 0) continue;

    await readEach<'flows'>(
      [...found.keys()].map((folderId) => ({ kind: 'flows', folderId })),
      ({ folderId }, result) => {
        const listed = result.ok ? result.data : [];
        const parents = found.get(folderId)?.parentPath ?? [];
        const inProject = listed.some(({ connectorType }) => connectorType !== null);
        folders.set(folderId, {
          id: folderId,
          externalId: String(folderId),
          name:
            found.get(folderId)?.name ??
            (inProject ? 'Connector project (name not read)' : 'Folder (name not read)'),
          // A parent no list holds says nothing. One that failed says where this folder belongs.
          parentPath: parents.some((id) => failedFolders.has(id)) ? parents : [],
          hasSubfolders: false,
          inProject,
        });
        if (!result.ok) failedFolders.set(folderId, result.failure);
        for (const flow of listed) if (!flows.has(flow.id)) flows.set(flow.id, flow);
        onFolder();
      },
    );
    if (signal.aborted || ended) return ended;
  }
  return null;
}

/**
 * Walk the org's folders and the connector projects of both builders.
 *
 * @param signal - Aborted once the org or tab changed; the walk then sends nothing more.
 * @returns A catalog even when some folders failed, with those folders named. A cancelled or
 * signed-out walk returns no catalog at all.
 */
export async function walkFlows(
  reader: WorkflowsReader,
  signal: AbortController['signal'],
  onProgress: (foldersRead: number, foldersKnown: number) => void,
): Promise<WalkOutcome> {
  const org = await settle(reader.read({ kind: 'org' }, { reason: LIST_REASON }));
  if (signal.aborted) return { status: 'dropped' };
  if (!org.ok) return { status: 'failed', failure: org.failure };
  const { orgId, connectorProjects } = org.data;

  const top = await settle(reader.read({ kind: 'folders', orgId }, { reason: LIST_REASON }));
  if (signal.aborted) return { status: 'dropped' };
  if (!top.ok) return { status: 'failed', failure: top.failure };

  // No folder lists a project. One that fails leaves its flows in `unlistedFlowIds`.
  const projects = await settle(reader.read({ kind: 'projects' }, { reason: LIST_REASON }));
  if (signal.aborted) return { status: 'dropped' };
  if (!projects.ok && endsRun(projects.failure)) {
    return { status: 'failed', failure: projects.failure };
  }

  const folders = byId([
    ...(connectorProjects ?? []),
    ...top.data,
    ...(projects.ok ? projects.data : []),
  ]);
  const flows = new Map<number, WorkflowsFlow>();
  const failedFolders = new Map<number, ReadFailure>();
  let foldersRead = 0;
  onProgress(foldersRead, folders.size);

  let level: WorkflowsFolder[] = [...folders.values()];
  while (level.length > 0) {
    const next: WorkflowsFolder[] = [];
    const reads: FolderRead[] = [];
    // Each read's folder, and how many of a folder's reads are still out.
    const folderOf = new Map<FolderRead, number>();
    const waiting = new Map<number, number>();
    for (const folder of level) {
      const wanted: FolderRead[] = [{ kind: 'flows', folderId: folder.id }];
      if (folder.hasSubfolders !== false) {
        const path = [...folder.parentPath, folder.id].join('.');
        wanted.push(
          folder.inProject
            ? { kind: 'projectParts', projectId: folder.id }
            : { kind: 'folders', orgId, path },
        );
      }
      for (const read of wanted) folderOf.set(read, folder.id);
      waiting.set(folder.id, wanted.length);
      reads.push(...wanted);
    }

    let ended: ReadFailure | null = null;
    const run = await settle(
      reader.readMany<FolderRead['kind']>(
        LIST_REASON,
        reads,
        (read, result) => {
          const folderId = folderOf.get(read);
          if (folderId === undefined || signal.aborted) return;
          folderOf.delete(read);
          if (!result.ok) {
            if (endsRun(result.failure)) {
              if (ended?.code !== 'session-expired') ended = result.failure;
            } else {
              failedFolders.set(folderId, result.failure);
            }
          } else if (read.kind === 'flows') {
            for (const flow of result.data as WorkflowsFlow[]) {
              if (!flows.has(flow.id)) flows.set(flow.id, flow);
            }
          } else {
            for (const child of result.data as WorkflowsFolder[]) {
              if (folders.has(child.id)) continue;
              folders.set(child.id, child);
              next.push(child);
            }
          }
          const left = (waiting.get(folderId) ?? 0) - 1;
          waiting.set(folderId, left);
          if (left === 0) foldersRead += 1;
          onProgress(foldersRead, folders.size);
        },
        signal,
      ),
    );
    if (signal.aborted) return { status: 'dropped' };
    if (ended) return { status: 'failed', failure: ended };
    if (!run.ok) return { status: 'failed', failure: run.failure };
    if (run.data.cancelled) return { status: 'failed', failure: { code: 'cancelled' } };
    // A read that never settled is a folder not read, so the catalog cannot be complete.
    for (const folderId of folderOf.values()) failedFolders.set(folderId, { code: 'unreported' });
    level = next;
  }

  const connections = await settle(
    reader.read({ kind: 'connections', orgId }, { reason: LIST_REASON }),
  );
  if (signal.aborted) return { status: 'dropped' };
  if (!connections.ok && endsRun(connections.failure)) {
    return { status: 'failed', failure: connections.failure };
  }

  // Last, so a flow made during the walk shows up as unlisted rather than being missed.
  const ids = await settle(reader.read({ kind: 'flowIds' }, { reason: LIST_REASON }));
  if (signal.aborted) return { status: 'dropped' };
  if (!ids.ok && endsRun(ids.failure)) return { status: 'failed', failure: ids.failure };

  const orgIds = ids.ok ? new Set(ids.data) : null;
  const missing = () => [...(orgIds ?? [])].filter((id) => !flows.has(id));
  const ended = await listUnlisted({
    reader,
    signal,
    missing,
    folders,
    flows,
    failedFolders,
    onFolder: () => {
      foldersRead += 1;
      onProgress(foldersRead, folders.size);
    },
  });
  if (signal.aborted) return { status: 'dropped' };
  if (ended) return { status: 'failed', failure: ended };
  const unlistedFlowIds = orgIds && missing();
  const idsMatch = unlistedFlowIds?.length === 0 && orgIds?.size === flows.size;

  return {
    status: 'done',
    catalog: {
      folders,
      flows,
      connections: connections.ok ? byId<WorkflowsConnection>(connections.data) : new Map(),
      failedFolders,
      unlistedFlowIds,
      connectionsFailed: !connections.ok,
      projectsFailed: !projects.ok,
      complete: failedFolders.size === 0 && idsMatch,
      readAt: Date.now(),
    },
  };
}
