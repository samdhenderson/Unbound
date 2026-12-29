import { describe, it, expect } from 'vitest';
import { ZodError } from 'zod';
import { parseFlowContent } from './flowContent';
import type { FlowFieldValue } from './types';

const GROUP_ID = '00gFAKE0000000000001';

interface CardInput {
  id: string;
  address?: string;
  name?: string;
  /** Field id to `[name, label, value]`. */
  fields?: Record<string, [string, string, unknown]>;
  pins?: unknown;
  branches?: unknown;
  config?: unknown;
}

function rawCard({ id, address, name, fields = {}, pins, branches, config = null }: CardInput) {
  return {
    uuid: id,
    address: address ?? 'root:channels:http:okta:1.0.0:readUser',
    node: {
      key: 'readUser',
      data: { name: name ?? id },
      model: {
        config,
        inputs: {
          data: Object.fromEntries(
            Object.entries(fields).map(([key, [metaKey, displayname, value]]) => [
              key,
              { id: key, key: metaKey, group: 'Group', metadata: { displayname }, value },
            ]),
          ),
        },
      },
    },
    ...(pins === undefined ? {} : { pins }),
    ...(branches === undefined ? {} : { branches }),
  };
}

const flow = (methods: unknown, orderings: unknown = {}) => ({ flo: { methods, orderings } });
const text = (data: unknown) => ({ type: 'string', data });

/** The value of one field of the only (or first) card. */
function valueOf(value: unknown, metaKey = 'id'): FlowFieldValue {
  const card = rawCard({ id: 'a', fields: { k1: [metaKey, 'Field', value] } });
  return parseFlowContent(1, flow([card])).steps[0].fields[0].value;
}

describe('parseFlowContent', () => {
  it('names the step, app, connection and field that hold a typed id', () => {
    const content = parseFlowContent(
      101,
      flow([
        rawCard({
          id: 'c1',
          address: 'root:channels:http:okta:1.0.0:addNewUserToGroup',
          name: 'Add User to Group',
          config: 55,
          fields: { rnd1: ['id', 'Group ID', text(GROUP_ID)] },
        }),
      ]),
    );

    expect(content).toEqual({
      flowId: 101,
      steps: [
        {
          key: 'c1',
          name: 'Add User to Group',
          app: 'Okta',
          connectionId: 55,
          fields: [{ key: 'id', label: 'Group ID', value: { kind: 'text', text: GROUP_ID } }],
          returns: [],
        },
      ],
      order: [{ stepKey: 'c1', branches: [] }],
    });
  });

  it('leaves out notes, spacers and joins, and keeps a card that joins text', () => {
    const content = parseFlowContent(
      1,
      flow([
        { uuid: 'n', address: 'root:kernel:control:0.0.1:comment' },
        { uuid: 's', address: 'root:kernel:control:0.0.1:noop' },
        { uuid: 'j', address: 'root:kernel:control:0.0.1:join' },
        rawCard({ id: 't', address: 'root:kernel:text:0.0.1:join', name: 'Join' }),
      ]),
    );
    expect(content.steps.map((step) => [step.key, step.app])).toEqual([['t', null]]);
  });

  describe('field values', () => {
    it.each<[string, unknown, string, FlowFieldValue]>([
      ['typed text', text('Sales'), 'name', { kind: 'text', text: 'Sales' }],
      ['a typed number', { type: 'number', data: 5 }, 'limit', { kind: 'text', text: '5' }],
      ['a helper flow', { type: 'flo', data: 202 }, 'flo', { kind: 'flow', flowId: 202 }],
      ['a helper flow held as text', text('202'), 'flo', { kind: 'flow', flowId: 202 }],
      ['a table', text('stashFAKE1'), 'stash', { kind: 'table' }],
      ['an empty field', text(''), 'id', { kind: 'blank' }],
      [
        'a helper that is not a flow id',
        { type: 'flo', data: 'x' },
        'flo',
        { kind: 'unrecognised', flowReference: true },
      ],
      [
        'a list of helpers',
        { type: 'flo', data: [202, 203] },
        'flo',
        { kind: 'unrecognised', flowReference: true },
      ],
      ['an unset list', { type: 'string', data: [] }, 'list', { kind: 'blank' }],
      ['an unset object', { type: 'object', data: {} }, 'object', { kind: 'blank' }],
      ['an unset number', { type: 'number', data: null }, 'index', { kind: 'blank' }],
      [
        'a helper not chosen yet',
        { type: 'flo', data: null },
        'flo',
        { kind: 'unrecognised', flowReference: true },
      ],
      [
        'a set of pairs, names and values alike',
        { type: 'object', data: { 4417: 'Night shift', 4418: '' } },
        'body',
        { kind: 'texts', texts: ['4417', 'Night shift', '4418'] },
      ],
      [
        'pairs held as rows, at any depth',
        {
          type: 'object',
          data: [
            { when: { is: 5 }, then: GROUP_ID },
            { when: null, then: true },
          ],
        },
        'list',
        { kind: 'texts', texts: ['when', 'is', '5', 'then', GROUP_ID, 'true'] },
      ],
      [
        'rows without their column names, which nobody typed',
        { type: 'object', data: [{ key: '4417', value: 'Night shift' }] },
        'list',
        { kind: 'texts', texts: ['4417', 'Night shift'] },
      ],
      ['a list of blanks', { type: 'string', data: ['', null] }, 'list', { kind: 'blank' }],
      [
        'a list that names a helper',
        { type: 'object', data: [{ type: 'flo', data: 202 }] },
        'list',
        { kind: 'unrecognised', flowReference: true },
      ],
      ['no value at all', undefined, 'id', { kind: 'unrecognised' }],
    ])('reads %s', (_case, value, metaKey, expected) => {
      expect(valueOf(value, metaKey)).toEqual(expected);
    });
  });

  describe('values from another card', () => {
    const target = (fields: CardInput['fields']) => rawCard({ id: 'b', fields });

    it('names the source step, whatever order the cards come in', () => {
      const content = parseFlowContent(
        1,
        flow([
          target({ in1: ['id', 'Group ID', text('')], in2: ['note', 'Note', text('')] }),
          rawCard({ id: 'a', pins: { out1: { b: [{ input: 'in1' }] } } }),
        ]),
      );
      expect(content.steps[0].fields.map((field) => field.value)).toEqual([
        { kind: 'mapped', fromStep: 'a', output: 'out1' },
        { kind: 'blank' },
      ]);
    });

    it('keeps text typed around the value', () => {
      const content = parseFlowContent(
        1,
        flow([
          rawCard({ id: 'a', pins: { out1: { b: [{ input: 'in1' }] } } }),
          target({ in1: ['input', 'Text', text(`Group ${GROUP_ID}`)] }),
        ]),
      );
      expect(content.steps[1].fields[0].value.kind).toBe('text');
    });

    it.each([
      ['names a field that is not there', { out1: { b: [{ input: 'gone' }] } }],
      ['names a card and field that are not there', { out1: { ghost: [{ input: 'gone' }] } }],
      ['is in another shape', { out1: ['b'] }],
    ])('does not call a field blank when a link %s', (_case, pins) => {
      const content = parseFlowContent(
        1,
        flow([rawCard({ id: 'a', pins }), target({ in1: ['id', 'Group ID', text('')] })]),
      );
      expect(content.steps[1].fields[0].value).toEqual({ kind: 'unrecognised' });
    });
  });

  it('reads a very long list', () => {
    const data = Array.from({ length: 200_000 }, (_, at) => at);
    const value = valueOf({ type: 'number', data }, 'list');
    expect(value.kind === 'texts' && value.texts.length).toBe(200_000);
  });

  it.each<[string, unknown, unknown]>([
    [
      'a record',
      { id: 70, name: 'Badges', path: '6.7' },
      { id: 70, name: 'Badges', parentPath: [6, 7] },
    ],
    ['a record with no name', { id: 70 }, { id: 70, name: null, parentPath: [] }],
    ['an id alone', 70, { id: 70, name: null, parentPath: [] }],
    ['one Workflows hides', { id: 70, name: 'Forge', code: 'ORG_FORGE_GROUP' }, undefined],
    ['another shape', 'Badges', undefined],
  ])('reads the folder from %s', (_case, group, expected) => {
    const data = { flo: { methods: [], orderings: {}, group } };
    expect(parseFlowContent(1, data).folder).toEqual(expected);
  });

  it('orders branches from the links and the If/Else marks', () => {
    const content = parseFlowContent(
      1,
      flow(
        [
          rawCard({ id: 'end' }),
          rawCard({
            id: 'if',
            address: 'root:kernel:control:0.0.1:if',
            branches: { t: true, f: false },
          }),
          rawCard({ id: 'x' }),
          rawCard({ id: 'y' }),
          { uuid: 't', address: 'root:kernel:control:0.0.1:noop' },
          { uuid: 'f', address: 'root:kernel:control:0.0.1:noop' },
          { uuid: 'j', address: 'root:kernel:control:0.0.1:join' },
        ],
        {
          1: ['t', 'x'],
          2: ['t', 'j'],
          3: ['f', 'y'],
          4: ['f', 'j'],
          5: ['x', 'j'],
          6: ['y', 'j'],
          7: ['j', 'end'],
        },
      ),
    );
    expect(content.order).toEqual([
      {
        stepKey: 'if',
        branches: [
          { when: 'Then', steps: [{ stepKey: 'x', branches: [] }] },
          { when: 'Else', steps: [{ stepKey: 'y', branches: [] }] },
        ],
      },
      { stepKey: 'end', branches: [] },
    ]);
  });

  it.each([
    ['no flow', {}],
    ['no card list', flow(undefined)],
    ['a card list that is not a list', flow({ a: rawCard({ id: 'a' }) })],
    ['a card with no address', flow([{ uuid: 'a' }])],
    ['a card with no id', flow([{ ...rawCard({ id: 'a' }), uuid: undefined }])],
    ['a step with no fields record', flow([{ uuid: 'a', address: 'root:x:y' }])],
    [
      'a step whose inputs moved',
      flow([{ uuid: 'a', address: 'root:x:y', node: { model: { inputs: { list: [] } } } }]),
    ],
  ])('fails on %s rather than reading an empty flow', (_case, data) => {
    expect(() => parseFlowContent(1, data)).toThrow(ZodError);
  });
});
