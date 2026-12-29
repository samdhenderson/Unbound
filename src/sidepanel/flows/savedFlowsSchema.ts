/**
 * @module sidepanel/flows/savedFlowsSchema
 * @description The shapes Flows saves, and the checks they pass on the way back in. A record from
 * another version, or in another shape, reads as nothing saved.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import { z } from 'zod';
import type { ReadFailure } from '../../shared/readFailure';
import { workflowsResultSchemas } from '../../shared/schemas/workflows';
import type { FlowContent } from '../../shared/workflows/types';
import type { FlowsCatalog } from './flowsStore';
import type { GroupMention } from './groupMentions';

/** Raise it when a saved shape, or what the parser makes of a flow, changes. */
export const SAVED_VERSION = 1;

const flowId = z.number().int().positive().safe();

const readFailureSchema: z.ZodType<ReadFailure> = z.union([
  z.object({ code: z.enum(['server', 'refused']), status: z.number() }),
  z.object({
    code: z.enum([
      'rate-limited',
      'transport',
      'not-found',
      'forbidden',
      'unreadable',
      'session-expired',
      'no-tab',
      'cancelled',
      'unreported',
    ]),
  }),
]);

const savedListSchema = z.object({
  version: z.literal(SAVED_VERSION),
  folders: workflowsResultSchemas.folders,
  flows: workflowsResultSchemas.flows,
  connections: workflowsResultSchemas.connections,
  failedFolders: z.array(z.tuple([flowId, readFailureSchema])),
  unlistedFlowIds: z.array(flowId).nullable(),
  connectionsFailed: z.boolean(),
  projectsFailed: z.boolean(),
  complete: z.boolean(),
  readAt: z.number(),
  namesOnly: z.boolean(),
});

export type SavedList = z.infer<typeof savedListSchema>;

/** The list as plain data. */
export const packList = (catalog: FlowsCatalog): SavedList => ({
  version: SAVED_VERSION,
  folders: [...catalog.folders.values()],
  flows: [...catalog.flows.values()],
  connections: [...catalog.connections.values()],
  failedFolders: [...catalog.failedFolders],
  unlistedFlowIds: catalog.unlistedFlowIds && [...catalog.unlistedFlowIds],
  connectionsFailed: catalog.connectionsFailed,
  projectsFailed: catalog.projectsFailed,
  complete: catalog.complete,
  readAt: catalog.readAt,
  namesOnly: catalog.namesOnly ?? false,
});

/** What may sit on disk: no descriptions, which are prose, and no connections, often named by email. */
export const packNames = (catalog: FlowsCatalog): SavedList => ({
  ...packList(catalog),
  flows: [...catalog.flows.values()].map((flow) => ({ ...flow, description: null })),
  connections: [],
  namesOnly: true,
});

export function unpackList(saved: unknown): FlowsCatalog | null {
  const parsed = savedListSchema.safeParse(saved);
  if (!parsed.success) return null;
  const {
    folders,
    flows,
    connections,
    failedFolders,
    namesOnly,
    version: _version,
    ...rest
  } = parsed.data;
  return {
    ...rest,
    folders: new Map(folders.map((folder) => [folder.id, folder])),
    flows: new Map(flows.map((flow) => [flow.id, flow])),
    connections: new Map(connections.map((connection) => [connection.id, connection])),
    failedFolders: new Map(failedFolders),
    ...(namesOnly && { namesOnly: true as const }),
  };
}

/** Which edit of a flow something was read from. */
export interface ReadStamp {
  editedAt: string | null;
  /** The `readAt` of the list it was read under, for a flow with no edit date. */
  listReadAt: number;
}

const stampShape = { editedAt: z.string().nullable(), listReadAt: z.number() };

export const stampOf = (catalog: FlowsCatalog, id: number): ReadStamp => ({
  editedAt: catalog.flows.get(id)?.editedAt ?? null,
  listReadAt: catalog.readAt,
});

/** Whether what was read then still describes the flow this list holds. */
export function stampHolds(stamp: ReadStamp, catalog: FlowsCatalog, id: number): boolean {
  const flow = catalog.flows.get(id);
  if (!flow) return false;
  return (
    stamp.listReadAt === catalog.readAt ||
    (stamp.editedAt !== null && stamp.editedAt === flow.editedAt)
  );
}

const savedStepsSchema = z.object({
  version: z.literal(SAVED_VERSION),
  ...stampShape,
  content: workflowsResultSchemas.flow,
});

export const packSteps = (stamp: ReadStamp, content: FlowContent) => ({
  version: SAVED_VERSION,
  ...stamp,
  content,
});

export function unpackSteps(saved: unknown): (ReadStamp & { content: FlowContent }) | null {
  const parsed = savedStepsSchema.safeParse(saved);
  return parsed.success ? parsed.data : null;
}

/** The groups one flow mentioned when it was last read. */
export interface SavedMentions extends ReadStamp {
  flowId: number;
  readAt: number;
  groups: GroupMention[];
}

const savedMentionsSchema = z.object({
  version: z.literal(SAVED_VERSION),
  ...stampShape,
  flowId,
  readAt: z.number(),
  groups: z.array(
    z.object({
      groupId: z.string(),
      name: z.string().nullable(),
      steps: z.array(z.object({ place: z.string().nullable(), card: z.string() })),
    }),
  ),
});

export function unpackMentions(saved: unknown): SavedMentions | null {
  const parsed = savedMentionsSchema.safeParse(saved);
  if (!parsed.success) return null;
  const { version: _version, ...mentions } = parsed.data;
  return mentions;
}
