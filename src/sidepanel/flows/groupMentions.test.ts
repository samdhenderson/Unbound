import { describe, expect, it } from 'vitest';
import type { FlowContent } from '../../shared/workflows/types';
import { groupMatcher } from './groupMentions';
import { placesMentioning, typedStepsOf } from './searchContent';

const ID = '00gFAKE0000000000001';
const GROUPS = [
  { id: ID, name: 'IT' },
  { id: '00gFAKE0000000000002', name: 'IT - Admins' },
  { id: '00gFAKE0000000000003', name: ' Sales (EMEA) ' },
  { id: '00gFAKE0000000000004', name: '#ops' },
  { id: '00gFAKE0000000000005', name: 'Éire' },
  { id: '00gFAKE0000000000006', name: '' },
  { id: '00gFAKE0000000000007', name: 'IT' },
];

const flowHolding = (text: string): FlowContent => ({
  flowId: 1,
  steps: [
    {
      key: 'a',
      name: 'Compose',
      app: null,
      connectionId: null,
      returns: [],
      fields: [{ key: 'f', label: 'Text', value: { kind: 'text', text } }],
    },
  ],
  order: [{ stepKey: 'a', branches: [] }],
});

describe('groupMatcher', () => {
  it.each([
    ID,
    `${ID}x`,
    `add to ${ID}, please`,
    'IT',
    'it',
    ' it ',
    'it is on',
    'the IT team',
    'BITS',
    'IT - Admins',
    'join IT - Admins now',
    'IT - Adminship',
    'Sales (EMEA)',
    'to Sales (EMEA).',
    'ping #ops',
    'x#ops',
    'a#ops #ops',
    'Éire',
    'nÉire',
    '',
  ])('finds the same groups in %j as the group page does', (text) => {
    const content = flowHolding(text);
    const saved = groupMatcher(GROUPS)(typedStepsOf(content));
    for (const group of GROUPS) {
      const live = placesMentioning(content, group).length > 0;
      expect(
        saved.some(({ groupId }) => groupId === group.id),
        group.name,
      ).toBe(live);
    }
  });

  it('keeps an id no saved group has, and nothing else that was typed', () => {
    const other = '00gFAKE0000000000099';
    expect(groupMatcher([])(typedStepsOf(flowHolding(`secret words ${other}`)))).toEqual([
      { groupId: other, name: null, steps: [{ place: '1', card: 'Compose' }] },
    ]);
  });
});
