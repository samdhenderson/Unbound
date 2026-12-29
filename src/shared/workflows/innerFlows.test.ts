/**
 * Cards that hold a whole flow: If/ElseIf, If Error and For Each - Ignore Errors. The shapes are
 * those of a flow saved in a live org and of Okta's public templates, with made-up ids and text.
 */
import { describe, it, expect } from 'vitest';
import { parseFlowContent } from './flowContent';
import type { FlowContent, FlowStepNode } from './types';

interface RawInput {
  key: string;
  data?: unknown;
  type?: string;
  group?: string;
  metadata?: Record<string, unknown>;
}
interface CardParts {
  inputs?: Record<string, RawInput>;
  outputs?: Record<string, { key: string; group: string; metadata?: Record<string, unknown> }>;
  pins?: Record<string, Record<string, { input: string }[]>>;
  policy?: unknown;
}

const card = (
  uuid: string,
  address: string,
  { inputs = {}, outputs, pins = {}, policy }: CardParts = {},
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
        data: Object.fromEntries(
          Object.entries(inputs).map(
            ([id, { key, data = '', type = 'string', group, metadata }]) => [
              id,
              { key, group: group ?? null, metadata: metadata ?? {}, value: { type, data } },
            ],
          ),
        ),
      },
      ...(outputs && { outputs: { data: outputs } }),
      ...(policy === undefined ? {} : { policy }),
    },
  },
});
type Card = ReturnType<typeof card>;

const START = 'control:0.0.1:callable';
const CALL = 'control:0.0.1:spawn';
const UPPER = 'string:0.0.1:toUpperCase';
const RETURN = 'control:0.0.1:return';

/** Cards linked in the order given. */
const chain = (...methods: Card[]) => ({
  methods,
  orderings: Object.fromEntries(
    methods.slice(1).map(({ uuid }, at) => [at, [methods[at].uuid, uuid]]),
  ),
});
/** An inner flow, between the start and the end Workflows gives each one. */
const inside = (id: string, cards: Card[], start: CardParts = {}, end: CardParts = {}) =>
  chain(card(`${id}-start`, START, start), ...cards, card(`${id}-end`, RETURN, end));

const parse = (flo: unknown): FlowContent => parseFlowContent(1, { flo });
const nameOf = (content: FlowContent, stepKey: string) =>
  content.steps.find(({ key }) => key === stepKey)?.name;
/** The order as names, each branch under its word. */
const outline = (content: FlowContent, nodes: FlowStepNode[] | null = content.order): unknown =>
  nodes?.map(({ stepKey, branches }) =>
    branches.length === 0
      ? nameOf(content, stepKey)
      : [
          nameOf(content, stepKey),
          ...branches.map(({ when, steps }) => [when, outline(content, steps)]),
        ],
  ) ?? null;
const valuesOf = (content: FlowContent, name: string) =>
  content.steps.find((step) => step.name === name)?.fields.map(({ value }) => value);

const typed = (text: string): CardParts => ({ inputs: { t: { key: 'string', data: text } } });
const flo = (data: unknown, group?: string, index?: number): RawInput => ({
  key: 'flo',
  type: 'flo',
  data,
  group,
  metadata: { index },
});

describe('If/ElseIf', () => {
  const branch = card('branch', 'control:0.0.1:branch', {
    inputs: {
      // Workflows does not store the tests in reading order.
      otherwise: flo(inside('c', []), 'else', 11),
      first: flo(inside('a', [card('A', UPPER, typed('inside-if'))]), 'if', 4),
      second: flo(inside('b', [card('B', UPPER)]), 'X1s1MRjis', 9),
    },
  });
  const content = parse(chain(card('start', START), branch, card('last', UPPER)));

  it('lays each branch out under its card, without the start and empty end', () => {
    expect(outline(content)).toEqual([
      'start',
      ['branch', ['If', ['A']], ['Else if', ['B']], ['Else', []]],
      'last',
    ]);
  });

  it('keeps what is typed inside, and leaves no unread field for the flow it opened', () => {
    expect(valuesOf(content, 'A')).toEqual([{ kind: 'text', text: 'inside-if' }]);
    expect(valuesOf(content, 'branch')).toEqual([]);
  });

  it('shows the end when it hands something back', () => {
    const end = { inputs: { r: { key: 'tag', data: 'finance' } } };
    const host = card('branch', 'control:0.0.1:branch', {
      inputs: { a: flo(inside('a', [], {}, end), 'if', 0) },
    });
    expect(outline(parse(chain(host)))).toEqual([['branch', ['If', ['a-end']]]]);
  });

  it('keeps two inner cards with the same id apart', () => {
    const host = card('branch', 'control:0.0.1:branch', {
      inputs: {
        a: flo(inside('a', [card('same', UPPER)]), 'if', 0),
        b: flo(inside('b', [card('same', UPPER)]), 'else', 1),
      },
    });
    const { steps, order } = parse(chain(host));
    expect(new Set(steps.map(({ key }) => key)).size).toBe(3);
    expect(order).not.toBeNull();
  });

  it('marks only the branch whose order is not known', () => {
    const loose = { methods: [card('A', UPPER), card('B', UPPER)], orderings: {} };
    const host = card('branch', 'control:0.0.1:branch', { inputs: { a: flo(loose, 'if', 0) } });
    const unordered = parse(chain(host));
    expect(outline(unordered)).toEqual([['branch', ['If', ['A', 'B']]]]);
    expect(unordered.order?.[0].branches[0].unordered).toBe(true);
  });
});

describe('If Error', () => {
  const handled = (handler: unknown, inner: Card[] = []) =>
    card('guard', 'control:0.0.1:tryCatch', {
      inputs: { f: flo(inside('t', inner)) },
      policy: { error: { type: 'handler', flo: handler, merge: 'join' } },
    });

  it('opens both the flow it tries and the one it runs on an error', () => {
    const call = card('call', CALL, { inputs: { f: flo(202) } });
    const content = parse(chain(handled(inside('e', [call]), [card('A', UPPER)])));
    expect(outline(content)).toEqual([['guard', ['Try', ['A']], ['If error', ['call']]]]);
    expect(valuesOf(content, 'call')).toEqual([{ kind: 'flow', flowId: 202 }]);
  });

  it('names If Error as the source of the error', () => {
    const start = {
      outputs: { o: { key: 'error', group: 'context' } },
      pins: { o: { A: [{ input: 'in' }] } },
    };
    const user = card('A', UPPER, { inputs: { in: { key: 'string' } } });
    const content = parse(chain(handled(inside('e', [user], start))));
    expect(valuesOf(content, 'A')).toEqual([
      { kind: 'mapped', fromStep: 'guard', output: 'error', name: 'Error' },
    ]);
  });
});

describe('what a card does on an error', () => {
  const withPolicy = (policy: unknown) => valuesOf(parse(chain(card('a', UPPER, { policy }))), 'a');

  it.each([
    ['another flow', { error: { type: 'flo', flo: 202 } }, [{ kind: 'flow', flowId: 202 }]],
    [
      'another flow, as text',
      { error: { type: 'flo', flo: '202' } },
      [{ kind: 'flow', flowId: 202 }],
    ],
    [
      'a flow it does not name plainly',
      { error: { type: 'flo', flo: 'x' } },
      [{ kind: 'unrecognised', flowReference: true }],
    ],
    ['something in another shape', { error: 'x' }, [{ kind: 'unrecognised', flowReference: true }]],
    ['nothing', { error: { type: 'finish' } }, []],
    ['a return', { error: { type: 'return', retry: 0 } }, []],
    ['nothing it says', undefined, []],
  ])('reads %s', (_case, policy, expected) => {
    expect(withPolicy(policy)).toEqual(expected);
  });
});

describe('a value used inside', () => {
  const passed = { forceHide: true, wormholeMethodId: 'host' };
  /** `source` fills the host's hidden field `K`, which the inner start hands to `A`. */
  const start = {
    outputs: { o: { key: 'K', group: 'context', metadata: passed } },
    pins: { o: { A: [{ input: 'in' }] } },
  };
  const user = card('A', UPPER, { inputs: { in: { key: 'string' } } });
  const source = card('source', START, { pins: { x: { host: [{ input: 'hidden' }] } } });
  const hidden: RawInput = { key: 'K', group: 'context', metadata: passed };

  it('names the step outside that it comes from, and hides how it got in', () => {
    const host = card('host', 'control:0.0.1:branch', {
      inputs: { hidden, a: flo(inside('a', [user], start), 'if', 0) },
    });
    const content = parse(chain(source, host));
    expect(valuesOf(content, 'A')).toEqual([{ kind: 'mapped', fromStep: 'source', output: 'x' }]);
    expect(valuesOf(content, 'host')).toEqual([]);
  });

  it('names it from two flows deep', () => {
    const middle = card('middle', 'control:0.0.1:branch', {
      inputs: { hidden, a: flo(inside('a', [user], start), 'if', 0) },
    });
    const outerStart = { ...start, pins: { o: { middle: [{ input: 'hidden' }] } } };
    const host = card('host', 'control:0.0.1:branch', {
      inputs: { hidden, b: flo(inside('b', [middle], outerStart), 'else', 0) },
    });
    const content = parse(chain(source, host));
    expect(valuesOf(content, 'A')).toEqual([{ kind: 'mapped', fromStep: 'source', output: 'x' }]);
  });

  it('does not name a source the host does not hold', () => {
    const host = card('host', 'control:0.0.1:branch', {
      inputs: { a: flo(inside('a', [user], start), 'if', 0) },
    });
    expect(valuesOf(parse(chain(host)), 'A')).toEqual([{ kind: 'unrecognised' }]);
  });

  it('is the list item in a card that works through a list', () => {
    const item = { outputs: { o: { key: 'email', group: 'Output' } }, pins: start.pins };
    const host = card('host', 'list:0.0.1:asyncEach', {
      inputs: { a: flo(chain(card('s', START, item), user)) },
    });
    const content = parse(chain(host));
    expect(outline(content)).toEqual([['host', ['Each item', ['A']]]]);
    expect(valuesOf(content, 'A')).toEqual([{ kind: 'item', path: 'email' }]);
  });
});

it('keeps inner steps under their card when the flow around them has no order', () => {
  const guard = card('guard', 'control:0.0.1:tryCatch', {
    inputs: { f: flo(inside('t', [card('A', UPPER)])) },
  });
  const content = parse({ methods: [guard, card('B', UPPER)], orderings: {} });
  expect(content.order).toBeNull();
  expect(outline(content, content.unordered)).toEqual([['guard', ['Try', ['A']]], 'B']);
});

it('reads a row someone named flo as a row, whatever it holds', () => {
  const data = { methods: [], groupId: '00gFAKE0000000000001' };
  const row: RawInput = { key: 'flo', type: 'object', data };
  const content = parse(chain(card('a', 'object:0.0.1:construct', { inputs: { r: row } })));
  expect(valuesOf(content, 'a')).toEqual([
    { kind: 'texts', texts: ['methods', 'groupId', '00gFAKE0000000000001'] },
  ]);
});

describe('an inner flow that cannot be read', () => {
  const unread = [{ kind: 'unrecognised', flowReference: true }];

  it('is left as an unread field, not passed over', () => {
    const odd = { methods: [{ uuid: 'x', address: 'root:kernel:string:0.0.1:x' }], orderings: {} };
    const host = card('host', 'control:0.0.1:branch', { inputs: { a: flo(odd, 'if', 0) } });
    const content = parse(chain(host));
    expect(valuesOf(content, 'host')).toEqual(unread);
    expect(content.steps).toHaveLength(1);
  });

  it('stops opening flows past a set depth', () => {
    let flow = inside('deepest', [card('deepest', UPPER)]);
    for (let at = 0; at < 50; at += 1) {
      flow = inside(`f${at}`, [
        card(`h${at}`, 'control:0.0.1:branch', { inputs: { a: flo(flow, 'if', 0) } }),
      ]);
    }
    const content = parse(flow);
    expect(content.steps.some(({ name }) => name === 'deepest')).toBe(false);
    const values = content.steps.flatMap(({ fields }) => fields.map(({ value }) => value));
    expect(values).toEqual(unread);
  });
});
