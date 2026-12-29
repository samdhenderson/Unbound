import { describe, expect, it } from 'vitest';
import type { CardRole } from './cardIdentity';
import { stepsUnderBranches } from './flowBranches';
import { flowOrder, type OrderCard } from './flowOrder';
import type { FlowStepNode } from './types';

const card = (key: string, role: CardRole = 'step'): OrderCard => ({
  key,
  role,
  branches: undefined,
  isIfElse: false,
});
const ifElse = (key: string): OrderCard[] => [
  { ...card(key), branches: { [`${key}-t`]: true, [`${key}-f`]: false }, isIfElse: true },
  card(`${key}-t`, 'noop'),
  card(`${key}-f`, 'noop'),
];
const links = (...pairs: string[]) =>
  Object.fromEntries(pairs.map((pair, index) => [`l${index}`, pair.split(' ')]));
const outline = (nodes: FlowStepNode[]): string =>
  nodes
    .map(({ stepKey, branches }) =>
      branches.length === 0
        ? stepKey
        : `${stepKey}(${branches.map(({ steps }) => outline(steps)).join(' | ')})`,
    )
    .join(' ');

describe('stepsUnderBranches', () => {
  const cards = [
    card('a'),
    card('b'),
    ...ifElse('if'),
    ...ifElse('in'),
    card('x'),
    card('y'),
    card('z'),
    card('ji', 'join'),
    card('j', 'join'),
  ];
  const nested = ['if-t in', 'in-t x', 'x ji', 'in-f ji', 'ji j', 'if-f y', 'y j', 'j z'];

  it('keeps steps under their answer when something else leaves the order unknown', () => {
    // `a` leads two ways, which no order settles.
    const forked = links('a b', 'a if', ...nested);
    expect(flowOrder(cards, forked)).toBeNull();
    expect(outline(stepsUnderBranches(cards, forked))).toBe('a b if(in(x | ) | y) z');
  });

  it('leaves a step both answers lead to outside', () => {
    const met = links('a if', 'if-t x', 'if-f y', 'x z', 'y z');
    expect(outline(stepsUnderBranches(cards, met))).toBe('a b if(x | y) in z');
  });

  it('places nothing when one answer has no links, as it may still rejoin', () => {
    expect(outline(stepsUnderBranches(cards, links('a if', 'if-t x', 'x j', 'j z')))).toBe(
      'a b if in x y z',
    );
  });

  it('lists the steps flat when the links are unreadable or loop', () => {
    const flat = 'a b if in x y z';
    expect(outline(stepsUnderBranches(cards, undefined))).toBe(flat);
    const loop = links('if-t in', 'if-f y', 'in-t if', 'in-f x');
    expect(outline(stepsUnderBranches(cards, loop)).match(/\w+/g)).toHaveLength(7);
  });
});
