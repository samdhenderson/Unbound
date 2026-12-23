import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { NO_FILTERS } from '../../flows/flowModel';
import FlowsListPanel from './FlowsListPanel';
import { CATALOG, rowFor } from './flowsListFixtures';

const VIEW = {
  rows: [rowFor(101), rowFor(102), rowFor(103, { folderPath: ['People Ops'] }), rowFor(104)],
  searched: '',
  filters: NO_FILTERS,
  sort: 'name',
  setSort: fn(),
  openFolders: new Set<number>(),
  toggleFolder: fn(),
  chooseFolder: fn(),
} as const;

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
    catalog: { description: 'Every folder and flow listed.' },
    view: { description: 'The rows left, and the search, filters, sort and open folders.' },
    layout: { description: 'By folder, or every flow in one run.' },
    onLayoutChange: { description: 'Change the layout.' },
    total: { description: 'Every flow there is; `null` while that is not settled.' },
    onOpenFlow: { description: "Open a flow's page." },
    empty: { description: 'What no rows means.' },
    onClear: { description: 'Clear the search and filters.' },
  },
  args: {
    catalog: CATALOG,
    view: { ...VIEW, rows: [...VIEW.rows] },
    layout: 'folders',
    onLayoutChange: fn(),
    total: 4,
    onOpenFlow: fn(),
    empty: { title: 'No matching flows' },
    onClear: fn(),
  },
} satisfies Meta<typeof FlowsListPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'All flows' }));
    await expect(args.onLayoutChange).toHaveBeenCalledWith('all');
  },
};

/** Two levels open: subfolders come before the flows beside them. */
export const FoldersOpen: Story = {
  args: { view: { ...VIEW, rows: [...VIEW.rows], openFolders: new Set([1, 2, 3]) } },
};

/** Narrowed by a filter: only folders with a match, each under its full path. */
export const Narrowed: Story = {
  args: {
    view: {
      ...VIEW,
      rows: [rowFor(101), rowFor(104, { folderPath: ['Shared', 'Messaging'] })],
      filters: { ...NO_FILTERS, status: 'on' },
    },
  },
};

export const AllFlows: Story = { args: { layout: 'all' } };
export const TotalWithheld: Story = { args: { total: null } };
export const Empty: Story = {
  args: { view: { ...VIEW, rows: [], searched: 'payroll' } },
};
