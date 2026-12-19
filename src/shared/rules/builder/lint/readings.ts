/**
 * @module shared/rules/builder/lint/readings
 * @description Lints about text the evaluator reads one way where Okta documents none: an
 * unparenthesised mix of AND and OR, and comparisons chained without parentheses.
 *
 * @see docs/rule-builder.md
 */

import type jsep from 'jsep';
import { asBinaryExpression, asLiteral, COMPARISON_OPERATORS } from '../../clauseShape';
import {
  RULE_CONJUNCTIVE_OPERATORS,
  RULE_DISJUNCTIVE_OPERATORS,
  isChainedComparison,
  isComparisonOperator,
} from '../../../ruleEvaluator';
import { isParenthesised, MATCHES_OPERATOR, type SpannedExpression } from '../../ruleParser';
import type { RuleDoc } from '../document';
import type { TextPatch } from '../patch';
import type { Finding } from './types';
import { walkNodes } from './walk';

/** Parentheses around a node's own span. */
function wrap(node: SpannedExpression): TextPatch[] {
  const [start, end] = node.span;
  return [
    { start, end: start, text: '(' },
    { start: end, end, text: ')' },
  ];
}

/**
 * `mixed-connectives`: an AND standing unparenthesised as an operand of an OR
 * (`a OR b AND c`). Okta documents no precedence, and the panel reads AND as binding tighter,
 * as SpEL does. The fix writes the parentheses that reading implies, so the text says what
 * the panel answers for.
 *
 * @param doc - The document.
 * @returns One finding per such AND.
 */
export function lintMixedConnectives(doc: RuleDoc): Finding[] {
  if (!doc.parse.ok) return [];
  const findings: Finding[] = [];
  walkNodes(doc.parse.ast, (node) => {
    const or = asBinaryExpression(node);
    if (!or || !RULE_DISJUNCTIVE_OPERATORS.has(or.operator)) return;
    for (const side of [or.left, or.right] as SpannedExpression[]) {
      const and = asBinaryExpression(side);
      if (!and || !RULE_CONJUNCTIVE_OPERATORS.has(and.operator) || isParenthesised(side)) continue;
      findings.push({
        code: 'mixed-connectives',
        severity: 'info',
        span: side.span,
        fix: { code: 'parenthesise-and', patches: wrap(side) },
      });
    }
  });
  return findings;
}

/** Whether a comparison operator is `==` or `!=`, in any spelling. */
function isEquality(operator: string): boolean {
  const meaning = COMPARISON_OPERATORS.get(operator);
  return meaning === 'eq' || meaning === 'ne';
}

/**
 * The comparison a chain's fix parenthesises, when only one grouping makes sense: the outer
 * operator is `==` or `!=` against a boolean literal, and the inner one is an ordering or
 * `matches`, whose other grouping would order or match against a boolean
 * (`user.level > 3 == true`).
 */
function unambiguousInner(outer: jsep.BinaryExpression): SpannedExpression | undefined {
  if (!isEquality(outer.operator)) return undefined;
  const sides = [outer.left, outer.right] as SpannedExpression[];
  const inner = sides.find((side) => {
    const binary = asBinaryExpression(side);
    return binary !== undefined && isComparisonOperator(binary.operator) && !isParenthesised(side);
  });
  const other = sides.find((side) => side !== inner);
  if (!inner || !other || typeof asLiteral(other)?.value !== 'boolean') return undefined;
  const operator = asBinaryExpression(inner)?.operator ?? '';
  return operator === MATCHES_OPERATOR ||
    (COMPARISON_OPERATORS.has(operator) && !isEquality(operator))
    ? inner
    : undefined;
}

/**
 * `chained-comparison`: a comparison with another, unparenthesised, as an operand
 * (`a < b == c`). SpEL refuses it, and the evaluator withholds the whole rule. The fix
 * parenthesises the inner comparison only where one grouping makes sense.
 *
 * @param doc - The document.
 * @returns One finding per chain.
 */
export function lintChainedComparison(doc: RuleDoc): Finding[] {
  if (!doc.parse.ok) return [];
  const findings: Finding[] = [];
  walkNodes(doc.parse.ast, (node) => {
    const outer = asBinaryExpression(node);
    if (!outer || !isChainedComparison(outer)) return;
    const finding: Finding = { code: 'chained-comparison', severity: 'danger', span: node.span };
    const inner = unambiguousInner(outer);
    findings.push(
      inner
        ? { ...finding, fix: { code: 'parenthesise-comparison', patches: wrap(inner) } }
        : finding,
    );
  });
  return findings;
}
