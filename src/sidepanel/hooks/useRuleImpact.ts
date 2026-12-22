/**
 * @module sidepanel/hooks/useRuleImpact
 * @description Owns the rule page's "Held only by this rule" read: which rule was read, the
 * async status of the capture, its progress, and a cancel that hands back the last answer.
 *
 * @remarks
 * - Cancel is this read's own: it trips the capture's `isStopped`, never the shared cancel, which
 *   would also stop a target save or any other operation the panel is running. A group walk
 *   already in flight finishes; no further request is issued.
 * - An answer belongs to the target groups it read. When the rule's groups change (Edit groups
 *   saved), the answer is dropped in the same render, so a stale count never stands.
 *
 * @see docs/features.md
 */

import { useCallback, useRef, useState } from 'react';
import type { RuleImpactSummary } from '../../shared/membership/ruleImpact';
import type { RuleImpactInput } from './useOktaApi/ruleImpact';
import { createLogger } from '../../shared/utils/logger';
import { readFailureOf, type ReadFailure } from '../../shared/readFailure';

const log = createLogger('useRuleImpact');

/** Lifecycle of the impact capture. */
export type RuleImpactStatus = 'idle' | 'loading' | 'done' | 'error';

/** Progress of the target-group member load. */
export interface RuleImpactProgress {
  current: number;
  total: number;
  message: string;
}

/** The capture function this hook drives (from `useOktaApi`). */
type CaptureRuleImpact = (
  rule: RuleImpactInput,
  opts?: {
    onProgress?: (current: number, total: number, message: string) => void;
    isStopped?: () => boolean;
  },
) => Promise<RuleImpactSummary>;

/** What a card renders: the status and whatever it carries. */
export interface RuleImpactView {
  /** Async status of the capture. */
  status: RuleImpactStatus;
  /** The captured summary once `status === 'done'`. */
  summary: RuleImpactSummary | null;
  /**
   * Why the capture failed, as a typed reason code (`shared/readFailure`), when
   * `status === 'error'`. Never the thrown message: it can quote Okta's own
   * error text.
   */
  failure: ReadFailure | null;
  /** Load progress while `status === 'loading'`. */
  progress: RuleImpactProgress | null;
}

const IDLE_VIEW: RuleImpactView = { status: 'idle', summary: null, failure: null, progress: null };

/** Return shape of {@link useRuleImpact}. */
export interface UseRuleImpactReturn extends RuleImpactView {
  /** The rule last read, or null before the first read. */
  rule: RuleImpactInput | null;
  /** Capture a rule's impact (a first read, a refresh or a retry). */
  open: (rule: RuleImpactInput) => void;
  /**
   * Stop the read in flight and return to the last finished answer, or to idle when there
   * was none. The capture stops before its next request.
   */
  cancel: () => void;
  /** Forget everything and drop any capture in flight. */
  close: () => void;
}

/**
 * Manage the rule page's impact read.
 *
 * @param captureRuleImpact - The read-only capture operation from `useOktaApi`.
 * @param scope - What an answer is for (the rule's id and the groups read). A change drops it.
 * @returns State and controls for the impact card.
 */
export function useRuleImpact(
  captureRuleImpact: CaptureRuleImpact,
  scope = '',
): UseRuleImpactReturn {
  const [heldScope, setHeldScope] = useState(scope);
  const [rule, setRule] = useState<RuleImpactInput | null>(null);
  const [status, setStatus] = useState<RuleImpactStatus>('idle');
  const [summary, setSummary] = useState<RuleImpactSummary | null>(null);
  const [failure, setFailure] = useState<ReadFailure | null>(null);
  const [progress, setProgress] = useState<RuleImpactProgress | null>(null);

  // Guards against a stale capture (e.g. reopened for another rule) writing state.
  const runIdRef = useRef(0);
  // The last finished answer, which a cancelled refresh hands back.
  const settledRef = useRef<RuleImpactSummary | null>(null);
  const settledScopeRef = useRef(scope);

  const open = useCallback(
    (nextRule: RuleImpactInput) => {
      const runId = ++runIdRef.current;
      if (settledScopeRef.current !== scope) settledRef.current = null;
      settledScopeRef.current = scope;
      setHeldScope(scope);
      setRule(nextRule);
      setStatus('loading');
      setSummary(null);
      setFailure(null);
      setProgress({ current: 0, total: nextRule.groupIds.length, message: 'Starting analysis…' });

      captureRuleImpact(nextRule, {
        onProgress: (current, total, message) => {
          if (runId === runIdRef.current) setProgress({ current, total, message });
        },
        isStopped: () => runId !== runIdRef.current,
      })
        .then((result) => {
          if (runId !== runIdRef.current) return;
          settledRef.current = result;
          setSummary(result);
          setStatus('done');
          setProgress(null);
        })
        .catch((err) => {
          if (runId !== runIdRef.current) return;
          // Throws: captureRuleImpact's scheduler path; its message can be Okta's errorSummary. Fixed string only.
          log.error('Failed to capture rule impact');
          setFailure(readFailureOf(err));
          setStatus('error');
          setProgress(null);
        });
    },
    [captureRuleImpact, scope],
  );

  const cancel = useCallback(() => {
    runIdRef.current++;
    const previous = settledRef.current;
    setSummary(previous);
    setStatus(previous ? 'done' : 'idle');
    setFailure(null);
    setProgress(null);
  }, []);

  const close = useCallback(() => {
    runIdRef.current++;
    settledRef.current = null;
    setRule(null);
    setStatus('idle');
    setSummary(null);
    setFailure(null);
    setProgress(null);
  }, []);

  // Retracted during render, not in an effect: an effect would show the old count for a frame.
  if (heldScope !== scope && status !== 'idle') {
    return { ...IDLE_VIEW, rule: null, open, cancel, close };
  }
  return { rule, status, summary, failure, progress, open, cancel, close };
}
