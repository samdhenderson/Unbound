/**
 * @module sidepanel/flows/useWorkflowsReader
 * @description Sends Workflows reads to one tab through the scheduler and hands back checked
 * records.
 *
 * @remarks
 * - A run stops early only when it is cancelled, by the admin or by the caller's signal, or
 *   when the Workflows session ends. A read that
 *   was never sent, or whose answer was dropped by a cancel, is not reported at all, so its
 *   flow stays "not read" rather than "failed".
 * - A run's first read goes alone. The scheduler lets one probe through a session it saw end,
 *   so reads sent beside it after a sign-in would settle against the old 401 and stop the run.
 *
 * @see docs/scheduler.md
 */
import { useMemo } from 'react';
import { readFailureOf, failedRequestError } from '../../shared/readFailure';
import { OktaResponseShapeError, parseOkta } from '../../shared/schemas/okta';
import { workflowsResultSchemas } from '../../shared/schemas/workflows';
import { OperationCancelledError } from '../../shared/scheduler/cancellation';
import { MAX_PACE_PER_MINUTE } from '../../shared/scheduler/plan';
import { WORKFLOWS_BUCKET } from '../../shared/scheduler/rateLimitDetector';
import {
  NotConnectedError,
  OktaRequestError,
  normalizeRequestResult,
  wasCancelled,
  wasNotSent,
} from '../../shared/scheduler/requestResult';
import type { RequestResult } from '../../shared/scheduler/types';
import type {
  WorkflowsRead,
  WorkflowsReadKind,
  WorkflowsReadResult,
} from '../../shared/workflows/types';
import { useOktaApi } from '../hooks/useOktaApi';
import type { WorkflowsReader } from './flowsStore';

/** Matches the scheduler's seats per bucket, so no worker waits on a seat it cannot get. */
const CONCURRENCY = 4;

/**
 * A run's pace: a sixth of the 6,000 a minute Workflows allows. Flow reads report no limit,
 * so this cap is ours. It leaves single reads room under the 1,200 a minute we allow in all.
 */
const READS_PER_MINUTE = MAX_PACE_PER_MINUTE;

/** The Workflows session had ended, so the scheduler never sent this read. */
class ReadNotSentError extends OktaRequestError {}

/** The checked record, or the typed error that says why there is none. */
function settle<K extends WorkflowsReadKind>(kind: K, raw: RequestResult): WorkflowsReadResult<K> {
  const result = normalizeRequestResult(raw);
  if (!result.success) {
    if (wasCancelled(result)) throw new OperationCancelledError();
    if (wasNotSent(result)) throw new ReadNotSentError(result.status, 'A Workflows read');
    if (result.unreadable) throw new OktaResponseShapeError('Workflows answer was unreadable');
    throw failedRequestError({ status: result.status }, 'A Workflows read');
  }
  return parseOkta(workflowsResultSchemas[kind], result.data, `Workflows ${kind}`);
}

/** Whether every later read in the run would meet the same end. */
const endsRun = (error: unknown): boolean =>
  error instanceof OperationCancelledError ||
  error instanceof NotConnectedError ||
  readFailureOf(error).code === 'session-expired';

/** @param tabId - The Workflows tab, or `null` when none is open. */
export function useWorkflowsReader(tabId: number | null): WorkflowsReader {
  const { readWorkflows, runOperation } = useOktaApi({ targetTabId: tabId });

  return useMemo<WorkflowsReader>(
    () => ({
      read: async <R extends WorkflowsRead>(
        request: R,
        options: { reason: string; planId?: string },
      ) => settle<R['kind']>(request.kind, await readWorkflows(request, options)),

      readMany: async (name, reads, onSettled, signal) => {
        if (reads.length === 0) return { cancelled: false };
        if (signal?.aborted) return { cancelled: true };
        let cancelled = false;
        let sessionEndReported = false;
        let firstUnsent: (typeof reads)[number] | undefined;

        let firstSettled = () => {};
        const first = new Promise<void>((resolve) => {
          firstSettled = resolve;
        });

        const readOne = async (request: (typeof reads)[number], planId?: string): Promise<void> => {
          let data;
          try {
            data = settle(request.kind, await readWorkflows(request, { reason: name, planId }));
          } catch (error) {
            if (error instanceof OperationCancelledError) {
              cancelled = true;
            } else if (error instanceof ReadNotSentError) {
              firstUnsent ??= request;
            } else {
              const failure = readFailureOf(error);
              sessionEndReported ||= failure.code === 'session-expired';
              onSettled(request, { ok: false, failure });
            }
            throw error;
          }
          onSettled(request, { ok: true, data });
        };

        const readInTurn = async (
          request: (typeof reads)[number],
          index: number,
          planId?: string,
        ): Promise<void> => {
          if (index > 0) {
            await first;
            if (signal?.aborted) throw new OperationCancelledError();
            if (sessionEndReported) throw new ReadNotSentError(401, 'A Workflows read');
          }
          try {
            await readOne(request, planId);
          } finally {
            if (index === 0) firstSettled();
          }
        };

        const outcome = await runOperation(name, reads, readInTurn, {
          concurrency: CONCURRENCY,
          stopOnError: endsRun,
          signal,
          plan: { endpoint: WORKFLOWS_BUCKET, maxPerMinute: READS_PER_MINUTE },
        });

        // The session was already over when the run began: say so once, on one read.
        if (firstUnsent && !sessionEndReported) {
          onSettled(firstUnsent, { ok: false, failure: { code: 'session-expired' } });
        }
        return { cancelled: cancelled || outcome.cancelled };
      },
    }),
    [readWorkflows, runOperation],
  );
}
