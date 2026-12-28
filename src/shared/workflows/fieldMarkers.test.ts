/**
 * What the markers beside a field say about it, whatever the card. The shapes are those of Okta's
 * public templates, with made-up ids and text.
 */
import { describe, it, expect } from 'vitest';
import { parseFlowContent } from './flowContent';
import type { FlowContent, FlowStep } from './types';

const GROUP_ID = '00gFAKE0000000000001';

interface RawInput {
  key: string;
  data?: unknown;
  type?: string;
  group?: string;
  metadata?: Record<string, unknown>;
}
interface CardParts {
  inputs?: Record<string, RawInput>;
  outputs?: Record<string, { key: string; metadata?: Record<string, unknown> }>;
  pins?: Record<string, Record<string, { input: string }[]>>;
}

const card = (
  uuid: string,
  address: string,
  { inputs = {}, outputs = {}, pins = {} }: CardParts = {},
) => ({
  uuid,
  address: address.startsWith('root:') ? address : `root:kernel:${address}`,
  pins,
  node: {
    data: { name: uuid },
    model: {
      config: null,
      inputs: {
        data: Object.fromEntries(
          Object.entries(inputs).map(
            ([id, { key, data = '', type = 'string', group, metadata = {} }], index) => [
              id,
              {
                key,
                group: group ?? null,
                metadata: { index, ...metadata },
                value: { type, data },
              },
            ],
          ),
        ),
      },
      outputs: { data: outputs },
    },
  },
});

const parse = (...methods: ReturnType<typeof card>[]): FlowContent =>
  parseFlowContent(1, { flo: { methods, orderings: {} } });
const step = (content: FlowContent, key: string): FlowStep => {
  const found = content.steps.find((each) => each.key === key);
  if (!found) throw new Error(`No step ${key}`);
  return found;
};
const only = (address: string, inputs: Record<string, RawInput>) =>
  step(parse(card('a', address, { inputs })), 'a');

const text = (value: string) => ({ kind: 'text', text: value });
const CALL = 'control:0.0.1:spawn';
const START = 'control:0.0.1:callable';
const COMPOSE = 'string:0.0.1:compose';

describe('names', () => {
  const added = { custom: true };

  it('keeps a name typed on any card apart from the console words', () => {
    const { fields } = only(CALL, {
      a: { key: 'flo', data: 'x', metadata: added },
      b: { key: 'team', data: 'Sales', metadata: { ...added, displayname: 'Team name' } },
      c: { key: 'mode', data: 'Fast', metadata: { displayname: 'Mode' } },
    });
    expect(fields.map(({ label, rowName }) => [label, rowName])).toEqual([
      ['flo', 'flo'],
      ['Team name', 'Team name'],
      ['Mode', undefined],
    ]);
  });

  it('numbers a row nobody named', () => {
    const item = { ...added, displayname: 'item' };
    const { fields } = only('list:0.0.1:construct', {
      a: { key: '3qVFAKE_z', data: 'one', metadata: item },
      b: { key: '4iBFAKE_q', data: 'two', metadata: item },
    });
    expect(fields.map(({ label, rowName }) => [label, rowName])).toEqual([
      ['Item 1', undefined],
      ['Item 2', undefined],
    ]);
  });

  it('does not take the console numbering for a typed name', () => {
    const { fields } = only('string:0.0.1:concat', {
      a: { key: 'string1', data: 'a', metadata: { displayname: 'text 1' } },
      b: { key: 'text 3', data: 'b', metadata: added },
    });
    expect(fields[1].rowName).toBeUndefined();
  });

  it('shows fields in the console order, without its machinery', () => {
    const { fields } = only('list:0.0.1:at', {
      a: { key: 'second', data: 'b', metadata: { index: 2 } },
      b: { key: 'type', data: 'invoke', metadata: { forceHide: true } },
      c: { key: 'raw', data: 'x', metadata: { hidden: true } },
      d: { key: 'first', data: 'a', metadata: { index: 1 } },
    });
    expect(fields.map(({ label }) => label)).toEqual(['first', 'second']);
  });

  it('ignores a marker in another shape, and still reads the field', () => {
    const { fields } = only('list:0.0.1:at', {
      a: { key: 'x', data: 'kept', metadata: { custom: 'yes', choices: 5, forceHide: [] } },
    });
    expect(fields[0].value).toEqual(text('kept'));
  });
});

it('gives a menu value the words the menu shows', () => {
  const choices = [{ value: 'desc', label: 'Descending' }];
  const { fields } = only('list:0.0.1:sortBy', {
    a: { key: 'Direction', data: 'desc', metadata: { choices } },
    b: { key: 'Verb', data: 'GET', metadata: { choices: ['GET'] } },
  });
  expect(fields.map(({ value }) => value)).toEqual([
    { kind: 'text', text: 'desc', choice: 'Descending' },
    { kind: 'text', text: 'GET', choice: 'GET' },
  ]);
});

describe('what a step returns', () => {
  const source = card('source', 'root:channels:http:okta:1.0.0:readUser', {
    outputs: {
      o2: { key: 'Email', metadata: { index: 2 } },
      o1: { key: 'ID', metadata: { index: 1 } },
      o3: { key: 'raw', metadata: { index: 0, hidden: true } },
    },
    pins: { o1: { target: [{ input: 'in' }] } },
  });
  const target = card('target', 'list:0.0.1:at', { inputs: { in: { key: 'User' } } });

  it('lists every one in order, and marks those another step uses', () => {
    const content = parse(source, target);
    expect(step(content, 'source').returns).toEqual([
      { key: 'o1', name: 'ID', used: true },
      { key: 'o2', name: 'Email', used: false },
    ]);
    expect(step(content, 'target').fields[0].value).toEqual({
      kind: 'mapped',
      fromStep: 'source',
      output: 'o1',
      name: 'ID',
    });
  });

  it('names the part of it a step uses', () => {
    const whole = { ...source, pins: { o1: { hidden: [{ input: 'object' }] } } };
    const hidden = card('hidden', 'object:0.0.1:expand', {
      inputs: { object: { key: 'object', metadata: { srcMethodId: 'source' } } },
      outputs: { v: { key: 'value', metadata: { path: ['profile', 'email'] } } },
      pins: { v: { target: [{ input: 'in' }] } },
    });
    const content = parse(whole, hidden, target);
    expect(step(content, 'target').fields[0].value).toMatchObject({
      output: 'o1',
      name: 'ID',
      path: 'profile.email',
    });
    expect(step(content, 'source').returns[0].used).toBe(true);
  });

  it('drops what was typed to try out a flow, and keeps the names it takes', () => {
    const { fields, layout } = only(START, {
      a: { key: 'groupId', data: GROUP_ID, metadata: { custom: true } },
    });
    expect(layout).toBe('takes');
    expect(fields).toEqual([
      { key: 'groupId', label: 'groupId', rowName: 'groupId', value: { kind: 'blank' } },
    ]);
  });
});

describe('a condition', () => {
  const parts = (operator: string, right: unknown, group?: string): Record<string, RawInput> => ({
    left: { key: 'left-operand', data: 'Role', group },
    op: { key: 'operator', data: operator, group },
    right: { key: 'right-operand', data: right, group },
  });

  it('joins its three parts, and leaves the rest of the card', () => {
    const { fields } = only('control:0.0.1:continueIf', {
      ...parts('==', 'Admin'),
      m: { key: 'message', data: 'Stopped', group: 'otherwise' },
    });
    expect(fields).toEqual([
      {
        key: 'condition',
        label: 'Condition',
        value: {
          kind: 'condition',
          left: text('Role'),
          word: 'is equal to',
          right: text('Admin'),
        },
      },
      { key: 'message', label: 'message', value: text('Stopped') },
    ]);
  });

  it('leaves out a right side the comparison does not use', () => {
    const { fields } = only('control:0.0.1:if', parts('is empty', '0'));
    expect(fields[0].value).toMatchObject({ word: 'is empty', right: null });
  });

  it('tests a part of each item in a filter', () => {
    const { fields } = only('list:0.0.1:filterBy', {
      op: { key: 'operator', data: '!=' },
      path: { key: 'path', data: 'status' },
      to: { key: 'comparison', data: 'ACTIVE' },
    });
    expect(fields).toHaveLength(1);
    expect(fields[0].value).toMatchObject({ left: text('status'), right: text('ACTIVE') });
  });

  it('keeps the parts when the comparison is one the panel does not know', () => {
    expect(only('control:0.0.1:if', parts('~=', 'x')).fields).toHaveLength(3);
  });

  it('is tied to the branch it decides', () => {
    const flo = { methods: [], orderings: {} };
    const content = parse(
      card('a', 'control:0.0.1:branch', {
        inputs: {
          ...parts('==', 'Admin', 'if'),
          f: { key: 'flo', type: 'flo', data: flo, group: 'if' },
          e: { key: 'flo', type: 'flo', data: flo, group: 'else' },
        },
      }),
    );
    expect(content.order?.[0].branches.map(({ when, test }) => [when, test])).toEqual([
      ['If', 'condition'],
      ['Else', undefined],
    ]);
  });
});

describe('text with values set into it', () => {
  it('keeps the text in place around each value', () => {
    const source = card('s', START, { pins: { o: { c: [{ input: 'v' }] } } });
    const compose = card('c', COMPOSE, {
      inputs: {
        t: { key: '_text_', data: 'Hello {{{2VaFAKE_q}}}, welcome to {{{9ZbFAKE_w}}}.' },
        v: { key: '2VaFAKE_q' },
        w: { key: '9ZbFAKE_w', data: 'Sales' },
      },
    });
    expect(step(parse(source, compose), 'c').fields).toEqual([
      {
        key: '_text_',
        label: 'Text',
        value: {
          kind: 'slots',
          parts: [
            text('Hello '),
            { kind: 'mapped', fromStep: 's', output: 'o' },
            text(', welcome to '),
            text('Sales'),
            text('.'),
          ],
        },
      },
    ]);
  });

  it('leaves braces that name no field of the card as typed', () => {
    const { fields } = only(COMPOSE, { t: { key: '_text_', data: 'Use {{{name}}} here' } });
    expect(fields[0].value).toEqual(text('Use {{{name}}} here'));
  });
});

it('reads a long run of spaces after open braces without stalling', () => {
  const data = `{{${' '.repeat(20_000)}`;
  const started = performance.now();
  expect(only(COMPOSE, { t: { key: '_text_', data } }).fields[0].value).toEqual(text(data));
  expect(performance.now() - started).toBeLessThan(1_000);
}, 5_000);

it('follows a table filter to the card its value comes from', () => {
  const source = card('s', START, {
    outputs: { o: { key: 'team' } },
    pins: { o: { t: [{ input: 'hidden' }] } },
  });
  const table = card('t', 'root:channels:http:stash:0.7.0:searchRows2', {
    inputs: {
      where: {
        key: 'Where Expression',
        type: 'object',
        data: { expr: [{ lhs: 'Team', op: '=', rhd: { methodId: 's', outputId: 'o' } }] },
      },
      hidden: { key: 'o', group: '_expr', metadata: { forceHide: true, method: 's' } },
    },
  });
  const { fields } = step(parse(source, table), 't');
  expect(fields).toHaveLength(1);
  expect(fields[0].value).toMatchObject({
    tests: [{ left: text('Team'), right: { kind: 'mapped', fromStep: 's', name: 'team' } }],
  });
});

describe('text kept in the Workflows page', () => {
  const SECRET = 'FAKE-do-not-pass-1';
  const field = (key: string, data: unknown, group?: string): RawInput => ({
    key,
    data,
    group,
    type: typeof data === 'object' ? 'object' : 'string',
  });
  const REQUEST = 'root:channels:http:okta:1.0.0:hTTPRequest';

  it.each<[string, string, RawInput]>([
    ['an API request body', REQUEST, field('Body', `{"a":"${SECRET}"}`, 'Request')],
    ['an API request address', REQUEST, field('Relative URL', `/x?k=${SECRET}`, 'Request')],
    [
      'a request built into Workflows',
      'root:channels:http:httpfunctions:1.0.0:post',
      field('URL', SECRET),
    ],
    [
      'a custom API action under another name',
      'root:channels:http:x:0.1.0:customApiAction_KC4FAKE',
      field('body_SPFAKE', SECRET, 'Inputs'),
    ],
    ['a credential', 'root:channels:http:x:1.0.0:y', field('User', SECRET, 'Credentials')],
    ['a signing key', 'crypto:0.0.1:hmac', field('key', SECRET)],
    ['a field called password', 'object:0.0.1:construct', field('newPassword', SECRET)],
    ['a field called API key', CALL, field('X-Api-Key', SECRET)],
    ['a pair under a secret name', CALL, field('headers', { Authorization: SECRET })],
    ['a row under a secret name', CALL, field('rows', [{ key: 'client_secret', value: SECRET }])],
    ['a secret in typed JSON', COMPOSE, field('_text_', `{"access_token": "${SECRET}"}`)],
    ['an authorization header', COMPOSE, field('_text_', `SSWS ${SECRET}`)],
    ['a bearer token', COMPOSE, field('_text_', `Bearer ${SECRET}`)],
    ['a lower-case header', COMPOSE, field('_text_', `authorization: bearer ${SECRET}`)],
    ['a lower-case API token', COMPOSE, field('_text_', `ssws ${SECRET}`)],
    ['a field called passwd', CALL, field('passwd', SECRET)],
    ['a field called user_pwd', CALL, field('user_pwd', SECRET)],
    ['a field called userPwd', CALL, field('userPwd', SECRET)],
    ['a row named by its id', CALL, field('rows', [{ id: 'Authorization', value: SECRET }])],
    ['a row named by its label', CALL, field('rows', [{ label: 'client_secret', value: SECRET }])],
    ['a pair held as a list', CALL, field('rows', [['Authorization', SECRET]])],
  ])('keeps back %s', (_case, address, input) => {
    const content = parse(card('a', address, { inputs: { f: input } }));
    expect(content.steps[0].fields[0].value).toEqual({ kind: 'withheld' });
    expect(JSON.stringify(content)).not.toContain(SECRET);
  });

  it.each<[string, string, RawInput]>([
    ['a field called password', CALL, field('password', 48151623)],
    ['an API request', REQUEST, field('Code', 48151623, 'Request')],
    ['an API request switch', REQUEST, field('Admin', true, 'Request')],
  ])('keeps back a number or a switch in %s', (_case, address, input) => {
    expect(only(address, { f: input }).fields[0].value).toEqual({ kind: 'withheld' });
  });

  it('keeps back the text around a slot, and still names the step that fills it', () => {
    const source = card('s', START, { pins: { o: { a: [{ input: 'v' }] } } });
    const compose = card('a', COMPOSE, {
      inputs: {
        t: field('_text_', `SSWS ${SECRET} {{{2VaFAKE_q}}}{{{9ZbFAKE_w}}}`),
        v: field('2VaFAKE_q', ''),
        w: field('9ZbFAKE_w', 'Sales'),
      },
    });
    const content = parse(source, compose);
    expect(step(content, 'a').fields[0].value).toEqual({
      kind: 'slots',
      parts: [
        { kind: 'withheld' },
        { kind: 'mapped', fromStep: 's', output: 'o' },
        { kind: 'withheld' },
      ],
    });
    expect(JSON.stringify(content)).not.toMatch(new RegExp(`${SECRET}|Sales`));
  });

  it.each<[string, RawInput]>([
    ['under a secret name', field('Authorization', 'Bearer {{{t}}}')],
    ['that only make a secret together', field('_text_', 'ssws {{{t}}}')],
    ['under a secret name in typed JSON', field('_text_', '{"password": "{{{t}}}"}')],
    ['of a set of pairs', field('headers', { Authorization: 'Bearer {{{t}}}' })],
    ['beside one that names no field', field('Authorization', '{{{gone}}} {{{t}}}')],
  ])('keeps back what was typed for the slots %s', (_case, template) => {
    const content = parse(card('a', CALL, { inputs: { a: template, b: field('t', SECRET) } }));
    expect(content.steps[0].fields[0].value).toEqual({ kind: 'withheld' });
    expect(JSON.stringify(content)).not.toContain(SECRET);
  });

  it('leaves what a flow was tried out with dropped, slots or not', () => {
    const content = parse(
      card('a', START, {
        inputs: { a: field('note', `Try ${SECRET} {{{t}}}`), b: field('t', '') },
      }),
    );
    expect(JSON.stringify(content)).not.toContain(SECRET);
  });

  it('keeps back a token typed into a table filter, and leaves the rest of it', () => {
    const expr = [
      { lhs: 'Team', op: '=', rhs: 'Sales' },
      { lhs: 'Key', op: '=', rhs: `SSWS ${SECRET}` },
    ];
    const table = 'root:channels:http:stash:0.7.0:searchRows2';
    const content = parse(card('a', table, { inputs: { f: field('Where', { expr }) } }));
    expect(content.steps[0].fields[0].value).toMatchObject({
      tests: [
        { left: text('Team'), right: text('Sales') },
        { left: text('Key'), right: { kind: 'withheld' } },
      ],
    });
    expect(JSON.stringify(content)).not.toContain(SECRET);
  });

  it('marks a card that sends a request', () => {
    expect(only(REQUEST, {}).layout).toBe('request');
    expect(only('root:channels:http:x:1.0.0:y', { f: field('Body', 'x', 'Request') }).layout).toBe(
      'request',
    );
    expect(only(COMPOSE, {}).layout).toBeUndefined();
  });

  it('still names the step that fills a secret field', () => {
    const source = card('s', START, { pins: { o: { a: [{ input: 'f' }] } } });
    const request = card('a', REQUEST, { inputs: { f: field('Body', '', 'Request') } });
    expect(step(parse(source, request), 'a').fields[0].value).toMatchObject({ kind: 'mapped' });
  });

  it.each<[string, string, RawInput]>([
    [
      'the verb picked from a menu',
      REQUEST,
      { ...field('Verb', 'POST'), metadata: { choices: ['POST'] } },
    ],
    ['a count of tokens', CALL, field('Max Tokens', 1024)],
    ['a switch in a field called password', CALL, field('sendPassword', true)],
    [
      'ordinary text about signing in',
      COMPOSE,
      field('_text_', 'Basic information and bearer details'),
    ],
    ['JSON whose secret is a slot', COMPOSE, field('_text_', '{"token": "{{{name}}}"}')],
    [
      'a Lookup row that matches the word token',
      'control:0.0.1:lookup',
      field('token', 'Sales', 'options'),
    ],
  ])('shows %s', (_case, address, input) => {
    expect(only(address, { f: input }).fields[0].value.kind).toBe('text');
  });
});
