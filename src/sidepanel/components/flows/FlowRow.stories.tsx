import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import FlowRow from './FlowRow';
import { rowFor } from './flowsListFixtures';

/** One flow as a list row. */
const meta = {
  title: 'Components/App screens/Flows/FlowRow',
  component: FlowRow,
  tags: ['autodocs'],
  parameters: {
    // heading-order disabled: a row out of its page has no heading above its h3.
    a11y: { config: { rules: [{ id: 'heading-order', enabled: false }] } },
  },
  argTypes: {
    row: { description: 'The flow, its folder path, its cards and where a search matched.' },
    onOpen: { description: "Open the flow's page." },
  },
  args: { row: rowFor(101), onOpen: fn() },
} satisfies Meta<typeof FlowRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Open flow' }));
    await expect(args.onOpen).toHaveBeenCalledOnce();
  },
};

export const Helper: Story = { args: { row: rowFor(104) } };

/** A custom connector's flow: its project stands where a folder would. */
export const ConnectorAction: Story = {
  args: {
    row: rowFor(103, {
      flow: { ...rowFor(103).flow, name: 'Create badge', connectorType: 'Action' },
      folderPath: ['Badge system', 'Badge connector'],
    }),
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Connector')).toBeVisible();
  },
};

export const OffWithALongName: Story = {
  args: { row: rowFor(103, { flow: { ...rowFor(103).flow, on: false } }) },
};

/** Two places in one flow, one of them the step itself. */
export const Matched: Story = {
  args: {
    row: rowFor(101, {
      places: [
        { step: 'List Group Members', field: 'Group ID' },
        { step: 'Remove User from Group', field: null },
      ],
    }),
  },
};

export const FolderMissing: Story = { args: { row: rowFor(101, { folderPath: null }) } };
