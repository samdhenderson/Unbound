/**
 * @module shared/rules/builder/lint/readings.test
 * @description Pins the reading lints: an unparenthesised AND inside an OR and its fix, a
 * chained comparison with a fix only where one grouping makes sense, and a `matches` pattern
 * that answers differently as a full match and as a find.
 */

import { describe, expect, it } from 'vitest';
import { createDoc, editDoc } from '../document';
import { lintChainedComparison, lintMatchesMode, lintMixedConnectives } from './readings';
import type { Finding } from './types';

function applied(source: string, finding: Finding): string {
  if (!finding.fix) throw new Error('finding has no fix');
  const edit = editDoc(createDoc(source), finding.fix.patches);
  if (!edit.ok) throw new Error('fix refused');
  return edit.doc.source;
}

describe('lintMixedConnectives', () => {
  it('reports an AND inside an OR, and the fix parenthesises it', () => {
    const source = 'user.a == "x" OR user.b == "y" AND user.c == "z"';
    const [finding, ...rest] = lintMixedConnectives(createDoc(source));
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({ code: 'mixed-connectives', severity: 'info' });
    expect(applied(source, finding)).toBe('user.a == "x" OR (user.b == "y" AND user.c == "z")');
  });

  it('reads && and || the same way', () => {
    const source = 'user.a == "x" && user.b == "y" || user.c == "z"';
    const [finding] = lintMixedConnectives(createDoc(source));
    expect(applied(source, finding)).toBe('(user.a == "x" && user.b == "y") || user.c == "z"');
  });

  it('reports nothing once parenthesised, or with one connective', () => {
    expect(
      lintMixedConnectives(createDoc('user.a == "x" OR (user.b == "y" AND user.c == "z")')),
    ).toEqual([]);
    expect(lintMixedConnectives(createDoc('user.a == "x" AND user.b == "y"'))).toEqual([]);
  });
});

describe('lintChainedComparison', () => {
  it('parenthesises an ordering compared with a boolean', () => {
    const source = 'user.level > 3 == true';
    const [finding] = lintChainedComparison(createDoc(source));
    expect(finding).toMatchObject({ code: 'chained-comparison', severity: 'danger' });
    expect(applied(source, finding)).toBe('(user.level > 3) == true');
  });

  it('offers no fix where the grouping is ambiguous', () => {
    const [finding] = lintChainedComparison(createDoc('user.a == user.b == user.c'));
    expect(finding).toMatchObject({ code: 'chained-comparison' });
    expect(finding.fix).toBeUndefined();
  });

  it('reports nothing for a parenthesised comparison', () => {
    expect(lintChainedComparison(createDoc('(user.level > 3) == true'))).toEqual([]);
  });
});

describe('lintMatchesMode', () => {
  it('notes a pattern that is neither anchored nor open at both ends', () => {
    expect(lintMatchesMode(createDoc('user.email matches "example"'))).toMatchObject([
      { code: 'matches-mode', severity: 'info' },
    ]);
    expect(lintMatchesMode(createDoc('user.email matches "^example"'))).toHaveLength(1);
  });

  it('notes a top-level | the anchors do not cover, and an escaped dot at the end', () => {
    expect(lintMatchesMode(createDoc('user.email matches "^a|b$"'))).toHaveLength(1);
    expect(lintMatchesMode(createDoc('user.email matches "^abc\\.*"'))).toHaveLength(1);
    expect(lintMatchesMode(createDoc('user.email matches "^(a|b)$"'))).toEqual([]);
  });

  it('is silent where both modes agree', () => {
    for (const pattern of ['^ex.*$', '.*example.*', '(?i)^Example$', '.*@example\\\\.com$']) {
      expect(lintMatchesMode(createDoc(`user.email matches "${pattern}"`))).toEqual([]);
    }
  });
});
