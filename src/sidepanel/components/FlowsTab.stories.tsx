import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import FlowsTab from './FlowsTab';
import { FlowsStoreContext, type FlowsCatalog, type FlowsStore } from '../flows/flowsStore';
import {
  CATALOG,
  CONTENTS,
  SALES_GROUP_ID,
  longCatalog,
  makeFlowsStore,
} from './flows/flowsListFixtures';

interface FlowsStoryArgs {
  /** What the provider holds, over a ready list with no steps read. */
  store: Partial<FlowsStore>;
  /** Typed into the search on open. */
  query?: string;
}

/** The Flows section in every state its store can be in. */
const meta = {
  title: 'Components/App screens/Flows/FlowsTab',
  parameters: {
    layout: 'fullscreen',
    // heading-order disabled: the rows' h3 follow the page's h1, as in RulesTab's stories.
    a11y: { config: { rules: [{ id: 'heading-order', enabled: false }] } },
  },
  argTypes: {
    store: { description: 'What the provider holds, over a ready list with no steps read.' },
    query: { description: 'Typed into the search on open.' },
  },
  args: { store: {} },
  render: ({ store }) => (
    <FlowsStoreContext.Provider value={makeFlowsStore(store)}>
      <FlowsTab isActive oktaOrigin="https://example.okta.com" />
    </FlowsStoreContext.Provider>
  ),
  play: async ({ canvasElement, args }) => {
    if (args.query === undefined) return;
    await userEvent.type(within(canvasElement).getByRole('searchbox'), args.query);
  },
} satisfies Meta<FlowsStoryArgs>;

export default meta;
type Story = StoryObj<FlowsStoryArgs>;

const listed = (catalog: Partial<FlowsCatalog>): FlowsStore['list'] => ({
  status: 'ready',
  catalog: { ...CATALOG, ...catalog },
  refreshing: false,
});

/** Every flow, sorted by folder. */
export const Default: Story = {};

/** Nothing read yet. */
export const NotLoaded: Story = { args: { store: { list: { status: 'idle' } } } };

export const Loading: Story = {
  args: { store: { list: { status: 'loading', foldersRead: 23, foldersKnown: 61 } } },
};

export const NoWorkflowsTab: Story = {
  args: { store: { list: { status: 'idle' }, tab: { status: 'none' }, openWorkflows: fn() } },
};

export const SignedOut: Story = {
  args: { store: { list: { status: 'idle' }, tab: { status: 'signed-out', tabId: 2 } } },
};

/** An org whose Workflows address has not been tested. */
export const UnsupportedOrg: Story = {
  args: { store: { list: { status: 'idle' }, tab: { status: 'unsupported' } } },
};

export const Failed: Story = {
  args: { store: { list: { status: 'failed', failure: { code: 'server', status: 503 } } } },
};

/** Two folders did not load: said above the rows. */
export const PartialList: Story = {
  args: {
    store: {
      list: listed({
        complete: false,
        unlistedFlowIds: [201, 202, 203],
        failedFolders: new Map([
          [2, { code: 'server', status: 503 }],
          [5, { code: 'server', status: 503 }],
        ]),
      }),
    },
  },
};

/** Every folder answered, and Workflows still counts flows no folder or project listed. */
export const UnlistedFlows: Story = {
  args: { store: { list: listed({ complete: false, unlistedFlowIds: [201, 202] }) } },
};

/** The same gap when the connector projects are what did not load. */
export const ProjectsNotLoaded: Story = {
  args: {
    store: {
      list: listed({ complete: false, unlistedFlowIds: [201, 202], projectsFailed: true }),
    },
  },
};

/** The filter card, with one filter on. */
export const Filters: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /filters/i }));
    await userEvent.click(canvas.getByRole('button', { name: 'On (3)' }));
    await expect(await canvas.findByText('Showing 3 of 4')).toBeVisible();
  },
};

/** A search answered from names, with the steps still unread. */
export const InsideStepsUnread: Story = { args: { query: 'welcome' } };

export const NoMatchInTheList: Story = { args: { query: SALES_GROUP_ID } };

export const InsideStepsReading: Story = {
  args: {
    query: SALES_GROUP_ID,
    store: {
      contents: new Map([...CONTENTS].slice(0, 1)),
      readingAll: { done: 1, total: 4 },
    },
  },
};

/** Steps read: each row names the step and field, never the text around the match. */
export const InsideStepsRead: Story = {
  args: { query: SALES_GROUP_ID, store: { contents: CONTENTS } },
};

export const InsideStepsPartial: Story = {
  args: {
    query: SALES_GROUP_ID,
    store: {
      contents: new Map([
        ...CONTENTS,
        [103, { status: 'failed', failure: { code: 'server', status: 503 } }],
      ]),
    },
  },
};

/** The one place a miss is stated outright, with what the search does not cover. */
export const NoMatch: Story = {
  args: { query: '00gFAKE4payroll', store: { contents: CONTENTS } },
};

/** Rows mount 50 at a time. */
export const LongList: Story = { args: { store: { list: listed(longCatalog(3000)) } } };
