/** @module sidepanel/flows/chain.test */
import { describe, expect, it } from 'vitest';
import type { FlowContent, FlowStepNode, WorkflowsFlow } from '../../shared/workflows/types';
import { layOutChain, reachableUnread } from './chain';
import {
  FLOW_IDS,
  LARKSPUR_CATALOG,
  LARKSPUR_CONTENTS,
  makeCatalog,
  readContents,
} from './flowFixtures';
import type { ChainDirection, ChainRow } from './flowModel';
import type { FlowContentState } from './flowsStore';
import { flattenSteps, numberSteps } from './numberSteps';

const { onboard, addStarterGroups, orderLaptop, postWelcome, findGroups, orgChart, retry, ticket } =
  FLOW_IDS;

const flow = (id: number): WorkflowsFlow => ({
  id,
  externalId: `flowFAKE${id}`,
  name: `Flow ${String(id).padStart(5, '0')}`,
  description: null,
  on: true,
  helper: true,
  connectorType: null,
  folderId: 1,
  cards: [],
  createdAt: null,
  editedAt: null,
});
/** A flow whose steps call these flows, one each. */
const calling = (flowId: number, ...targets: number[]): FlowContent => ({
  flowId,
  steps: targets.map((target, at) => ({
    key: `s${at}`,
    name: 'Call Flow',
    app: null,
    connectionId: null,
    returns: [],
    fields: [{ key: 'flo', label: 'Flow', value: { kind: 'flow', flowId: target } }],
  })),
  order: targets.map((_, at) => ({ stepKey: `s${at}`, branches: [] })),
});
const without = (...ids: number[]) =>
  new Map([...LARKSPUR_CONTENTS].filter(([id]) => !ids.includes(id)));
const failing = (id: number) =>
  new Map<number, FlowContentState>(LARKSPUR_CONTENTS).set(id, {
    status: 'failed',
    failure: { code: 'server', status: 503 },
  });

const larkspur = (
  rootId: number,
  direction: ChainDirection,
  open: string[] = [],
  contents: ReadonlyMap<number, FlowContentState> = LARKSPUR_CONTENTS,
) => layOutChain({ rootId, direction, catalog: LARKSPUR_CATALOG, contents, open: new Set(open) });
const brief = (rows: ChainRow[]) =>
  rows.map(({ flowId, kind, stepNumbers, nextCount }) => [flowId, kind, stepNumbers, nextCount]);
const everyRow = (rows: ChainRow[]): ChainRow[] =>
  rows.flatMap((row) => [row, ...everyRow(row.rows)]);

describe('layOutChain, calls', () => {
  it('lists each called flow once in step order, with every step that calls it', () => {
    const chain = larkspur(onboard, 'calls');
    expect(brief(chain.rows)).toEqual([
      [addStarterGroups, 'closed', [3, 6], 2],
      [orderLaptop, 'closed', [4], 2],
      [postWelcome, 'leaf', [7], 0],
    ]);
    expect(chain.rows[0].folderPath).toEqual(['Shared', 'Helpers', 'Groups']);
    expect(chain.total).toBe(7);
  });

  it('opens in place, marking a loop and what is already open further up', () => {
    const starter = `${onboard}/${addStarterGroups}`;
    const find = `${starter}/${findGroups}`;
    const chart = `${find}/${orgChart}`;
    const laptop = `${onboard}/${orderLaptop}`;
    const { rows } = larkspur(onboard, 'calls', [
      starter,
      find,
      chart,
      `${chart}/${retry}`,
      laptop,
      `${laptop}/${findGroups}`,
    ]);
    expect(everyRow(rows).map((row) => [row.path, row.kind])).toEqual([
      [starter, 'open'],
      [find, 'open'],
      [chart, 'open'],
      [`${chart}/${retry}`, 'open'],
      [`${chart}/${retry}/${orgChart}`, 'loop'],
      [`${starter}/${retry}`, 'repeat'],
      [laptop, 'open'],
      [`${laptop}/${findGroups}`, 'repeat'],
      [`${laptop}/${ticket}`, 'leaf'],
      [`${onboard}/${postWelcome}`, 'leaf'],
    ]);
  });

  it('withholds the total and the next count while a reachable flow is unread or failed', () => {
    for (const [contents, kind] of [
      [without(ticket), 'unread'],
      [failing(ticket), 'failed'],
    ] as const) {
      const chain = larkspur(onboard, 'calls', [`${onboard}/${orderLaptop}`], contents);
      expect(chain.total).toBeNull();
      expect(brief(chain.rows[1].rows)[1]).toEqual([ticket, kind, [3], null]);
    }
  });

  it('keeps the total when the unread flow is outside the chain', () => {
    expect(larkspur(onboard, 'calls', [], without(FLOW_IDS.audit)).total).toBe(7);
  });

  it('has no rows and no total for a root that is not read', () => {
    expect(larkspur(onboard, 'calls', [], without(onboard))).toEqual({ rows: [], total: null });
  });

  it('shows five levels, then leads on', () => {
    const flows = [1, 2, 3, 4, 5, 6, 7];
    const contents = readContents(flows.map((id) => calling(id, ...(id < 7 ? [id + 1] : []))));
    const open = new Set(flows.map((_, at) => flows.slice(0, at + 1).join('/')));
    const chain = layOutChain({
      rootId: 1,
      direction: 'calls',
      catalog: makeCatalog(flows.map(flow)),
      contents,
      open,
    });
    expect(everyRow(chain.rows).map((row) => row.kind)).toEqual([
      'open',
      'open',
      'open',
      'open',
      'deep',
    ]);
    expect(chain.total).toBe(6);
  });

  it('shows a self-call as a loop and leaves it out of the total', () => {
    const chain = layOutChain({
      rootId: 1,
      direction: 'calls',
      catalog: makeCatalog([flow(1)]),
      contents: readContents([calling(1, 1)]),
      open: new Set(),
    });
    expect(brief(chain.rows)).toEqual([[1, 'loop', [1], 1]]);
    expect(chain.total).toBe(0);
  });

  it('keeps a called flow no folder listed, without a name', () => {
    const chain = layOutChain({
      rootId: 1,
      direction: 'calls',
      catalog: makeCatalog([flow(1)]),
      contents: readContents([calling(1, 88)]),
      open: new Set(),
    });
    expect(chain.rows).toMatchObject([
      { flowId: 88, flow: null, folderPath: null, kind: 'unread' },
    ]);
    expect(chain.total).toBeNull();
  });

  it('gives no step numbers when the order is unknown', () => {
    const chain = layOutChain({
      rootId: 1,
      direction: 'calls',
      catalog: makeCatalog([flow(1), flow(2)]),
      contents: readContents([{ ...calling(1, 2), order: null }, calling(2)]),
      open: new Set(),
    });
    expect(chain.rows[0].stepNumbers).toBeNull();
  });
});

describe('layOutChain, callers', () => {
  it('lists callers in folder order with the steps that call', () => {
    const chain = larkspur(postWelcome, 'callers');
    expect(brief(chain.rows)).toEqual([
      [FLOW_IDS.conversion, 'leaf', [14], 0],
      [onboard, 'leaf', [7], 0],
      [FLOW_IDS.salesStarter, 'leaf', [5], 0],
    ]);
    expect(chain.total).toBe(3);
  });

  it('counts the whole chain upwards', () => {
    const { rows, total } = larkspur(findGroups, 'callers', [`${findGroups}/${orderLaptop}`]);
    expect(everyRow(rows).map((row) => [row.flowId, row.kind])).toEqual([
      [orderLaptop, 'open'],
      [onboard, 'leaf'],
      [addStarterGroups, 'closed'],
    ]);
    expect(total).toBe(3);
  });

  it('shows known callers but no counts until every listed flow is read', () => {
    const chain = larkspur(findGroups, 'callers', [], without(FLOW_IDS.audit));
    expect(brief(chain.rows)).toEqual([
      [orderLaptop, 'closed', [2], null],
      [addStarterGroups, 'closed', [2], null],
    ]);
    expect(chain.total).toBeNull();
  });

  it('withholds the total when the list itself is incomplete', () => {
    const chain = layOutChain({
      rootId: 2,
      direction: 'callers',
      catalog: makeCatalog([flow(1), flow(2)], [], { complete: false, unlistedFlowIds: [3] }),
      contents: readContents([calling(1, 2), calling(2)]),
      open: new Set(),
    });
    expect(chain.rows).toHaveLength(1);
    expect(chain.total).toBeNull();
  });

  it('totals zero for a helper nothing calls', () => {
    expect(larkspur(FLOW_IDS.badgePhoto, 'callers')).toEqual({ rows: [], total: 0 });
  });
});

describe('at 15,000 flows', () => {
  const count = 15_000;
  const flows = Array.from({ length: count }, (_, at) => at + 1);
  const catalog = makeCatalog(flows.map(flow));

  it('lays out a helper every other flow calls', () => {
    const contents = readContents(flows.map((id) => calling(id, ...(id > 1 ? [1] : []))));
    const chain = layOutChain({
      rootId: 1,
      direction: 'callers',
      catalog,
      contents,
      open: new Set(),
    });
    expect(chain.rows).toHaveLength(count - 1);
    expect(chain.total).toBe(count - 1);
  });

  it('follows a chain through every flow', () => {
    const contents = readContents(flows.map((id) => calling(id, ...(id < count ? [id + 1] : []))));
    const chain = layOutChain({
      rootId: 1,
      direction: 'calls',
      catalog,
      contents,
      open: new Set(),
    });
    expect(chain.total).toBe(count - 1);
  });
});

describe('reachableUnread', () => {
  const ask = (rootId: number, contents: ReadonlyMap<number, FlowContentState>) =>
    reachableUnread({ rootId, catalog: LARKSPUR_CATALOG, contents });

  it('lists what is left to read, nearest first', () => {
    expect(ask(onboard, new Map())).toEqual([onboard]);
    expect(ask(onboard, without(orgChart, orderLaptop))).toEqual([orderLaptop, orgChart]);
    expect(ask(onboard, LARKSPUR_CONTENTS)).toEqual([]);
  });

  it('leaves out a failed flow and one no folder listed', () => {
    expect(ask(onboard, failing(ticket))).toEqual([]);
    const contents = readContents([calling(1, 88, 2)]);
    expect(
      reachableUnread({ rootId: 1, catalog: makeCatalog([flow(1), flow(2)]), contents }),
    ).toEqual([2]);
  });
});

describe('numberSteps', () => {
  const contentOf = (id: number) => {
    const state = LARKSPUR_CONTENTS.get(id);
    if (state?.status !== 'read') throw new Error('fixture flow is not read');
    return state.content;
  };
  const conversion = contentOf(FLOW_IDS.conversion);
  const known = conversion.order ?? [];

  it('numbers a branch in full before the next branch and the step after', () => {
    const steps = numberSteps(conversion);
    expect(steps.map((step) => step.number)).toEqual([1, 2, 3, 4, 5, 13, 14, 15]);
    expect(
      steps[4].branches.map(({ when, steps: inside }) => [when, inside.map((s) => s.number)]),
    ).toEqual([
      ['Then', [6, 7, 8, 9, 10]],
      ['Else', [11, 12]],
    ]);
  });

  it('numbers nothing in a branch whose order is not known, and carries on after it', () => {
    const steps = ['a', 'b', 'c', 'd'].map((key) => ({ ...conversion.steps[0], key }));
    const leaf = (stepKey: string) => ({ stepKey, branches: [] });
    const order: FlowStepNode[] = [
      {
        stepKey: 'a',
        branches: [{ when: 'Try', steps: [leaf('b'), leaf('c')], unordered: true }],
      },
      leaf('d'),
    ];
    const numbered = flattenSteps(numberSteps({ flowId: 1, steps, order }));
    expect(numbered.map(({ number }) => number)).toEqual([1, null, null, 2]);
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
    expect(only.branches[0].steps.map(({ step, number }) => [step.key, number])).toEqual([
      ['b', null],
    ]);
  });

  it('follows the order, not the array', () => {
    const content = calling(1, 2, 3);
    const steps = numberSteps({ ...content, order: [...(content.order ?? [])].reverse() });
    expect(steps.map(({ number, step }) => [number, step.key])).toEqual([
      [1, 's1'],
      [2, 's0'],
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
    expect(steps.every((step) => step.number === null)).toBe(true);
  });
});
