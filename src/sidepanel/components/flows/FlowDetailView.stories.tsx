/**
 * @module sidepanel/components/flows/FlowDetailView.stories
 * @description Stories for {@link FlowDetailView}: a flow's steps, its chain, and what a helper's
 * page may say about its callers in each state of the read.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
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
import { NavigationProvider } from '../../contexts/NavigationContext';
import type { FlowContentState } from '../../flows/flowsStore';
import {
  ASSIGN_APP,
  ASSIGN_APP_ID,
  NEW_STARTER,
  NEW_STARTER_ID,
} from '../../flows/newStarterFixtures';
import { PageHeader } from '../shared';
import FlowDetailView from './FlowDetailView';
import { flowIdentity } from './flowIdentity';
import { at360, NEW_STARTER_CATALOG } from './flowStepsFixtures';

const FLOWS = [
  makeFlow(1, 'Onboard a new hire', { description: 'Gives new hires their first groups.' }),
  makeFlow(2, 'Add starter groups', { helper: true }),
  makeFlow(3, 'Order a laptop', { helper: true }),
  makeFlow(4, 'Find the right groups', { helper: true }),
  makeFlow(5, 'Wait and try again', { helper: true }),
  makeFlow(6, 'Rehire an employee', { on: false }),
  makeFlow(7, 'Reset a badge photo', { helper: true }),
];
const catalog = makeCatalog(FLOWS);

const flowField = (flowId: number) => field('Flow', { kind: 'flow', flowId });

const ONBOARD: FlowContentState = {
  status: 'read',
  content: {
    flowId: 1,
    steps: [
      step('created', 'User Created', [], 'Okta'),
      step(
        'read',
        'Read User',
        [field('User', { kind: 'mapped', fromStep: 'created', name: 'ID' })],
        'Okta',
      ),
      step('if', 'If/Else', [
        field('Condition', {
          kind: 'condition',
          left: { kind: 'mapped', fromStep: 'read', name: 'Department' },
          word: 'is equal to',
          right: { kind: 'text', text: 'Sales' },
        }),
      ]),
      step(
        'add',
        'Add User to Group',
        [field('Group ID', { kind: 'text', text: '00gFAKE0000000000001' })],
        'Okta',
      ),
      step('starter', 'For Each', [flowField(2)]),
      step('message', 'Raw Request', [
        field('Body', { kind: 'withheld' }),
        field('Rows', { kind: 'table' }),
        field('Options', { kind: 'unrecognised' }),
      ]),
      step('laptop', 'Call Flow', [flowField(3)]),
      step('again', 'Call Flow', [flowField(2)]),
    ],
    order: [
      { stepKey: 'created', branches: [] },
      { stepKey: 'read', branches: [] },
      {
        stepKey: 'if',
        branches: [
          {
            when: 'Then',
            steps: [
              { stepKey: 'add', branches: [] },
              { stepKey: 'starter', branches: [] },
            ],
          },
          { when: 'Else', steps: [{ stepKey: 'message', branches: [] }] },
        ],
      },
      { stepKey: 'laptop', branches: [] },
      { stepKey: 'again', branches: [] },
    ],
  },
};

const ALL = new Map<number, FlowContentState>([
  [1, ONBOARD],
  [2, callsState(2, [4, 5])],
  [3, callsState(3, [4])],
  [4, callsState(4, [5])],
  [5, callsState(5, [4])],
  [6, callsState(6, [2])],
  [7, readState(7, [step('start', 'Helper Flow')])],
]);
const without = (...ids: number[]) => new Map([...ALL].filter(([id]) => !ids.includes(id)));

interface PageArgs extends Omit<FlowsStoryStoreProps, 'children'> {
  flowId: number;
  onOpenFlow: (flowId: number) => void;
}

const Page = ({ flowId, onOpenFlow, ...store }: PageArgs) => {
  const flow = store.catalog.flows.get(flowId);
  return (
    <NavigationProvider handlers={{ group: fn() }}>
      <FlowsStoryStore {...store}>
        {flow && (
          <PageHeader
            title={flow.name}
            descriptor={flowIdentity(flow, store.contents?.get(flowId))}
          />
        )}
        <div className="bg-canvas px-(--sp-gutter) py-(--sp-gutter)">
          <FlowDetailView flowId={flowId} onOpenFlow={onOpenFlow} />
        </div>
      </FlowsStoryStore>
    </NavigationProvider>
  );
};

const meta = {
  title: 'Components/App screens/Flows/FlowDetailView',
  component: Page,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          "One flow's page. Opening it reads the flow, then what it calls, up to 25 flows. Typed " +
          'text is never shown, and a helper is said to have no callers only when every flow is read.',
      },
    },
  },
  args: { flowId: 1, catalog, contents: ALL, onOpenFlow: fn() },
} satisfies Meta<typeof Page>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Steps with branches, a group, a table, and a value that is not shown. */
export const Default: Story = {};

const newStarter = {
  flowId: NEW_STARTER_ID,
  catalog: NEW_STARTER_CATALOG,
  contents: new Map<number, FlowContentState>([
    [NEW_STARTER_ID, { status: 'read', content: NEW_STARTER }],
    [ASSIGN_APP_ID, { status: 'read', content: ASSIGN_APP }],
  ]),
};

/** Every kind of card. No org index is mounted, so group ids stand alone. */
export const EveryCard: Story = { args: newStarter };

/** The same, in the narrowest panel. */
export const Narrow: Story = { args: newStarter, decorators: [at360] };

/** A helper: what it takes, and what happens on an error. */
export const HelperSteps: Story = { args: { ...newStarter, flowId: ASSIGN_APP_ID } };

/** A chain opened down to its loop, with a repeat further on. */
export const ChainOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click((await canvas.findAllByRole('button', { name: 'Calls 2 flows' }))[0]);
    await userEvent.click(canvas.getAllByRole('button', { name: 'Calls 1 flow' })[0]);
    await userEvent.click(canvas.getAllByRole('button', { name: 'Calls 1 flow' })[1]);
    await expect(canvas.getByText('Loop')).toBeInTheDocument();
  },
};

/** One flow in the chain failed, so the chain has no total. */
export const ChainPartial: Story = {
  args: { contents: new Map(ALL).set(4, serverFailure) },
};

const LONG = Array.from({ length: 41 }, (_, i) => makeFlow(i + 1, `Automation ${i + 1}`));

/** Past 25 flows, the rest waits for a press. */
export const ReadTheRest: Story = {
  args: {
    catalog: makeCatalog(LONG),
    contents: new Map(
      LONG.slice(0, 25).map(({ id }) => [
        id,
        id === 1
          ? callsState(
              1,
              LONG.slice(1).map((flow) => flow.id),
            )
          : readState(id, []),
      ]),
    ),
  },
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole('button', { name: 'Read the rest 16 requests' }),
    ).toBeInTheDocument();
  },
};

const leaf = (stepKey: string) => ({ stepKey, branches: [] });

/** Steps kept inside other cards, one branch of them in no known order. */
export const InnerFlows: Story = {
  args: {
    flowId: 7,
    contents: new Map(ALL).set(7, {
      status: 'read',
      content: {
        flowId: 7,
        steps: [
          step('start', 'Helper Flow'),
          step('branch', 'If/ElseIf', [
            field('Condition', {
              kind: 'condition',
              left: { kind: 'mapped', fromStep: 'start', name: 'team' },
              word: 'is equal to',
              right: { kind: 'text', text: 'Sales' },
            }),
          ]),
          step('sales', 'Add User to Group', [], 'Okta'),
          step('guard', 'If Error'),
          step(
            'photo',
            'Update User',
            [field('User', { kind: 'mapped', fromStep: 'start', name: 'user' })],
            'Okta',
          ),
          step('retry', 'Call Flow', [flowField(5)]),
          step('note', 'Create Row', [field('Table', { kind: 'table' })], 'Tables'),
          step('tell', 'Send Message to Channel', [], 'Slack'),
          step('end', 'Return'),
        ],
        order: [
          leaf('start'),
          {
            stepKey: 'branch',
            branches: [
              { when: 'If', test: 'Condition', steps: [leaf('sales')] },
              {
                when: 'Else if',
                steps: [
                  {
                    stepKey: 'guard',
                    branches: [
                      { when: 'Try', steps: [leaf('photo')] },
                      { when: 'If error', steps: [leaf('retry')] },
                    ],
                  },
                ],
              },
              { when: 'Else if', steps: [] },
              { when: 'Else', steps: [leaf('note'), leaf('tell')], unordered: true },
            ],
          },
          leaf('end'),
        ],
      },
    }),
  },
};

/** The running order could not be worked out. */
export const OrderNotShown: Story = {
  args: {
    flowId: 7,
    contents: new Map(ALL).set(
      7,
      readState(
        7,
        [
          step('start', 'Helper Flow'),
          step('update', 'Update User', [
            field('User', { kind: 'mapped', fromStep: 'start', name: 'user' }),
          ]),
        ],
        false,
      ),
    ),
  },
};

/** The flow's own steps are on their way. */
export const Loading: Story = {
  args: { contents: new Map(), overrides: { readFlows: () => new Promise(() => undefined) } },
};

/** The flow's own steps failed. */
export const ErrorState: Story = {
  args: { contents: new Map([[1, serverFailure]]) },
};

/** No Workflows tab to read through. */
export const NoWorkflowsTab: Story = {
  args: { flowId: 2, contents: new Map(), overrides: { tab: { status: 'none' } } },
};

/** A helper before every flow is read. */
export const HelperUnread: Story = { args: { flowId: 3, contents: without(1, 6, 7) } };

/** Every flow is being read: callers appear as they are found, uncounted. */
export const HelperReading: Story = {
  args: {
    flowId: 2,
    contents: without(1, 7),
    overrides: { readingAll: { done: 5, total: 7 } },
  },
};

/** Every flow is read. */
export const HelperRead: Story = { args: { flowId: 2 } };

/** The read was stopped part way. */
export const HelperStopped: Story = { args: { flowId: 2, contents: without(1) } };

/** One flow did not load. */
export const HelperPartial: Story = {
  args: { flowId: 2, contents: new Map(ALL).set(7, serverFailure) },
};

/** Folders are missing, so no count and no claim. */
export const HelperListNotWhole: Story = {
  args: {
    flowId: 7,
    catalog: makeCatalog(FLOWS, {
      complete: false,
      failedFolders: new Map([[9, { code: 'server', status: 503 }]]),
    }),
  },
};

/** No caller, stated beside the line on outside starts. */
export const HelperNone: Story = { args: { flowId: 7 } };
