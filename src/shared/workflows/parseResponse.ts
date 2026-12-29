/**
 * @module shared/workflows/parseResponse
 * @description Turns each Workflows answer into the record the panel keeps. Runs in the
 * content script, so nothing else in the answer leaves the page.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import {
  HIDDEN_FOLDER_CODE,
  rawConnectionListSchema,
  rawFlowCountsSchema,
  rawFlowIdsSchema,
  rawFlowListSchema,
  rawFolderListSchema,
  rawOrgProjectsSchema,
  rawOrgSchema,
} from '../schemas/workflows';
import { appLabel, cardLabel, cardOfPreview } from './cardIdentity';
import { connectorFlowType, CONNECTOR_HELPER } from './connectorFlow';
import { parseFlowContent } from './flowContent';
import type { WorkflowsFlow, WorkflowsFolder, WorkflowsRead, WorkflowsReadResult } from './types';

function parseFolders(data: unknown, inProject = false): WorkflowsFolder[] {
  return rawFolderListSchema
    .parse(data)
    .filter((folder) => folder.code !== HIDDEN_FOLDER_CODE)
    .map((folder) => ({
      id: folder.id,
      externalId: folder.external_id,
      name: folder.name,
      parentPath: folder.path ? folder.path.split('.').map(Number) : [],
      hasSubfolders: folder.hasSubfolders ?? null,
      inProject,
    }));
}

function parseOrg(data: unknown): WorkflowsReadResult<'org'> {
  const { id, projects } = rawOrgSchema.parse(data);
  const listed = rawOrgProjectsSchema.safeParse(projects);
  return {
    orgId: id,
    connectorProjects: listed.success
      ? listed.data
          .filter((project) => project.code !== HIDDEN_FOLDER_CODE)
          .map((project) => ({
            id: project.id,
            externalId: project.external_id,
            name: project.name,
            parentPath: [],
            hasSubfolders: false,
            inProject: true,
          }))
      : null,
  };
}

function parseFlows(folderId: number, data: unknown): WorkflowsFlow[] {
  return rawFlowListSchema.parse(data).map((flow) => {
    const connectorType = connectorFlowType(flow.channel_key, flow.channel_method);
    const startsAsHelper = flow.channel_key === 'control' && flow.channel_method === 'callable';
    const scheduled = startsAsHelper && flow.scheduled === true;
    const helper = connectorType === CONNECTOR_HELPER || (startsAsHelper && !scheduled);
    return {
      id: flow.id,
      externalId: flow.external_id,
      name: flow.name,
      description: flow.description,
      on: flow.active,
      helper,
      connectorType,
      folderId,
      cards: flow.display.preview.flatMap(({ module, name, kernel }) => {
        // The list names a connector flow's start card as it does a helper's. The type says it.
        const isStart = module === 'control' && name === 'callable';
        if (connectorType && !helper && isStart) return [];
        // The hidden card behind a value from inside an object is listed with no name.
        if (name === '') return [];
        const { app, role } = cardOfPreview(module, name, kernel);
        return role === 'step'
          ? [{ app, name: scheduled && isStart ? 'Scheduled Flow' : cardLabel(module, name) }]
          : [];
      }),
      createdAt: flow.created,
      editedAt: flow.edited,
    };
  });
}

/** Parse one answer for the read that asked. Throws when it is not in the tested shape. */
export function parseWorkflowsResponse(read: WorkflowsRead, data: unknown): WorkflowsReadResult {
  switch (read.kind) {
    case 'org':
      return parseOrg(data);
    case 'folders':
      return parseFolders(data);
    case 'projects':
    case 'projectParts':
      return parseFolders(data, true);
    case 'flows':
      return parseFlows(read.folderId, data);
    case 'flow':
      return parseFlowContent(read.flowId, data);
    case 'flowIds':
      return Object.keys(rawFlowIdsSchema.parse(data)).map(Number);
    case 'flowCounts':
      return rawFlowCountsSchema.parse(data);
    case 'connections':
      return rawConnectionListSchema
        .parse(data)
        .map(({ id, name, module }) => ({ id, name, app: module ? appLabel(module) : null }));
  }
}
