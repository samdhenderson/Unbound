import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { FlowContentState } from '../../flows/flowsStore';
import FlowDetailView from './FlowDetailView';
import {
  callsState,
  field,
  makeCatalog,
  makeFlow,
  readState,
  serverFailure,
  step,
} from '../../../test/factories/flows';
import {
  FlowsStoryStore,
  type FlowsStoryStoreProps,
} from '../../../test/factories/FlowsStoryStore';

const NO_CALLERS = 'No flow you can see calls this one.';
const OUTSIDE = /a start from outside Workflows is not listed/;

/** Renders flow 1 and records every flow id each read asked for. */
function show(props: Omit<FlowsStoryStoreProps, 'children' | 'onRead'>, isActive = true) {
  const reads: number[][] = [];
  const onRead = (ids: readonly number[]) => void reads.push([...ids]);
  const onOpenFlow = vi.fn();
  const view = render(
    <FlowsStoryStore {...props} onRead={onRead}>
      <FlowDetailView flowId={1} onOpenFlow={onOpenFlow} isActive={isActive} />
    </FlowsStoryStore>,
  );
  return { reads, onOpenFlow, ...view };
}

const flowsOf = (count: number) =>
  Array.from({ length: count }, (_, i) => makeFlow(i + 1, `Flow ${i + 1}`));

/** Reading and drawing 40 flows takes over a second on a busy machine. */
const slow = { timeout: 10_000 };

/** Lets every pending read land and the page answer it. */
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 20))));

describe('reading the chain', () => {
  it(
    'stops at 25 flows, states no total, and offers the rest with its count',
    { timeout: 20_000 },
    async () => {
      const user = userEvent.setup();
      const flows = flowsOf(41);
      const answers = new Map<number, FlowContentState>([
        [
          1,
          callsState(
            1,
            flows.slice(1).map(({ id }) => id),
          ),
        ],
        ...flows.slice(1).map(({ id }) => [id, readState(id, [])] as const),
      ]);
      const { reads } = show({ catalog: makeCatalog(flows), answers });

      const rest = await screen.findByRole('button', { name: 'Read the rest 16 requests' }, slow);
      expect(reads.flat()).toEqual(flows.slice(0, 25).map(({ id }) => id));
      expect(screen.getByText('40 flows')).toBeInTheDocument();
      expect(screen.queryByText(/in the whole chain/)).not.toBeInTheDocument();

      await user.click(rest);
      await waitFor(() => expect(new Set(reads.flat()).size).toBe(41), slow);
      expect(reads.flat()).toHaveLength(41);
      expect(screen.queryByRole('button', { name: /Read the rest/ })).not.toBeInTheDocument();
    },
  );

  it('counts flows already read towards the 25, so coming back reads no more', async () => {
    const flows = flowsOf(30);
    const contents = new Map<number, FlowContentState>([
      [
        1,
        callsState(
          1,
          flows.slice(1).map(({ id }) => id),
        ),
      ],
      ...flows.slice(1, 25).map(({ id }) => [id, readState(id, [])] as const),
    ]);
    const { reads } = show({ catalog: makeCatalog(flows), contents });
    await settle();
    expect(reads).toEqual([]);
    expect(screen.getByRole('button', { name: 'Read the rest 5 requests' })).toBeInTheDocument();
  });

  it('reads each flow of a loop once and totals the chain', async () => {
    const answers = new Map([
      [1, callsState(1, [2])],
      [2, callsState(2, [3])],
      [3, callsState(3, [2, 1])],
    ]);
    const { reads } = show({ catalog: makeCatalog(flowsOf(3)), answers });
    expect(await screen.findByText('1 flow · 2 in the whole chain')).toBeInTheDocument();
    await settle();
    expect(reads).toEqual([[1], [2], [3]]);
  });

  it('does not ask again for a flow that failed', async () => {
    const answers = new Map([
      [1, callsState(1, [2])],
      [2, serverFailure],
    ]);
    const { reads } = show({ catalog: makeCatalog(flowsOf(2)), answers });
    expect(await screen.findByText('1 flow did not load.')).toBeInTheDocument();
    await settle();
    expect(reads).toEqual([[1], [2]]);
  });

  it('starts nothing more after a stopped read until pressed', async () => {
    const user = userEvent.setup();
    const { reads } = show({ catalog: makeCatalog(flowsOf(1)) });
    const again = await screen.findByRole('button', { name: 'Read steps 1 request' });
    await settle();
    expect(reads).toEqual([[1]]);
    await user.click(again);
    await settle();
    expect(reads).toEqual([[1], [1]]);
  });

  it('shares a read already on its way with a second page', async () => {
    const readFlows = vi.fn(() => new Promise<void>(() => undefined));
    const props = { catalog: makeCatalog([makeFlow(77, 'Slow')]), overrides: { readFlows } };
    for (let i = 0; i < 2; i += 1) {
      render(
        <FlowsStoryStore {...props}>
          <FlowDetailView flowId={77} onOpenFlow={vi.fn()} />
        </FlowsStoryStore>,
      );
    }
    await settle();
    expect(readFlows).toHaveBeenCalledTimes(1);
  });

  it('starts no read on a hidden tab or while every flow is being read', async () => {
    const catalog = makeCatalog(flowsOf(1));
    const hidden = show({ catalog }, false);
    const during = show({ catalog, overrides: { readingAll: { done: 0, total: 1 } } });
    await settle();
    expect(hidden.reads).toEqual([]);
    expect(during.reads).toEqual([]);
  });
});

describe('what a step shows', () => {
  const GROUP = '00gFAKE0000000000001';

  it('withholds typed text and names where other fields come from', () => {
    const steps = [
      step('a', 'Read User'),
      step('b', 'Raw Request', [
        field('Token', { kind: 'text', text: 'fake-secret-value' }),
        field('User', { kind: 'mapped', fromStep: 'a' }),
        field('Group ID', { kind: 'text', text: GROUP }),
        field('Mixed', { kind: 'text', text: `${GROUP} fake-secret-value` }),
        field('Rows', { kind: 'table' }),
        field('Odd', { kind: 'unrecognised' }),
      ]),
      step('c', 'Continue If', [
        { ...field('comparison', { kind: 'text', text: '==' }), key: 'operator' },
        field('Value', { kind: 'text', text: 'fake-secret-value' }),
        // The second test of an If/ElseIf.
        { ...field('comparison', { kind: 'text', text: '!=' }), key: 'operator#2' },
        field('Item', { kind: 'item' }),
        { ...field('Row 1', { kind: 'table' }), rowName: 'fake-secret-value' },
      ]),
    ];
    const { container } = show({
      catalog: makeCatalog(flowsOf(1)),
      contents: new Map([[1, readState(1, steps)]]),
    });
    expect(container.innerHTML).not.toContain('fake-secret-value');
    expect(screen.getAllByText('Not shown')).toHaveLength(3);
    expect(screen.getByText('From step 1')).toBeInTheDocument();
    expect(screen.getByText(GROUP)).toBeInTheDocument();
    expect(screen.getAllByText('Table')).toHaveLength(2);
    expect(screen.getByText('not equal')).toBeInTheDocument();
    expect(screen.getByText('From the current list item')).toBeInTheDocument();
    expect(screen.getByText('Not read')).toBeInTheDocument();
    expect(screen.getByText('equal to')).toBeInTheDocument();
  });

  it('numbers nothing when the order is not known', () => {
    const steps = [
      step('a', 'Read User'),
      step('b', 'Send Email', [field('To', { kind: 'mapped', fromStep: 'a' })]),
    ];
    show({
      catalog: makeCatalog(flowsOf(1)),
      contents: new Map([[1, readState(1, steps, false)]]),
    });
    expect(screen.getByText('The order these run in is not shown.')).toBeInTheDocument();
    expect(screen.getByText('From Read User')).toBeInTheDocument();
    expect(screen.queryByText('1')).not.toBeInTheDocument();
  });

  it('opens the flow a field names', async () => {
    const { onOpenFlow } = show({
      catalog: makeCatalog(flowsOf(2)),
      contents: new Map([
        [1, callsState(1, [2])],
        [2, readState(2, [])],
      ]),
    });
    await userEvent.click(screen.getAllByRole('button', { name: 'Flow 2' })[1]);
    expect(onOpenFlow).toHaveBeenCalledWith(2);
  });
});

describe('Called by', () => {
  const helper = makeFlow(1, 'Helper', { helper: true });
  const other = makeFlow(2, 'Other');
  const own = readState(1, []);

  it('says none only with every flow read, beside the line on outside starts', () => {
    show({
      catalog: makeCatalog([helper, other]),
      contents: new Map([
        [1, own],
        [2, readState(2, [])],
      ]),
    });
    expect(screen.getByText(NO_CALLERS)).toBeInTheDocument();
    expect(screen.getByText(OUTSIDE)).toBeInTheDocument();
  });

  it.each([
    ['a flow is not read', {}, new Map([[1, own]]), /^Read flows 1 request$/],
    [
      'a flow failed',
      {},
      new Map([
        [1, own],
        [2, serverFailure],
      ]),
      /Retry/,
    ],
  ])('says nothing about none when %s', (_, rest, contents, button) => {
    show({ catalog: makeCatalog([helper, other], rest), contents });
    expect(screen.queryByText(NO_CALLERS)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: button })).toBeInTheDocument();
  });

  it('says nothing about none when the list of flows is not whole', () => {
    show({
      catalog: makeCatalog([helper], { complete: false, unlistedFlowIds: [8, 9] }),
      contents: new Map([[1, own]]),
    });
    expect(screen.queryByText(NO_CALLERS)).not.toBeInTheDocument();
    expect(
      screen.getByText(/2 flows are in no folder or project listed for you/),
    ).toBeInTheDocument();
  });

  it('counts callers that are on, and says so, until the off ones are read', () => {
    const call = (id: number) => callsState(id, [1]);
    const flows = [
      helper,
      other,
      makeFlow(3, 'Old', { on: false }),
      makeFlow(4, 'Older', { on: false }),
    ];
    show({
      catalog: makeCatalog(flows),
      contents: new Map([
        [1, own],
        [2, call(2)],
        [3, call(3)],
      ]),
    });
    expect(screen.getByRole('heading', { name: '1 flow that is on' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Old' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Read off flows/ })).toHaveTextContent('1 request');
  });

  it('says nothing about none for a helper inside a connector project', () => {
    const whole = makeCatalog([helper, other]);
    const folders = new Map(
      [...whole.folders].map(([id, folder]) => [id, { ...folder, inProject: true }]),
    );
    show({
      catalog: { ...whole, folders },
      contents: new Map([
        [1, own],
        [2, readState(2, [])],
      ]),
    });
    expect(screen.queryByText(NO_CALLERS)).not.toBeInTheDocument();
    expect(screen.getByText(/to fill its dropdowns and fields/)).toBeInTheDocument();
  });

  const unreadCall = readState(2, [
    step('a', 'Call Flow', [field('Flow', { kind: 'unrecognised', flowReference: true })]),
  ]);
  const catalog = makeCatalog([helper, other]);

  it('withholds none when a flow’s call was not read, and says so', () => {
    show({
      catalog,
      contents: new Map([
        [1, own],
        [2, unreadCall],
      ]),
    });
    expect(screen.queryByText(NO_CALLERS)).not.toBeInTheDocument();
    expect(screen.getByText(/1 flow holds a flow field the panel does not read/)).toBeVisible();
  });

  it('still says none beside an unread field that calls nothing', () => {
    const odd = readState(2, [step('a', 'Compose', [field('Odd', { kind: 'unrecognised' })])]);
    show({
      catalog,
      contents: new Map([
        [1, own],
        [2, odd],
      ]),
    });
    expect(screen.getByText(NO_CALLERS)).toBeInTheDocument();
  });

  it.each([
    ['is reloading', { refreshing: true }, 'Listing flows…'],
    [
      'did not reload',
      { refreshing: false, refreshFailure: { code: 'server', status: 503 } as const },
      /did not reload, so this list is not settled/,
    ],
  ])('withholds none while the list %s', (_, state, text) => {
    show({
      catalog,
      contents: new Map([
        [1, own],
        [2, readState(2, [])],
      ]),
      overrides: { list: { status: 'ready', catalog, ...state } },
    });
    expect(screen.queryByText(NO_CALLERS)).not.toBeInTheDocument();
    expect(screen.getAllByText(text)[0]).toBeInTheDocument();
  });

  it('says the flows are being read while no caller is known yet', () => {
    show({
      catalog,
      contents: new Map([[1, own]]),
      overrides: { readingAll: { done: 1, total: 2 } },
    });
    expect(screen.getAllByText('Reading flows…')[0]).toBeInTheDocument();
  });

  it('shows Calls, without a count, when the flow’s own call was not read', () => {
    const flow = makeFlow(1, 'Caller');
    show({
      catalog: makeCatalog([flow, other, makeFlow(3, 'Third')]),
      contents: new Map([
        [
          1,
          readState(1, [
            step('a', 'Call Flow', [field('Flow', { kind: 'flow', flowId: 2 })]),
            step('b', 'For Each', [field('Flow', { kind: 'unrecognised', flowReference: true })]),
          ]),
        ],
        [2, callsState(2, [3])],
        [3, readState(3, [])],
      ]),
    });
    expect(screen.getByRole('heading', { name: 'Calls' })).toBeInTheDocument();
    expect(screen.getByText(/so this list is not settled/)).toBeInTheDocument();
    expect(screen.queryByText(/^1 flow/)).not.toBeInTheDocument();
    expect(screen.queryByText(/in the whole chain/)).not.toBeInTheDocument();
  });

  it('keeps callers found by a stopped read, stated as partial', () => {
    show({
      catalog: makeCatalog([helper, other, makeFlow(3, 'Third')]),
      contents: new Map([
        [1, own],
        [2, callsState(2, [1])],
      ]),
    });
    expect(screen.getByRole('button', { name: 'Other' })).toBeInTheDocument();
    expect(screen.getByText(/Read 2 of 3 flows/)).toBeInTheDocument();
    expect(screen.queryByText('1 flow')).not.toBeInTheDocument();
  });
});
