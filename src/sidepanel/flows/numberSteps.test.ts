/** @module sidepanel/flows/numberSteps.test */
import { describe, expect, it } from 'vitest';
import type { FlowContent, FlowStepNode } from '../../shared/workflows/types';
import { FLOW_IDS, LARKSPUR_CONTENTS } from './flowFixtures';
import { countSteps, flattenSteps, numberSteps } from './numberSteps';

type Branch = FlowStepNode['branches'][number];

const leaf = (stepKey: string, ...branches: Branch[]): FlowStepNode => ({ stepKey, branches });
const keysIn = (nodes: FlowStepNode[]): string[] =>
  nodes.flatMap((node) => [
    node.stepKey,
    ...node.branches.flatMap((branch) => keysIn(branch.steps)),
  ]);
/** A flow of bare cards in this order. */
const flowOf = (order: FlowStepNode[]): FlowContent => ({
  flowId: 1,
  steps: keysIn(order).map((key) => ({
    key,
    name: 'Compose',
    app: null,
    connectionId: null,
    fields: [],
    returns: [],
  })),
  order,
});
const placesIn = (order: FlowStepNode[]) =>
  flattenSteps(numberSteps(flowOf(order))).map(({ step, place }) => [step.key, place]);
/** The marks of this many steps inside one card, `depth` levels in. */
const marksAt = (depth: number, count: number) => {
  let nodes = Array.from({ length: count }, (_, at) => leaf(`n${at}`));
  for (let at = depth; at > 0; at -= 1) nodes = [leaf(`c${at}`, { when: 'Then', steps: nodes })];
  return flattenSteps(numberSteps(flowOf(nodes)))
    .slice(depth)
    .map(({ number }) => number);
};

describe('numberSteps', () => {
  const contentOf = (id: number) => {
    const state = LARKSPUR_CONTENTS.get(id);
    if (state?.status !== 'read') throw new Error('fixture flow is not read');
    return state.content;
  };
  const conversion = contentOf(FLOW_IDS.conversion);
  const known = conversion.order ?? [];

  it('letters the steps in a card across its branches, and the step after it carries on', () => {
    const steps = numberSteps(conversion);
    expect(steps.map((step) => step.number)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    expect(
      steps[4].branches.map(({ when, steps: inside }) => [when, inside.map((s) => s.number)]),
    ).toEqual([
      ['Then', ['A', 'B', 'C', 'D', 'E']],
      ['Else', ['F', 'G']],
    ]);
  });

  it('numbers nothing in a branch whose order is not known, and carries on after it', () => {
    const steps = ['a', 'b', 'c', 'd'].map((key) => ({ ...conversion.steps[0], key }));
    const order: FlowStepNode[] = [
      {
        stepKey: 'a',
        branches: [{ when: 'Try', steps: [leaf('b'), leaf('c')], unordered: true }],
      },
      leaf('d'),
    ];
    const numbered = flattenSteps(numberSteps({ flowId: 1, steps, order }));
    expect(numbered.map(({ number }) => number)).toEqual(['1', null, null, '2']);
    expect(numbered.map(({ place }) => place)).toEqual(['1', null, null, '2']);
  });

  it('numbers nothing when the order is not known, and keeps the nesting', () => {
    const steps = ['a', 'b'].map((key) => ({ ...conversion.steps[0], key }));
    const inner: FlowStepNode = { stepKey: 'b', branches: [] };
    const unordered: FlowStepNode[] = [
      { stepKey: 'a', branches: [{ when: 'If error', steps: [inner] }] },
    ];
    const [only, ...rest] = numberSteps({ flowId: 1, steps, order: null, unordered });
    expect(rest).toEqual([]);
    expect(only.number).toBeNull();
    expect(only.place).toBeNull();
    expect(only.branches[0].steps.map(({ step, number }) => [step.key, number])).toEqual([
      ['b', null],
    ]);
  });

  it('follows the order, not the array', () => {
    const { steps: listed } = flowOf([leaf('s0'), leaf('s1')]);
    const steps = numberSteps({ flowId: 1, steps: listed, order: [leaf('s1'), leaf('s0')] });
    expect(steps.map(({ number, step }) => [number, step.key])).toEqual([
      ['1', 's1'],
      ['2', 's0'],
    ]);
  });

  it.each([
    ['is unknown', null],
    ['misses a step', known.slice(1)],
    ['repeats a step', [...known, known[0]]],
    ['names a step the flow lacks', [...known, { stepKey: 'gone', branches: [] }]],
  ])('shows every step without numbers when the order %s', (_why, order) => {
    const steps = flattenSteps(numberSteps({ ...conversion, order }));
    expect(steps.map(({ step }) => step)).toEqual(conversion.steps);
    expect(steps.every(({ number, place }) => number === null && place === null)).toBe(true);
  });

  it('names a step by every mark down to it, and repeats the marks past four levels', () => {
    const deep = leaf('i', {
      when: 'Then',
      steps: [leaf('A again', { when: 'Then', steps: [leaf('I again')] })],
    });
    const order = [
      leaf('first'),
      leaf(
        'card',
        { when: 'If', steps: [leaf('a')] },
        {
          when: 'Else',
          steps: [
            leaf(
              'b',
              { when: 'If', steps: [leaf('b1')] },
              { when: 'Else if', steps: [leaf('b2', { when: 'Then', steps: [deep] })] },
              { when: 'Else', steps: [leaf('b3')] },
            ),
          ],
        },
      ),
      leaf('last'),
    ];
    expect(placesIn(order)).toEqual([
      ['first', '1'],
      ['card', '2'],
      ['a', '2.A'],
      ['b', '2.B'],
      ['b1', '2.B.I'],
      ['b2', '2.B.II'],
      ['i', '2.B.II.i'],
      ['A again', '2.B.II.i.A'],
      ['I again', '2.B.II.i.A.I'],
      ['b3', '2.B.III'],
      ['last', '3'],
    ]);
    expect(countSteps(numberSteps(flowOf(order)))).toEqual({ top: 3, nested: 8 });
  });

  it('starts each card at A', () => {
    const inside = (key: string): Branch => ({ when: 'Then', steps: [leaf(key)] });
    expect(placesIn([leaf('x', inside('x1')), leaf('y', inside('y1'))])).toEqual([
      ['x', '1'],
      ['x1', '1.A'],
      ['y', '2'],
      ['y1', '2.A'],
    ]);
  });

  it('goes on to AA after Z', () => {
    const marks = marksAt(1, 703);
    expect(marks.slice(24, 28)).toEqual(['Y', 'Z', 'AA', 'AB']);
    expect(marks.slice(51, 53)).toEqual(['AZ', 'BA']);
    expect(marks.slice(701)).toEqual(['ZZ', 'AAA']);
  });

  it('counts in roman numerals two and three levels in', () => {
    const numerals =
      'I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX'.split(' ');
    expect(marksAt(2, 20)).toEqual(numerals);
    expect(marksAt(3, 20)).toEqual(numerals.map((numeral) => numeral.toLowerCase()));
  });

  it('keeps which field decides a branch', () => {
    const [only] = numberSteps(flowOf([leaf('a', { when: 'If', test: 'f1', steps: [leaf('b')] })]));
    expect(only.branches[0]).toMatchObject({ when: 'If', test: 'f1' });
  });
});
