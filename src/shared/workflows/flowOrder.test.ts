import { describe, it, expect } from 'vitest';
import type { CardRole } from './cardIdentity';
import { flowOrder, type OrderCard } from './flowOrder';
import type { FlowStepNode } from './types';

const card = (key: string, role: CardRole = 'step', branches?: unknown): OrderCard => ({
  key,
  role,
  branches,
  isIfElse: false,
});
/** An If/Else and the two spacer cards its branches start at, as Workflows stores them. */
const ifElse = (key: string): OrderCard[] => [
  { ...card(key, 'step', { [`${key}-t`]: true, [`${key}-f`]: false }), isIfElse: true },
  card(`${key}-t`, 'noop'),
  card(`${key}-f`, 'noop'),
];
const links = (...pairs: [string, string][]) =>
  Object.fromEntries(pairs.map((pair, index) => [`link${index}`, pair]));

/** `a b(c | d) e` for a, then b with c under Then and d under Else, then e. */
const outline = (nodes: FlowStepNode[] | null): string | null =>
  nodes &&
  nodes
    .map(({ stepKey, branches }) =>
      branches.length === 0
        ? stepKey
        : `${stepKey}(${branches.map((branch) => outline(branch.steps)).join(' | ')})`,
    )
    .join(' ');

describe('flowOrder', () => {
  it('follows the links, not the list', () => {
    const cards = [card('return'), card('start'), card('middle')];
    expect(outline(flowOrder(cards, links(['middle', 'return'], ['start', 'middle'])))).toBe(
      'start middle return',
    );
  });

  it('walks through a spacer and ignores a note nothing links to', () => {
    const cards = [card('a'), card('gap', 'noop'), card('b'), card('note', 'comment')];
    expect(outline(flowOrder(cards, links(['a', 'gap'], ['gap', 'b'])))).toBe('a b');
  });

  it('puts each branch under its answer and carries on after the join', () => {
    const cards = [card('a'), ...ifElse('if'), card('x'), card('y'), card('j', 'join'), card('z')];
    const order = flowOrder(
      cards,
      links(
        ['a', 'if'],
        ['if-f', 'j'],
        ['if-f', 'y'],
        ['if-t', 'x'],
        ['if-t', 'j'],
        ['x', 'j'],
        ['y', 'j'],
        ['j', 'z'],
      ),
    );
    expect(outline(order)).toBe('a if(x | y) z');
    expect(order?.[1].branches.map((branch) => branch.when)).toEqual(['Then', 'Else']);
  });

  it('reads an Else linked straight to the join as empty', () => {
    const cards = [...ifElse('if'), card('x'), card('j', 'join'), card('z')];
    expect(
      outline(flowOrder(cards, links(['if-t', 'x'], ['x', 'j'], ['if-f', 'j'], ['j', 'z']))),
    ).toBe('if(x | ) z');
  });

  it('gives no order when a card other than the If/Else branches', () => {
    const cards = [
      ...ifElse('try').map((one) => ({ ...one, isIfElse: false })),
      card('x'),
      card('y'),
    ];
    expect(flowOrder(cards, links(['try-t', 'x'], ['try-f', 'y']))).toBeNull();
  });

  it('nests one If/Else inside another', () => {
    const cards = [
      ...ifElse('outer'),
      ...ifElse('inner'),
      card('p'),
      card('q'),
      card('ji', 'join'),
      card('r'),
      card('s'),
      card('jo', 'join'),
    ];
    const order = flowOrder(
      cards,
      links(
        ['outer-t', 'inner'],
        ['outer-t', 'jo'],
        ['inner-t', 'p'],
        ['inner-t', 'ji'],
        ['inner-f', 'q'],
        ['inner-f', 'ji'],
        ['p', 'ji'],
        ['q', 'ji'],
        ['ji', 'r'],
        ['r', 'jo'],
        ['outer-f', 's'],
        ['outer-f', 'jo'],
        ['s', 'jo'],
      ),
    );
    expect(outline(order)).toBe('outer(inner(p | q) r | s)');
  });

  /** Saved this way by Workflows: each card in a branch also links to where the branches meet. */
  const LINKED_TO_THE_JOIN: [string, string][] = [
    ['a', 'outer'],
    ['outer-t', 'p'],
    ['outer-t', 'jo'],
    ['p', 'q'],
    ['p', 'jo'],
    ['q', 'inner'],
    ['q', 'jo'],
    ['inner-t', 'r'],
    ['inner-t', 'ji'],
    ['r', 's'],
    ['r', 'ji'],
    ['s', 'ji'],
    ['inner-f', 'ji'],
    ['ji', 'jo'],
    ['outer-f', 'x'],
    ['outer-f', 'jo'],
    ['x', 'jo'],
    ['jo', 'z'],
  ];
  const NESTED = [
    ...ifElse('outer'),
    ...ifElse('inner'),
    card('ji', 'join'),
    card('jo', 'join'),
    ...['a', 'p', 'q', 'r', 's', 'x', 'z'].map((key) => card(key)),
  ];

  it('nests branches whose every card also links to the join', () => {
    expect(outline(flowOrder(NESTED, links(...LINKED_TO_THE_JOIN)))).toBe(
      'a outer(p q inner(r s | ) | x) z',
    );
  });

  it('gives no order when such a link names a join the branch does not end at', () => {
    const wrong = LINKED_TO_THE_JOIN.map(([from, to]): [string, string] =>
      from === 'r' && to === 'ji' ? ['r', 'jo'] : [from, to],
    );
    expect(flowOrder(NESTED, links(...wrong))).toBeNull();
  });

  it('orders a flow of one step, and a flow of none', () => {
    expect(outline(flowOrder([card('only')], {}))).toBe('only');
    expect(flowOrder([], {})).toEqual([]);
  });

  it.each<[string, OrderCard[], unknown]>([
    ['the links are missing', [card('a'), card('b')], undefined],
    ['the links are in another shape', [card('a'), card('b')], { l: ['a', 'b', 'c'] }],
    ['a link names an unknown card', [card('a'), card('b')], links(['a', 'b'], ['b', 'ghost'])],
    ['a step is not linked', [card('a'), card('b'), card('c')], links(['a', 'b'])],
    ['the links loop', [card('a'), card('b'), card('c')], links(['b', 'c'], ['c', 'b'])],
    [
      'a plain step has two ways on',
      [card('a'), card('b'), card('c')],
      links(['a', 'b'], ['a', 'c']),
    ],
    [
      'two steps meet without a join',
      [card('a'), card('b'), card('c')],
      links(['a', 'c'], ['b', 'c']),
    ],
    [
      'the branches end in different places',
      [...ifElse('if'), card('x'), card('j', 'join')],
      links(['if-t', 'x'], ['x', 'j']),
    ],
    [
      'a branch names one join and ends at none',
      [...ifElse('if'), card('x'), card('y'), card('j', 'join')],
      links(['if-t', 'x'], ['if-t', 'j'], ['if-f', 'y'], ['if-f', 'j'], ['y', 'j']),
    ],
    [
      'a branch leads to two steps',
      [...ifElse('if'), card('x'), card('y')],
      links(['if-t', 'x'], ['if-t', 'y']),
    ],
    [
      'a branch key names no card',
      [{ ...card('if', 'step', { t: true, f: false }), isIfElse: true }],
      {},
    ],
    [
      'the branch marks are not one true and one false',
      [{ ...card('if', 'step', { t: true, f: true }), isIfElse: true }],
      {},
    ],
    ['the branches are in another shape', [card('if', 'step', { t: 'yes' })], {}],
    ['a join closes nothing', [card('a'), card('j', 'join')], links(['a', 'j'])],
    ['two cards share an id', [card('a'), card('a')], {}],
  ])('gives no order when %s', (_case, cards, orderings) => {
    expect(flowOrder(cards, orderings)).toBeNull();
  });
});
