/**
 * @module sidepanel/components/shared/ClauseLedger
 * @description Explains a rule condition against one user as a tree: `explainRuleExpression`'s
 * `tree` projection rendered with its `&&`/`||` structure intact, so nested alternatives keep
 * their grouping.
 *
 * @remarks
 * - A clause the evaluator could not resolve renders neutrally with a plain-language reason,
 *   never the `danger` treatment reserved for a clause that resolved to `false`. The raw view
 *   likewise prints the reason rather than rounding "cannot tell" to `false`.
 * - The **Raw expression** switch sits on the root's line, beside the root's connective, or
 *   "Condition" when the root is one clause or unreadable. The line stays, label and all, when
 *   the raw view replaces the tree, so the switch never moves and always reads as the list's.
 * - The summary line keeps the counts on one line at the left and pins the verdict chip
 *   top-right; qualifier badges sit left of the chip and drop beneath it when the line is full.
 * - `expression` and every value the tree carries are untrusted tenant data, rendered through
 *   React's escaping only. This module logs nothing.
 */
import React from 'react';
import StableWidth from './StableWidth';
import Switch from './Switch';
import Eyebrow from './Eyebrow';
import ClauseLedgerBranch, { ClauseTreeNodeView } from './ClauseLedgerBranch';
import { CONNECTIVE_LABEL } from './clauseConnectiveLabel';
import RawExpressionWell from './RawExpressionWell';
import { UNDETERMINED_WORD } from './verdictWords';
import { useClauseLedger } from './useClauseLedger';
import type { GroupNameResolver } from './RuleExpressionText';
import type {
  ClauseTreeNode,
  RuleExplanationSummary,
} from '../../../shared/rules/explainExpression';
import { unevaluableReasonText } from '../../../shared/rules/unevaluableReasonText';
import type { RuleGroupContext, RuleUnevaluableReason } from '../../../shared/ruleEvaluator';
import type { OktaUser } from '../../../shared/types';

/** Props for {@link ClauseLedger}. */
export interface ClauseLedgerProps {
  /**
   * The rule's condition expression, untrusted Okta rule text. Callers read it
   * as `rule.conditionExpression || rule.conditions?.expression?.value || ''`.
   */
  expression: string;
  /** The user the condition is explained against. Their profile values drive every leaf. */
  user: OktaUser;
  /**
   * The user's **complete** group list. It turns every `isMemberOf*` clause from a
   * neutral "not evaluated" into a real pass/fail. Omit it rather than passing a
   * subset; see `UseClauseLedgerOptions.groupContext`.
   */
  groupContext?: RuleGroupContext;
  /** Cap on the clause rows / tree leaves. Defaults to the explainer's own default. */
  maxClauses?: number;
  /**
   * Names group ids the `groupContext` cannot. Feeds a two-source merge in
   * `UseClauseLedgerOptions.resolveGroupName`.
   */
  resolveGroupName?: GroupNameResolver;
  /** Initial state of the raw/tree toggle. Defaults to `false` (tree view). */
  defaultShowRaw?: boolean;
  /**
   * Marks that qualify the verdict, set before the chip on the summary line: what a
   * caller knows that the condition cannot (the rule is inactive, the user is excluded).
   */
  badges?: React.ReactNode;
  /**
   * Drop the connective eyebrow and the Raw expression switch: the tree alone, for a ledger
   * nested under a row that already names what it explains.
   */
  compact?: boolean;
  /**
   * Offer the Raw expression switch. Defaults to `true`; turn it off where the page already
   * shows the expression beside the ledger (the rule page's *When* card).
   */
  rawSwitch?: boolean;
}

/** Whole-expression verdict → its chip label and token classes. */
const resultPresentation = {
  match: { label: 'Rule matches this user', chipClass: 'bg-success-light text-success-text' },
  'no-match': { label: 'Rule does not match', chipClass: 'bg-danger-light text-danger-text' },
  unevaluable: { label: UNDETERMINED_WORD, chipClass: 'bg-neutral-100 text-neutral-700' },
} as const;

const WIDEST_RESULT = Object.values(resultPresentation).reduce((a, b) =>
  b.label.length > a.label.length ? b : a,
);

/** Whether some leaf of the tree states this reason itself. */
function leafCarries(node: ClauseTreeNode, reason: RuleUnevaluableReason): boolean {
  return node.node === 'leaf'
    ? node.reasonCode === reason
    : node.children.some((child) => leafCarries(child, reason));
}

/** The label on the root's line when the root has no connective to name. */
const SINGLE_ROOT_LABEL = 'Condition';

/** The counts line above the tree, plus the authoritative whole-rule verdict. */
const LedgerSummary: React.FC<{ summary: RuleExplanationSummary; badges?: React.ReactNode }> = ({
  summary,
  badges,
}) => {
  const result = resultPresentation[summary.result.outcome];

  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      {/* Each part holds together; the line breaks only between parts, and only when one part
          alone is wider than the card. */}
      <p className="max-w-full shrink-0 py-0.5 text-xs text-neutral-600">
        <span className="whitespace-nowrap">
          {summary.evaluatedClauses} of {summary.totalClauses} clause
          {summary.totalClauses === 1 ? '' : 's'} evaluated
        </span>
        {summary.notEvaluatedClauses > 0 && (
          <>
            {' '}
            <span className="whitespace-nowrap">· {summary.notEvaluatedClauses} not evaluated</span>
          </>
        )}
        {summary.needsGroupContext > 0 && (
          <>
            {' '}
            <span className="whitespace-nowrap">
              ({summary.needsGroupContext} needs group context)
            </span>
          </>
        )}
      </p>
      {/* Reversed, so the chip is first from the right and qualifiers wrap beneath it; never
          narrower than the chip, so the chip drops whole below a long count. */}
      <div className="flex min-w-min flex-1 flex-row-reverse flex-wrap items-center gap-(--sp-inline)">
        <StableWidth
          reserve={
            <span className="rounded-md px-2 py-0.5 text-xs font-medium">
              {WIDEST_RESULT.label}
            </span>
          }
          align="end"
          className="shrink-0"
        >
          <span
            className={`rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${result.chipClass}`}
          >
            {result.label}
          </span>
        </StableWidth>
        {badges}
      </div>
    </div>
  );
};

/**
 * Explains one rule condition against one user as a tree: the counts sentence
 * and whole-rule verdict, a raw/tree view toggle, and either the nested
 * `&&`/`||` structure or the raw EL text.
 */
const ClauseLedger: React.FC<ClauseLedgerProps> = ({
  expression,
  user,
  groupContext,
  maxClauses,
  resolveGroupName,
  defaultShowRaw,
  badges,
  compact = false,
  rawSwitch = true,
}) => {
  const {
    explanation,
    resolveGroupName: mergedResolveGroupName,
    showRaw,
    toggleRaw,
  } = useClauseLedger(expression, user, {
    groupContext,
    maxClauses,
    resolveGroupName,
    defaultShowRaw,
  });

  const { tree } = explanation;
  const { result } = explanation.summary;
  // A whole-rule reason (a `;`, a `===`) that no clause states is said under the summary.
  const wholeRuleReason =
    result.outcome === 'unevaluable' &&
    !(tree.node === 'leaf' && tree.expressionText === '') &&
    !leafCarries(tree, result.reasonCode)
      ? unevaluableReasonText(result.reasonCode, result.functionName)
      : undefined;
  const rootLabel = tree.node === 'connective' ? CONNECTIVE_LABEL[tree.kind] : SINGLE_ROOT_LABEL;

  return (
    <div className="space-y-2">
      <LedgerSummary summary={explanation.summary} badges={badges} />
      {wholeRuleReason && <p className="text-xs break-words text-neutral-600">{wholeRuleReason}</p>}

      {/* One line, in both views, so the switch keeps its place and its focus. */}
      {!compact && (
        <div className="flex items-center justify-between gap-2">
          <Eyebrow>{rootLabel}</Eyebrow>
          {rawSwitch && <Switch label="Raw expression" checked={showRaw} onChange={toggleRaw} />}
        </div>
      )}

      {showRaw && !compact && rawSwitch ? (
        <RawExpressionWell
          expression={expression}
          result={explanation.summary.result}
          resolveGroupName={mergedResolveGroupName}
        />
      ) : tree.node === 'leaf' && tree.expressionText === '' ? (
        // An unparsed or empty condition roots at a leaf with no text; a blank
        // <code> block beside the chip says nothing, so name the state instead.
        <div className="space-y-1 text-xs text-neutral-600">
          <p>This condition could not be read clause by clause.</p>
          {tree.reasonCode !== undefined && (
            <p>{unevaluableReasonText(tree.reasonCode, tree.functionName)}</p>
          )}
        </div>
      ) : tree.node === 'connective' ? (
        <ClauseLedgerBranch
          node={tree}
          resolveGroupName={mergedResolveGroupName}
          showLabel={false}
        />
      ) : (
        <ClauseTreeNodeView node={tree} resolveGroupName={mergedResolveGroupName} />
      )}
    </div>
  );
};

export default ClauseLedger;
