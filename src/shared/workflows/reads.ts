/**
 * @module shared/workflows/reads
 * @description Checks a {@link WorkflowsRead} at each message boundary, and names its route
 * for the request log without any id.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import { z } from 'zod';
import type { WorkflowsRead, WorkflowsReadKind } from './types';

const numericId = z.number().int().positive().safe();
/** Folder ids from the top, joined by dots. */
const folderIdPath = z
  .string()
  .max(500)
  .regex(/^\d+(\.\d+)*$/);

/** Strict: a field this list does not name refuses the read rather than being ignored. */
const workflowsReadSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('org') }).strict(),
  z
    .object({ kind: z.literal('folders'), orgId: numericId, path: folderIdPath.optional() })
    .strict(),
  z.object({ kind: z.literal('projects') }).strict(),
  z.object({ kind: z.literal('projectParts'), projectId: numericId }).strict(),
  z.object({ kind: z.literal('flows'), folderId: numericId }).strict(),
  z.object({ kind: z.literal('flow'), flowId: numericId }).strict(),
  z.object({ kind: z.literal('flowIds') }).strict(),
  z.object({ kind: z.literal('flowCounts') }).strict(),
  z.object({ kind: z.literal('connections'), orgId: numericId }).strict(),
]);

/** The read an untrusted message asks for, or `null` when it is not one of the nine. */
export function parseWorkflowsRead(value: unknown): WorkflowsRead | null {
  const parsed = workflowsReadSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * Each read's route with its ids left as placeholders. This is what the scheduler logs, so a
 * run over 800 flows is one line in the request log. Never fetched: the content script builds
 * the real path.
 */
export const WORKFLOWS_ROUTES: Readonly<Record<WorkflowsReadKind, string>> = {
  org: '/app/api/org',
  folders: '/app/api/group?org_id={id}',
  projects: '/app/api/integration-projects',
  projectParts: '/app/api/integration-project/{id}/subprojects',
  flows: '/app/api/flo?group_id={id}',
  flow: '/app/api/publisher/flo/{id}',
  flowIds: '/app/api/org/flostats',
  flowCounts: '/app/api/org/flowCounts',
  connections: '/app/api/config?org_id={id}',
};
