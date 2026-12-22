/**
 * Tests for whether a group's row order can change a group rule's verdict, checked against the
 * evaluator: for each rule, the verdicts of the text and of the text with the stopping row
 * moved last are compared over every user of a small attribute space.
 */
import { describe, expect, it } from 'vitest';
import { sentenceOf } from '../../../../test/factories/sentence';
import { tryEvaluateRuleExpressionDetailed } from '../../../ruleEvaluator';
import type { OktaUser } from '../../../types';
import { createDoc } from '../document';
import { nodeAt } from '../tree/navigate';
import { projectTree } from '../tree/project';
import { allPlaced } from './editKit';
import { groupOrderMatters, rowOrderMatters, rowTextMayStop } from './orderMatters';
import type { SentenceGroup } from './types';

/** The deepest group with two or more rows: each case has exactly one. */
function movedGroup(group: SentenceGroup): SentenceGroup | undefined {
  for (const child of group.children) {
    if (child.kind !== 'group') continue;
    const inner = movedGroup(child);
    if (inner) return inner;
  }
  return group.children.length >= 2 ? group : undefined;
}

/** Every user over p (boolean or unset) and q, r ("x" or "y"). */
const USERS: OktaUser[] = [true, false, undefined].flatMap((p) =>
  ['x', 'y'].flatMap((q) =>
    ['x', 'y'].map((r): OktaUser => ({
      id: '00uFAKEORDER',
      status: 'ACTIVE',
      profile: {
        login: 'user@example.com',
        email: 'user@example.com',
        firstName: 'Ada',
        lastName: 'Example',
        ...(p === undefined ? {} : { p }),
        q,
        r,
      },
    })),
  ),
);

const verdict = (text: string, user: OktaUser) =>
  tryEvaluateRuleExpressionDetailed(text, user).outcome;

/** Whether some user gets a different verdict from the two texts. */
const verdictsDiffer = (text: string, moved: string) =>
  USERS.some((user) => verdict(text, user) !== verdict(moved, user));

describe('groupOrderMatters', () => {
  it.each([
    ['user.p || user.q == "x"', 'user.q == "x" || user.p', true],
    ['user.p && user.q == "x"', 'user.q == "x" && user.p', false],
    [
      '(user.p && user.q == "x") || user.r == "x"',
      '(user.q == "x" && user.p) || user.r == "x"',
      true,
    ],
    [
      '(user.p || user.q == "x") && user.r == "x"',
      '(user.q == "x" || user.p) && user.r == "x"',
      true,
    ],
    ['!(user.p || user.q == "x")', '!(user.q == "x" || user.p)', false],
    ['!(user.p && user.q == "x")', '!(user.q == "x" && user.p)', true],
    ['user.p || user.q == "x" || user.r == "x"', 'user.q == "x" || user.r == "x" || user.p', true],
  ])('%s: %s', (text, moved, matters) => {
    const sentence = sentenceOf(text);
    if (sentence.shape !== 'condition') throw new Error(sentence.shape);
    const group = movedGroup(sentence.root);
    if (!group) throw new Error('no group of two rows');
    expect(groupOrderMatters(sentence, group)).toBe(matters);
    expect(verdictsDiffer(text, moved)).toBe(matters);
  });

  it('says nothing for a group of one row', () => {
    const sentence = sentenceOf('user.p');
    if (sentence.shape !== 'condition') throw new Error(sentence.shape);
    expect(groupOrderMatters(sentence, sentence.root)).toBe(false);
  });
});

describe('rowTextMayStop', () => {
  it('reads a row that stops for a user without the attribute', () => {
    expect(rowTextMayStop('user.p')).toBe(true);
    expect(rowTextMayStop('String.startsWith(user.level, "3")')).toBe(true);
    // Test 37 B (missing > text) also fits a stop (ADR 0039, §3).
    expect(rowTextMayStop('user.level > 3')).toBe(true);
  });

  it('reads a row that answers for every user, and text that does not parse', () => {
    expect(rowTextMayStop('user.q == "x"')).toBe(false);
    expect(rowTextMayStop('user.q ==')).toBe(false);
  });
});

/** Users over p (boolean or unset), q ("x" or "y"), n (1, 7 or unset), t ("VP x", "Exec" or unset). */
const ROW_USERS: OktaUser[] = [true, false, undefined].flatMap((p) =>
  ['x', 'y'].flatMap((q) =>
    [1, 7, undefined].flatMap((n) =>
      ['VP x', 'Exec', undefined].map((t): OktaUser => ({
        id: '00uFAKEORDER',
        status: 'ACTIVE',
        profile: {
          login: 'user@example.com',
          email: 'user@example.com',
          firstName: 'Ada',
          lastName: 'Example',
          q,
          ...(p === undefined ? {} : { p }),
          ...(n === undefined ? {} : { n }),
          ...(t === undefined ? {} : { t }),
        },
      })),
    ),
  ),
);

/** Whether the order mark is on the row whose text is `row`. */
function marked(text: string, row: string): boolean {
  const tree = projectTree(createDoc(text), 'groupRule');
  const sentence = sentenceOf(text);
  const placed = allPlaced(sentence).find(({ item, parent }) => {
    const node = nodeAt(tree, item.path);
    return parent && item.kind !== 'group' && node && text.slice(...node.inner) === row;
  });
  if (!placed) throw new Error(`no row ${row}`);
  return rowOrderMatters({ sentence, tree, source: text }, placed.item, placed.parent);
}

describe('rowOrderMatters', () => {
  it.each([
    ['!user.p || user.q == "x"', 'user.p', 'user.q == "x" || !user.p', true],
    [
      '(!user.p && user.q == "x") || user.t == "Exec"',
      'user.p',
      '(user.q == "x" && !user.p) || user.t == "Exec"',
      true,
    ],
    // The unit whose place matters is the nested group.
    [
      'user.q == "x" || (user.p && user.t == "Exec")',
      'user.p',
      '(user.p && user.t == "Exec") || user.q == "x"',
      true,
    ],
    [
      'String.startsWith(user.t, "VP") || user.t == null',
      'String.startsWith(user.t, "VP")',
      'user.t == null || String.startsWith(user.t, "VP")',
      true,
    ],
    // A missing value on the left of > may stop (ADR 0039, §3: test 37 B fits a stop).
    ['user.n > 5 || user.n == null', 'user.n > 5', 'user.n == null || user.n > 5', true],
    // Every other row reads only the stopping row's attribute and cannot match without it.
    [
      'String.startsWith(user.t, "VP") || String.startsWith(user.t, "Eng")',
      'String.startsWith(user.t, "VP")',
      'String.startsWith(user.t, "Eng") || String.startsWith(user.t, "VP")',
      false,
    ],
    ['user.n >= 5 || user.n == 1', 'user.n >= 5', 'user.n == 1 || user.n >= 5', false],
    // login is set on every user.
    [
      'String.startsWith(user.login, "a") || user.q == "x"',
      'String.startsWith(user.login, "a")',
      'user.q == "x" || String.startsWith(user.login, "a")',
      false,
    ],
  ])('%s, row %s', (text, row, moved, matters) => {
    expect(marked(text, row)).toBe(matters);
    expect(ROW_USERS.some((user) => verdict(text, user) !== verdict(moved, user))).toBe(matters);
  });

  it('does not mark a row that cannot stop, or one under a root all', () => {
    expect(marked('!user.p || user.q == "x"', 'user.q == "x"')).toBe(false);
    expect(marked('user.p && user.q == "x"', 'user.p')).toBe(false);
  });
});
