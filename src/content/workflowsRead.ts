/**
 * @module content/workflowsRead
 * @description Reads Okta Workflows from its own tab: nine fixed `GET`s and nothing else.
 *
 * @remarks
 * - A message names a read and its ids. The path is built here, so no message can choose one.
 * - Only the parsed record is answered. A flow list carries `client_token`, and a card can
 *   hold a secret, so no raw answer is returned or logged.
 * - The API answers with JSON or an error. A redirect means the session ended.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import type { ApiResponse } from '../shared/types';
import { NO_HTTP_STATUS } from '../shared/scheduler/requestResult';
import { createLogger } from '../shared/utils/logger';
import { isWorkflowsUrl } from '../shared/utils/oktaUrl';
import { parseWorkflowsResponse } from '../shared/workflows/parseResponse';
import { parseWorkflowsRead } from '../shared/workflows/reads';
import type { WorkflowsRead } from '../shared/workflows/types';

const log = createLogger('Content');

/** Status that suspends the tab's session in the scheduler (`isSessionExpired`). */
const SIGNED_OUT_STATUS = 401;

/**
 * The only headers that leave this script. `rateLimitDetector.parseHeaders` reads both
 * spellings: Workflows sends `x-ratelimit-*` where the Okta API sends `x-rate-limit-*`.
 */
const RATE_LIMIT_HEADERS = [
  'x-ratelimit-limit',
  'x-ratelimit-remaining',
  'x-ratelimit-reset',
  'x-rate-limit-limit',
  'x-rate-limit-remaining',
  'x-rate-limit-reset',
] as const;

/** The path for a checked read. Every value placed in it is a number or a dotted id path. */
function pathOf(read: WorkflowsRead): string {
  switch (read.kind) {
    case 'org':
      return '/app/api/org';
    case 'folders':
      return `/app/api/group?org_id=${read.orgId}${read.path ? `&path=${read.path}` : ''}`;
    case 'projects':
      return '/app/api/integration-projects';
    case 'projectParts':
      return `/app/api/integration-project/${read.projectId}/subprojects`;
    case 'flows':
      return `/app/api/flo?group_id=${read.folderId}`;
    case 'flow':
      return `/app/api/publisher/flo/${read.flowId}`;
    case 'flowIds':
      return '/app/api/org/flostats';
    case 'flowCounts':
      return '/app/api/org/flowCounts';
    case 'connections':
      return `/app/api/config?org_id=${read.orgId}`;
  }
}

function rateLimitHeaders(source: Headers): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const name of RATE_LIMIT_HEADERS) {
    const value = source.get(name);
    if (value !== null) headers[name] = value;
  }
  return headers;
}

/**
 * Run one Workflows read and answer with its trimmed record.
 *
 * @param request - The message's `read`, untrusted.
 * @returns A failure always carries a status. `unreadable` marks an answer that arrived and
 *   was not in the tested shape.
 */
export async function handleReadWorkflows(request: unknown): Promise<ApiResponse> {
  if (!isWorkflowsUrl(window.location.href)) {
    log.warn('Rejected Workflows read: not a Workflows page');
    return { success: false, error: 'Not a Workflows page', status: NO_HTTP_STATUS };
  }

  const read = parseWorkflowsRead(request);
  if (!read) {
    log.warn('Rejected Workflows read: not one of the allowed reads');
    return { success: false, error: 'Not an allowed Workflows read', status: NO_HTTP_STATUS };
  }

  let response: Response;
  try {
    response = await fetch(window.location.origin + pathOf(read), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      mode: 'same-origin',
      cache: 'no-store',
      redirect: 'manual',
    });
  } catch {
    // Fixed string only: a fetch rejection can carry the URL.
    log.warn('Workflows read did not reach Workflows', { kind: read.kind });
    return { success: false, error: 'Could not reach Workflows', status: NO_HTTP_STATUS };
  }

  if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)) {
    log.warn('Workflows redirected a read', { kind: read.kind });
    return { success: false, error: 'Workflows session ended', status: SIGNED_OUT_STATUS };
  }

  const { status } = response;
  const headers = rateLimitHeaders(response.headers);
  if (!response.ok) {
    log.warn('Workflows refused a read', { kind: read.kind, status });
    return { success: false, error: `Workflows answered ${status}`, status, headers };
  }

  try {
    if (!/\bjson\b/i.test(response.headers.get('content-type') ?? '')) {
      throw new TypeError('Not JSON');
    }
    const data = parseWorkflowsResponse(read, await response.json());
    return { success: true, data, status, headers };
  } catch {
    // Fixed string only: a parse error can quote what it was given.
    log.warn('Workflows answered in a shape this read does not know', { kind: read.kind });
    return {
      success: false,
      error: 'Workflows answered in an unknown shape',
      status,
      headers,
      unreadable: true,
    };
  }
}
