/**
 * Cards that keep their content somewhere other than a plain field. The shapes are those of a
 * flow saved in a live org, with made-up ids and text.
 */
import { describe, it, expect } from 'vitest';
import { parseFlowContent } from './flowContent';
import type { FlowContent, FlowField } from './types';

const GROUP_ID = '00gFAKE0000000000001';

interface RawInput {
  key: string;
  data?: unknown;
  type?: string;
  group?: string;
  metadata?: Record<string, unknown>;
  proxy?: unknown;
}

const input = ({ key, data = '', type = 'string', group, metadata = {}, proxy }: RawInput) => ({
  key,
  group: group ?? null,
  metadata,
  value: { type, data, ...(proxy === undefined ? {} : { proxy }) },
});

const card = (
  uuid: string,
  address: string,
  inputs: Record<string, RawInput> = {},
  pins: Record<string, Record<string, { input: string }[]>> = {},
) => ({
  uuid,
  address: `root:kernel:${address}`,
  branches: {},
  pins,
  node: {
    data: { name: uuid },
    model: {
      config: null,
      inputs: {
        data: Object.fromEntries(Object.entries(inputs).map(([id, raw]) => [id, input(raw)])),
      },
    },
  },
});

const parse = (methods: unknown[], orderings: unknown = {}): FlowContent =>
  parseFlowContent(1, { flo: { methods, orderings } });

const fieldsOf = (content: FlowContent, step: string): FlowField[] =>
  content.steps.find(({ key }) => key === step)?.fields ?? [];

const START = 'control:0.0.1:callable';

describe('Lookup', () => {
  const row = (key: string, data: string, index: number): RawInput => ({
    key,
    data,
    group: 'options',
    metadata: { index },
  });
  const lookup = card('Lookup', 'control:0.0.1:lookup', {
    otherwise: { key: 'else', data: 'unknown-tag', metadata: { index: 1 } },
    second: row('', 'blank-left-tag', 3),
    first: row(GROUP_ID, 'finance-tag', 2),
    third: row('flo', 'flow-tag', 4),
    fourth: row('stash', 'table-tag', 5),
    value: { key: 'key', metadata: { displayname: 'Value', index: 0 } },
  });

  it('keeps both sides of every row, a blank left side included, and labels no row by its text', () => {
    expect(
      fieldsOf(parse([lookup]), 'Lookup').map(({ label, rowName, value }) => [
        label,
        rowName,
        value.kind === 'text' ? value.text : value.kind,
      ]),
    ).toEqual([
      ['Value', undefined, 'blank'],
      ['Otherwise', undefined, 'unknown-tag'],
      ['Row 1', GROUP_ID, 'finance-tag'],
      ['Row 2', '', 'blank-left-tag'],
      ['Row 3', 'flo', 'flow-tag'],
      ['Row 4', 'stash', 'table-tag'],
    ]);
  });

  it.each([undefined, 'Options'])('treats a row in group %s as a row all the same', (group) => {
    const card1 = card('Lookup', 'control:0.0.1:lookup', {
      a: { key: 'user@example.com', data: 'x', group },
    });
    const [field] = fieldsOf(parse([card1]), 'Lookup');
    expect(field).toMatchObject({ key: 'row', label: 'Row', rowName: 'user@example.com' });
  });

  it('numbers no row when Workflows did not say their order', () => {
    const [field] = fieldsOf(
      parse([
        card('Lookup', 'control:0.0.1:lookup', { a: { key: 'x', data: 'y', group: 'options' } }),
      ]),
      'Lookup',
    );
    expect(field.label).toBe('Row');
  });
});

it.each(['control:0.0.1:let', 'control:0.0.1:return', 'object:0.0.1:construct'])(
  'keeps the name typed for a row of %s, whatever it is called',
  (address) => {
    const content = parse([card('a', address, { r: { key: 'stash', data: 'Badges' } })]);
    expect(fieldsOf(content, 'a')).toEqual([
      expect.objectContaining({ rowName: 'stash', value: { kind: 'text', text: 'Badges' } }),
    ]);
  },
);

describe('a field filled from elsewhere', () => {
  it.each([
    ['number', 0],
    ['boolean', false],
    ['string', '{}'],
  ])('names the source over a leftover %s', (type, data) => {
    const content = parse([
      card('a', START, {}, { out: { b: [{ input: 'in' }] } }),
      card('b', 'control:0.0.1:continueIf', { in: { key: 'right-operand', type, data } }),
    ]);
    expect(fieldsOf(content, 'b')[0].value).toEqual({
      kind: 'mapped',
      fromStep: 'a',
      output: 'out',
    });
  });

  it('says a flow to call was not read when it is chosen as the flow runs', () => {
    const pins = { out: { b: [{ input: 'linked' }] } };
    const content = parse([
      card('a', START, {}, pins),
      card('b', 'list:0.0.1:each', {
        linked: { key: 'flo', type: 'flo' },
        item: { key: 'flo', type: 'flo', proxy: { dynamic: true, path: '' } },
      }),
    ]);
    const unread = { kind: 'unrecognised', flowReference: true };
    expect(fieldsOf(content, 'b').map(({ value }) => value)).toEqual([unread, unread]);
  });

  it('keeps a typed number that nothing links to', () => {
    const content = parse([
      card('b', 'list:0.0.1:at', { in: { key: 'limit', type: 'number', data: 0 } }),
    ]);
    expect(fieldsOf(content, 'b')[0].value).toEqual({ kind: 'text', text: '0' });
  });

  it.each([
    ['the current item of a list', { dynamic: true, path: '' }, { kind: 'item' }],
    ['part of the current item', { dynamic: true, path: 'a.b' }, { kind: 'item', path: 'a.b' }],
    ['nothing', false, { kind: 'blank' }],
    ['nothing, held as a record', { dynamic: false, path: null }, { kind: 'blank' }],
    ['a source in another shape', { from: 'x' }, { kind: 'unrecognised' }],
  ])('reads %s', (_case, proxy, expected) => {
    const content = parse([card('a', 'list:0.0.1:each', { in: { key: 'x', proxy } })]);
    expect(fieldsOf(content, 'a')[0].value).toEqual(expected);
  });
});

describe('a value from inside an object', () => {
  const start = card(
    'start',
    START,
    {},
    {
      out: { hidden: [{ input: 'object' }] },
    },
  );
  const hidden = card(
    'hidden',
    'object:0.0.1:expand',
    { object: { key: 'object', type: 'object', data: {} } },
    { out: { end: [{ input: 'in' }] } },
  );
  const end = card('end', 'control:0.0.1:continueIf', { in: { key: 'message' } });
  const links = {
    1: ['start', 'end'],
    2: ['start', 'hidden'],
    3: ['hidden', 'end'],
    4: ['hidden', 'hidden'],
  };

  it('names the step it came from, and shows no step for the hidden card', () => {
    const content = parse([start, hidden, end], links);
    expect(content.steps.map(({ key }) => key)).toEqual(['start', 'end']);
    expect(fieldsOf(content, 'end')[0].value).toEqual({
      kind: 'mapped',
      fromStep: 'start',
      output: 'out',
    });
  });

  it('leaves the running order known', () => {
    expect(parse([start, hidden, end], links).order).toEqual([
      { stepKey: 'start', branches: [] },
      { stepKey: 'end', branches: [] },
    ]);
  });

  it('gives no order when only the hidden card links two steps', () => {
    const { 2: into, 3: out } = links;
    expect(parse([start, hidden, end], { into, out }).order).toBeNull();
  });

  it('does not name a source when hidden cards fill each other', () => {
    const loop = card(
      'hidden',
      'object:0.0.1:expand',
      { object: { key: 'object' } },
      { out: { hidden: [{ input: 'object' }], end: [{ input: 'in' }] } },
    );
    expect(fieldsOf(parse([loop, end]), 'end')[0].value).toEqual({ kind: 'unrecognised' });
  });
});

describe('a table filter', () => {
  const text = (value: string) => ({ kind: 'text', text: value });
  const unread = { kind: 'unrecognised' };
  const filter = (data: unknown) =>
    fieldsOf(
      parse([card('a', 'control:0.0.1:x', { f: { key: 'where', type: 'object', data } })]),
      'a',
    )[0].value;

  it('keeps each test, and does not name a link it cannot follow', () => {
    expect(
      filter({
        expr: [
          { lhs: 'Role', op: '=', join: 'AND', rhs: 'Night shift' },
          { lhs: 'Active', op: '=', join: 'AND', rhs: true },
          { lhs: 'Team', op: '!=', join: 'OR', rhd: { methodId: 'card1', outputId: 'out1' } },
        ],
      }),
    ).toEqual({
      kind: 'filter',
      tests: [
        { left: text('Role'), word: 'is equal to', right: text('Night shift'), join: null },
        { left: text('Active'), word: 'is equal to', right: text('true'), join: 'AND' },
        { left: text('Team'), word: 'is not equal to', right: unread, join: 'OR' },
      ],
    });
  });

  it('is blank with no tests, and keeps everything from a shape it does not know', () => {
    expect(filter({ expr: [] })).toEqual({ kind: 'blank' });
    const linked = { methodId: 'card1', outputId: 'out1' };
    expect(filter({ expr: [{ lhd: linked, op: '=', rhd: linked }] })).toEqual({
      kind: 'filter',
      tests: [{ left: unread, word: 'is equal to', right: unread, join: null }],
    });
    expect(filter({ expr: [{ lhs: 'Role', extra: 'Kept' }] })).toEqual({
      kind: 'texts',
      texts: ['expr', 'lhs', 'Role', 'extra', 'Kept'],
    });
  });
});
