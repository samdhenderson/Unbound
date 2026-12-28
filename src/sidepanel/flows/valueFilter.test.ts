import { describe, expect, it } from 'vitest';
import type { FlowContent, FlowField, FlowFieldValue } from '../../shared/workflows/types';
import { field, step } from '../../test/factories/flows';
import { NEW_STARTER, NEW_STARTER_GROUPS } from './newStarterFixtures';
import { flattenSteps, numberSteps } from './numberSteps';
import { cardsWith, isSameValue, isUseOf, typedValue, type FlowValue } from './valueFilter';

const passed = (fromStep: string, output: string, path?: string): FlowValue => ({
  kind: 'passed',
  fromStep,
  output,
  path,
});
const typed = (text: string): FlowValue => ({ kind: 'typed', text });

/** Places of the cards left, a heading in brackets. */
function left(picked: FlowValue, content: FlowContent = NEW_STARTER) {
  const steps = numberSteps(content);
  const kept = cardsWith(picked, steps);
  return flattenSteps(steps).flatMap(({ place, step: { key } }) => {
    const card = kept.get(key);
    if (!card) return [];
    return card.show === 'whole' ? [place ?? key] : [`(${place ?? key})`];
  });
}

describe('cardsWith, on the New starter flow', () => {
  it.each<[string, FlowValue, string[]]>([
    [
      'ID from step 1',
      passed('created', 'ID'),
      ['1', '2', '(5)', '5.A', '(5.B)', '5.B.I', '5.B.II', '5.B.III'],
    ],
    ['Result from step 3', passed('lookup', 'Result'), ['3', '4', '6', '8']],
    ['User Type from step 2', passed('read', 'User Type'), ['2', '5']],
    ['Rows from step 6', passed('search', 'Rows'), ['6', '7']],
    ['Office, used only by branch conditions', passed('read', 'Office'), ['2', '(5)', '(5.B)']],
    ['a value nothing uses', passed('created', 'Login'), ['1']],
    ['a whole value, used in part', passed('read', 'User'), ['2', '8']],
    ['text in a field and a branch condition', typed('Lisbon'), ['4', '(5)', '(5.B)']],
    ['the left of a Lookup row', typed(NEW_STARTER_GROUPS.finance), ['3']],
    ['what a Lookup row returns', typed('visitor'), ['3']],
    ['a typed name and the left of a filter', typed('team'), ['4', '6']],
    ['another case', typed('lisbon'), []],
    ['part of a longer text', typed('Hello'), []],
    ['a value picked from a menu', typed('post'), []],
  ])('%s', (_, picked, expected) => {
    expect(left(picked)).toEqual(expected);
  });

  it('keeps only the branches that hold a match or decide by one', () => {
    const steps = numberSteps(NEW_STARTER);
    const branches = (picked: FlowValue, key: string) => [
      ...(cardsWith(picked, steps).get(key)?.branches ?? []),
    ];
    expect(branches(passed('read', 'Office'), 'type')).toEqual([1]);
    expect(branches(passed('read', 'Office'), 'office')).toEqual([0, 1]);
    expect(branches(typed('Porto'), 'office')).toEqual([1]);
    expect(branches(passed('read', 'User Type'), 'type')).toEqual([]);
  });
});

describe('cardsWith, on other values', () => {
  const flow = (fields: Record<string, FlowField[]>, isOrdered = true): FlowContent => ({
    flowId: 1,
    steps: Object.entries(fields).map(([key, held]) => step(key, key, held)),
    order: isOrdered ? Object.keys(fields).map((stepKey) => ({ stepKey, branches: [] })) : null,
  });
  const mapped = (path?: string): FlowFieldValue => ({
    kind: 'mapped',
    fromStep: 'a',
    output: 'User',
    ...(path && { path }),
  });

  it('matches part of a value on that part and anything deeper', () => {
    const content = flow({
      a: [],
      whole: [field('x', mapped())],
      same: [field('x', mapped('profile'))],
      deeper: [field('x', mapped('profile.email'))],
      longer: [field('x', mapped('profileUrl'))],
    });
    expect(left(passed('a', 'User', 'profile'), content)).toEqual(['1', '3', '4']);
    expect(left(passed('a', 'User'), content)).toEqual(['1', '2', '3', '4', '5']);
  });

  it('works on a flow in no known order', () => {
    const content = flow({ a: [], b: [field('x', mapped())], c: [] }, false);
    expect(left(passed('a', 'User'), content)).toEqual(['a', 'b']);
  });

  it('looks inside lists and text with values, and never matches what was kept back', () => {
    const content = flow({
      a: [field('x', { kind: 'texts', texts: ['one', 'two'] })],
      b: [field('x', { kind: 'slots', parts: [mapped(), { kind: 'text', text: 'two' }] })],
      c: [field('x', { kind: 'withheld' })],
    });
    expect(left(typed('two'), content)).toEqual(['1', '2']);
  });
});

describe('typedValue', () => {
  it('is an id wherever it came from, and nothing for a menu value or blank text', () => {
    const id = NEW_STARTER_GROUPS.finance;
    expect(typedValue(id, 'Finance Team')).toEqual(typed(id));
    expect(typedValue(` ${id} `)).toEqual(typed(id));
    expect(typedValue('post', 'POST')).toBeNull();
    expect(typedValue('  ')).toBeNull();
  });
});

describe('isSameValue', () => {
  it('tells a whole value from part of it', () => {
    const whole = passed('a', 'User');
    const part = passed('a', 'User', 'email');
    expect(isUseOf(whole, part)).toBe(true);
    expect(isSameValue(whole, part)).toBe(false);
    expect(isSameValue(part, passed('a', 'User', 'email'))).toBe(true);
    expect(isSameValue(null, null)).toBe(false);
  });
});
