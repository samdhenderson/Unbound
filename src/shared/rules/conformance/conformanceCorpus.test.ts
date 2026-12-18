/**
 * The conformance corpus: each row's expected result for its fixture, and the invariants that
 * keep the table honest (a withheld row never expects a verdict, every documented row quotes
 * Okta). See docs/rule-expression.md, "Conformance corpus".
 */
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { tryEvaluateRuleExpressionDetailed } from '../../ruleEvaluator';
import { CONFORMANCE_ROWS } from './conformanceCorpus';
import { CONFORMANCE_FIXTURES } from './conformanceFixtures';
import {
  OPEN_QUESTIONS,
  openQuestions,
  summarizeConformance,
  type ConformanceRow,
} from './conformanceTypes';

const AUDITED_EXPRESSIONS = 185;

const label = (r: ConformanceRow) =>
  `${r.fixture} ${JSON.stringify(r.expression)} [${r.basis.kind}]`;

const isVerdict = (r: ConformanceRow) => r.expected.outcome !== 'unevaluable';

describe('conformance corpus: each row against the evaluator', () => {
  it.each(CONFORMANCE_ROWS.map((r) => [label(r), r] as const))('%s', (_label, r) => {
    const { user, groups } = CONFORMANCE_FIXTURES[r.fixture];
    expect(tryEvaluateRuleExpressionDetailed(r.expression, user, groups)).toEqual(r.expected);
  });
});

describe('conformance corpus: invariants', () => {
  it('has one row per expression and fixture', () => {
    const keys = CONFORMANCE_ROWS.map((r) => `${r.fixture}\u0000${r.expression}`);
    expect(keys.length - new Set(keys).size).toBe(0);
  });

  it('never expects a verdict from a withheld or gap row', () => {
    const offenders = CONFORMANCE_ROWS.filter(
      (r) => (r.basis.kind === 'withheld' || r.basis.kind === 'gap') && isVerdict(r),
    ).map(label);
    expect(offenders).toEqual([]);
  });

  it('expects a verdict from every agreed and suspect row, naming two readings or more', () => {
    const offenders = CONFORMANCE_ROWS.filter((r) => {
      if (r.basis.kind !== 'agreed' && r.basis.kind !== 'suspect') return false;
      return !isVerdict(r) || new Set(r.basis.readings).size < 2;
    }).map(label);
    expect(offenders).toEqual([]);
  });

  it('gives every gap row the answer it should give and its evidence', () => {
    const offenders = CONFORMANCE_ROWS.filter((r) => {
      if (r.basis.kind !== 'gap') return false;
      const { toward } = r.basis;
      return toward.kind === 'documented'
        ? toward.cite.quote.trim() === ''
        : new Set(toward.readings).size < 2;
    }).map(label);
    expect(offenders).toEqual([]);
  });

  it('quotes Okta on every documented row', () => {
    const offenders = CONFORMANCE_ROWS.filter(
      (r) => r.basis.kind === 'documented' && r.basis.cite.quote.trim() === '',
    ).map(label);
    expect(offenders).toEqual([]);
  });

  it('cites an existing ADR section on every observed row', () => {
    const offenders = CONFORMANCE_ROWS.filter((r) => {
      if (r.basis.kind !== 'observed') return false;
      const match = /^(docs\/adr\/\d{4}-[\w-]+\.md) §\d+$/.exec(r.basis.record);
      return !match || !existsSync(match[1]);
    }).map(label);
    expect(offenders).toEqual([]);
  });

  it('covers every expression of the audit matrix', () => {
    const covered = new Set(CONFORMANCE_ROWS.map((r) => r.audit));
    const missing = Array.from({ length: AUDITED_EXPRESSIONS }, (_, i) => i + 1).filter(
      (n) => !covered.has(n),
    );
    expect(missing).toEqual([]);
  });

  it('uses every open question it lists', () => {
    expect(openQuestions(CONFORMANCE_ROWS)).toEqual(Object.keys(OPEN_QUESTIONS).sort());
  });

  it('holds these totals per basis', () => {
    expect(summarizeConformance(CONFORMANCE_ROWS)).toEqual({
      documented: 316,
      observed: 4,
      agreed: 112,
      withheld: 128,
      gap: 0,
      suspect: 86,
    });
  });
});
