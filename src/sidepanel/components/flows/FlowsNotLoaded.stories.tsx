import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import FlowsNotLoaded from './FlowsNotLoaded';

const READY = { status: 'ready', tabId: 2, origin: 'https://example.workflows.okta.com' } as const;

/** What stands in the list's place until there is one. */
const meta = {
  title: 'Components/App screens/Flows/FlowsNotLoaded',
  component: FlowsNotLoaded,
  tags: ['autodocs'],
  parameters: {
    // heading-order disabled: the empty state's h3 has no page heading above it here.
    a11y: { config: { rules: [{ id: 'heading-order', enabled: false }] } },
  },
  argTypes: {
    list: { description: 'Where the list stands.' },
    tab: { description: 'The Workflows tab the reads go through.' },
    hasOrg: { description: 'Whether the panel knows which org it is on.' },
    onLoad: { description: 'List every folder and flow.' },
    onOpenWorkflows: { description: 'Bring the Workflows tab forward, or open one.' },
  },
  args: {
    list: { status: 'idle' },
    tab: READY,
    hasOrg: true,
    onLoad: fn(),
    onOpenWorkflows: fn(),
  },
} satisfies Meta<typeof FlowsNotLoaded>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Loading: Story = {
  args: { list: { status: 'loading', foldersRead: 23, foldersKnown: 61 } },
};
/** What was kept is being read back. */
export const Restoring: Story = { args: { list: { status: 'idle', restoring: true } } };
export const NoTab: Story = { args: { tab: { status: 'none' } } };
export const SignedOut: Story = { args: { tab: { status: 'signed-out', tabId: 2 } } };
export const Unsupported: Story = { args: { tab: { status: 'unsupported' } } };
export const Failed: Story = {
  args: { list: { status: 'failed', failure: { code: 'server', status: 503 } } },
};
/** No Okta tab: the panel top says so, and nothing is claimed here. */
export const NoOrg: Story = { args: { hasOrg: false, tab: { status: 'unsupported' } } };
