import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import FlowsListPanel from './FlowsListPanel';
import { rowFor } from './flowsListFixtures';

/** The list region once flows have loaded. Paging is shown in FlowsTab's `LongList`. */
const meta = {
  title: 'Components/App screens/Flows/FlowsListPanel',
  component: FlowsListPanel,
  tags: ['autodocs'],
  parameters: {
    // heading-order disabled: the rows' h3 have no page heading above them here.
    a11y: { config: { rules: [{ id: 'heading-order', enabled: false }] } },
  },
  argTypes: {
    rows: { description: 'Every row the search and filters leave, in order.' },
    total: { description: 'Every flow there is; `null` while that is not settled.' },
    criteria: { description: 'The search and filters as one string.' },
    sort: { description: "The list's order." },
    onSortChange: { description: 'Change the order.' },
    onOpenFlow: { description: "Open a flow's page." },
    empty: { description: 'What no rows means.' },
    onClear: { description: 'Clear the search and filters.' },
  },
  args: {
    rows: [rowFor(101), rowFor(102), rowFor(104)],
    total: 3,
    criteria: '',
    sort: 'folder',
    onSortChange: fn(),
    onOpenFlow: fn(),
    empty: { title: 'No matching flows' },
    onClear: fn(),
  },
} satisfies Meta<typeof FlowsListPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const TotalWithheld: Story = { args: { total: null } };
export const Empty: Story = { args: { rows: [] } };
