import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { FlowContent } from '../../../shared/workflows/types';
import type { FlowContentState } from '../../flows/flowsStore';
import {
  ASSIGN_APP,
  ASSIGN_APP_ID,
  NEW_STARTER,
  NEW_STARTER_GROUPS,
} from '../../flows/newStarterFixtures';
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

vi.mock('../../contexts/OrgEntityIndexContext', async () => {
  const { NEW_STARTER_GROUP_NAMES } = await import('../../flows/newStarterFixtures');
  const lookup = (kind: string, id: string) => {
    const name = NEW_STARTER_GROUP_NAMES.get(id);
    return name ? { status: 'hit', entity: { kind, id, name } } : { status: 'unknown' };
  };
  return { useOrgEntityIndexIfMounted: () => ({ lookup }) };
});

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

const shownFlow = (content: FlowContent) =>
  show({
    catalog: makeCatalog([
      makeFlow(1, 'New starter access'),
      makeFlow(ASSIGN_APP_ID, 'Assign one app', { helper: true }),
    ]),
    contents: new Map<number, FlowContentState>([
      [1, { status: 'read', content }],
      [ASSIGN_APP_ID, readState(ASSIGN_APP_ID, [])],
    ]),
  });

/** The card under this name, the first unless told which. */
const cardOf = (name: string, at = 0) => {
  const card = screen.getAllByRole('heading', { level: 3, name })[at].closest('li');
  if (!card) throw new Error(`No card ${name}`);
  return within(card);
};

describe('what a step shows', () => {
  const GROUP = '00gFAKE0000000000001';

  it('shows typed text and where other fields come from, and names what is kept back', () => {
    const steps = [
      step('a', 'Read User'),
      step('b', 'Raw Request', [
        field('Token', { kind: 'withheld' }),
        field('User', { kind: 'mapped', fromStep: 'a', name: 'ID', path: 'profile.email' }),
        field('Group ID', { kind: 'text', text: GROUP }),
        field('Mixed', { kind: 'text', text: `${GROUP} typed text` }),
        field('Rows', { kind: 'table' }),
        field('Odd', { kind: 'unrecognised' }),
        field('Empty', { kind: 'blank' }),
      ]),
      step('c', 'Continue If', [
        field('Condition', {
          kind: 'condition',
          left: { kind: 'item', path: 'team' },
          word: 'is not equal to',
          right: { kind: 'text', text: 'Night shift' },
        }),
        { ...field('Row 1', { kind: 'table' }), rowName: 'typed name' },
        { ...field('desk', { kind: 'blank' }), rowName: 'desk' },
      ]),
    ];
    show({
      catalog: makeCatalog(flowsOf(1)),
      contents: new Map([[1, readState(1, steps)]]),
    });
    expect(screen.getAllByText('Not shown')).toHaveLength(1);
    expect(screen.getByText('ID').parentElement).toHaveTextContent('Step 1IDprofile.email');
    expect(screen.getByText(GROUP)).toBeInTheDocument();
    expect(screen.getByText(`${GROUP} typed text`)).toBeInTheDocument();
    // A table is worth a line only where someone named it.
    expect(screen.getAllByText('Table')).toHaveLength(1);
    expect(screen.queryByText('Rows')).not.toBeInTheDocument();
    expect(screen.getByText('Not read')).toBeInTheDocument();
    expect(screen.queryByText('Empty')).not.toBeInTheDocument();
    expect(screen.getByText('is not equal to').parentElement).toHaveTextContent(
      'Current itemteamis not equal toNight shift',
    );
    expect(screen.getByText('typed name')).toBeInTheDocument();
    expect(screen.getByText('desk').closest('dt')?.nextElementSibling).toHaveTextContent('Blank');
  });

  it('counts the steps and those in branches', () => {
    shownFlow(NEW_STARTER);
    expect(
      screen.getByRole('heading', { name: '10 steps, plus 5 in branches' }),
    ).toBeInTheDocument();
  });

  it('lays a Lookup out as a table, the answer for no match last', () => {
    shownFlow(NEW_STARTER);
    const rows = cardOf('Lookup').getAllByRole('row');
    expect(rows.map((row) => row.textContent)).toEqual([
      'When value isReturns',
      `${NEW_STARTER_GROUPS.finance}Finance Teamfinance`,
      `${NEW_STARTER_GROUPS.unknown}Blank`,
      'N/Avisitor',
      'Otherwiseunknown',
    ]);
  });

  it('puts a condition on the branch it decides, and not on the card', () => {
    shownFlow(NEW_STARTER);
    const lists = screen.getAllByRole('list').map((list) => {
      const label = list.getAttribute('aria-labelledby');
      return label && document.getElementById(label)?.textContent;
    });
    expect(lists.filter(Boolean)).toEqual([
      'Then',
      'Else',
      'IfStep 2Officeis equal toLisbon',
      'Else ifStep 2Officeis equal toPorto',
      'Else',
    ]);
    expect(screen.getAllByText('Porto')).toHaveLength(1);
    expect(cardOf('If/Else').getByText('contractor')).toBeInTheDocument();
  });

  it('joins the tests of a filter, and keeps the line breaks of typed text', () => {
    shownFlow(NEW_STARTER);
    const tests = cardOf('Search Rows').getAllByRole('listitem');
    expect(tests.map((test) => test.textContent)).toEqual([
      'teamis equal toStep 3Result',
      'Andactiveis equal totrue',
    ]);
    expect(cardOf('Compose').getByText('First Name').closest('dd')?.textContent).toBe(
      'Hello Step 2First Name,\nyour apps are ready.',
    );
  });

  it('lists the returns later steps use, and the rest on a press', async () => {
    shownFlow(NEW_STARTER);
    const read = cardOf('Read User');
    expect(read.getByText('Home Group ID')).toBeInTheDocument();
    expect(read.queryByText('Manager')).not.toBeInTheDocument();
    await userEvent.click(read.getByRole('button', { name: '+3 more values from step 2' }));
    expect(read.getByText('Manager')).toBeInTheDocument();
    const assign = cardOf('Assign');
    expect(
      assign.getByRole('button', { name: '3 returned values from step 4' }),
    ).toBeInTheDocument();
    expect(assign.queryByText('Returns')).not.toBeInTheDocument();
    expect(cardOf('Compose').queryByText(/return/i)).not.toBeInTheDocument();
  });

  it('nests the dotted names of an object under their parent', () => {
    shownFlow(NEW_STARTER);
    const card = cardOf('Object Construct');
    const [parent, ...inside] = card.getAllByRole('listitem');
    expect(parent).toContainElement(inside[0]);
    expect(card.getAllByText('profile')).toHaveLength(1);
    expect(inside.map((row) => row.textContent)).toEqual([
      'team :Step 3Result',
      'role :member',
      'manager :Step 2Usermanager.email',
    ]);
  });

  it('says once that a request is not shown, in place of its fields', () => {
    shownFlow(NEW_STARTER);
    const request = cardOf('Custom API Action');
    expect(request.getByText('Request contents not shown or searched.')).toBeInTheDocument();
    expect(request.getByText('POST')).toBeInTheDocument();
    expect(request.queryByText('Not shown')).not.toBeInTheDocument();
    expect(request.queryByText('Body')).not.toBeInTheDocument();
  });

  it('puts a value from the error in words', () => {
    shownFlow(ASSIGN_APP);
    expect(screen.getByText('Message').parentElement).toHaveTextContent('Message from the error');
    expect(screen.getByText('Message').closest('button')).toBeNull();
  });

  it('says what a helper takes, without its fields', () => {
    shownFlow(ASSIGN_APP);
    const start = cardOf('Helper Flow');
    expect(start.getByText('Takes').parentElement).toHaveTextContent('Takesteamapp');
    expect(start.queryByText('Blank')).not.toBeInTheDocument();
  });

  it('numbers nothing when the order is not known', () => {
    const steps = [
      step('a', 'Read User'),
      step('b', 'Send Email', [field('To', { kind: 'mapped', fromStep: 'a', name: 'Email' })]),
    ];
    show({
      catalog: makeCatalog(flowsOf(1)),
      contents: new Map([[1, readState(1, steps, false)]]),
    });
    expect(screen.getByText(/do not settle the order/)).toBeInTheDocument();
    expect(screen.getByText('Email').parentElement).toHaveTextContent('Read UserEmail');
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

describe('filtering by a value', () => {
  /** The value's button on a card. Its name starts with its step's place, unless returned. */
  const valueOn = (card: string, name: RegExp) => cardOf(card).getByRole('button', { name });
  const cards = () =>
    screen
      .getAllByRole('heading', { level: 3 })
      .filter((heading) => heading.closest('li'))
      .map((heading) => heading.textContent);

  it('presses, switches and clears from the keyboard, and keeps focus on the value', async () => {
    const user = userEvent.setup();
    shownFlow(NEW_STARTER);
    const all = cards();
    const bar = screen.getAllByRole('status').find((status) => status.textContent === '');

    const id = valueOn('User Created', /^ID$/);
    expect(id).toHaveAccessibleDescription('Shows only the steps with this value');
    act(() => id.focus());
    await user.keyboard('{Enter}');
    expect(bar).toHaveTextContent('Only steps with ID from step 1');
    expect(id).toHaveAttribute('aria-pressed', 'true');
    expect(cards()).toEqual([
      'User Created',
      'Read User',
      'If/Else',
      'Add User to Group',
      'If/ElseIf',
      ...Array<string>(3).fill('Add User to Group'),
    ]);
    // A card left only for what is inside it shows no fields.
    expect(screen.queryByText('contractor')).not.toBeInTheDocument();

    act(() => valueOn('Read User', /^User Type$/).focus());
    await user.keyboard(' ');
    expect(bar).toHaveTextContent('Only steps with User Type from step 2');
    expect(id).not.toBeInTheDocument();
    expect(cards()).toEqual(['Read User', 'If/Else']);

    await user.keyboard(' ');
    expect(bar).toBeEmptyDOMElement();
    expect(cards()).toEqual(all);

    const lisbon = valueOn('Assign', /^Lisbon$/);
    act(() => lisbon.focus());
    await user.keyboard('{Enter}');
    expect(bar).toHaveTextContent('Only steps with Lisbon');
    expect(cards()).toEqual(['Assign', 'If/Else', 'If/ElseIf']);
    expect(screen.queryByText('No steps.')).not.toBeInTheDocument();

    act(() => screen.getByRole('button', { name: 'Show all steps' }).focus());
    await user.keyboard('{Enter}');
    expect(cards()).toEqual(all);
    expect(lisbon).toHaveFocus();
  });

  it('focuses the top of the steps when the pressed value is folded away', async () => {
    const user = userEvent.setup();
    shownFlow(NEW_STARTER);
    const more = cardOf('User Created').getByRole('button', { name: '+1 more value from step 1' });
    await user.click(more);
    await user.click(valueOn('User Created', /^Login$/));
    expect(cards()).toEqual(['User Created']);
    await user.click(more);
    await user.click(screen.getByRole('button', { name: 'Show all steps' }));
    expect(cards().length).toBeGreaterThan(1);
    expect(document.body).not.toHaveFocus();
  });

  it('filters by an id beside its group, and by no menu value or long text', () => {
    shownFlow(NEW_STARTER);
    expect(
      cardOf('Lookup').getByRole('button', { name: NEW_STARTER_GROUPS.finance }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect(cardOf('Lookup').getByText('Finance Team').closest('[aria-pressed]')).toBeNull();
    expect(screen.getByText('POST').closest('button')).toBeNull();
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
