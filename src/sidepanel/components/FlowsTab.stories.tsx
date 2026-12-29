import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within, waitFor } from 'storybook/test';
import FlowsTab from './FlowsTab';
import { FlowsStoreContext, type FlowsCatalog, type FlowsStore } from '../flows/flowsStore';
import {
  CATALOG,
  CONTENTS,
  SALES_GROUP_ID,
  longCatalog,
  wideCatalog,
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
  // The view is kept between mounts, so one story's choice would open the next.
  beforeEach: () => chrome.storage.local.remove('okta_unbound_flows_layout'),
} satisfies Meta<FlowsStoryArgs>;

export default meta;
type Story = StoryObj<FlowsStoryArgs>;

/** A store whose clear empties the list, as the provider's does. */
function ClearingTab({ whole }: { whole: boolean }) {
  const [list, setList] = useState<FlowsStore['list']>(listed({}));
  const clearSaved = async () => {
    setList({ status: 'idle' });
    return whole;
  };
  return (
    <FlowsStoreContext.Provider value={makeFlowsStore({ list, clearSaved })}>
      <FlowsTab isActive oktaOrigin="https://example.okta.com" />
    </FlowsStoreContext.Provider>
  );
}

const listed = (catalog: Partial<FlowsCatalog>): FlowsStore['list'] => ({
  status: 'ready',
  catalog: { ...CATALOG, ...catalog },
  refreshing: false,
});

/** The top folders, closed. */
export const Default: Story = {};

/** After Chrome quit: names came back, and descriptions did not. */
export const SearchAfterRestart: Story = {
  args: {
    query: 'sales',
    store: { list: listed({ namesOnly: true }), tab: { status: 'none' }, openWorkflows: fn() },
  },
};

export const ClearFailed: Story = {
  render: () => <ClearingTab whole={false} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Clear saved flows' }));
    await expect(await canvas.findByRole('button', { name: 'Retry' })).toBeVisible();
  },
};

/** Focus moves to the outcome, because the button that was pressed is gone. */
export const Cleared: Story = {
  render: () => <ClearingTab whole />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Clear saved flows' }));
    const said = await canvas.findByText('Saved flows cleared.');
    await waitFor(() => expect(document.activeElement?.contains(said)).toBe(true));
    await expect(canvas.getByRole('button', { name: 'Load Flows' })).toBeVisible();
  },
};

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

/** Folders open five levels down, beside a connector project. */
export const FoldersOpen: Story = {
  args: { store: { list: listed(wideCatalog()) } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Before the folders open: past 50 rows, the projects wait for the next page.
    await waitFor(() =>
      expect(canvas.getByRole('heading', { name: 'Connector projects' })).toBeVisible(),
    );
    for (const name of ['People Ops', 'Onboarding', 'Sales', 'EMEA', '2026 agency intake']) {
      await userEvent.click(canvas.getByRole('button', { name }));
    }
  },
};

/** Every flow in one run, each with its folder path. */
export const AllFlows: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'All flows' }));
  },
};

/** Sixty apps: the picker scrolls inside the panel, and its button stays on screen. */
export const AppPicker: Story = {
  args: { store: { list: listed(wideCatalog()) } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Filters' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Apps Any app' }));
    const dialog = within(within(canvasElement.ownerDocument.body).getByRole('dialog'));
    await userEvent.click(dialog.getByRole('checkbox', { name: 'App 60' }));
    const apply = dialog.getByRole('button', { name: 'Show 1 flow' });
    const { bottom } = apply.getBoundingClientRect();
    await expect(bottom).toBeLessThanOrEqual(window.innerHeight);
  },
};

/** A folder that failed says so on its row, and the folder above it states no count. */
export const FolderDidNotLoad: Story = {
  args: {
    store: {
      list: listed({
        ...CATALOG,
        complete: false,
        failedFolders: new Map([[3, { code: 'server', status: 503 }]]),
      }),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'People Ops' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Onboarding' }));
    await expect(canvas.getByText('Partly loaded')).toBeInTheDocument();
  },
};

export const FolderPicker: Story = {
  args: { store: { list: listed(wideCatalog()) } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Filters' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Folder Any folder' }));
    const dialog = within(within(canvasElement.ownerDocument.body).getByRole('dialog'));
    await expect(dialog.getByText('Connector project')).toBeVisible();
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

/** Steps read: each row names the step and marks the match. */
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
export const LongList: Story = {
  args: { store: { list: listed(longCatalog(3000)) } },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'All flows' }));
  },
};
