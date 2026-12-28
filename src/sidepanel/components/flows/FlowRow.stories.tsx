import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import FlowRow from './FlowRow';
import { rowFor } from './flowsListFixtures';
import type { FlowMatchPlace } from '../../flows/flowModel';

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

const GROUP_ID = '00gFAKE1aaaaaaaaaaaa';
const hit = { before: '', hit: GROUP_ID, after: '' };

const LOOKUP: FlowMatchPlace = {
  place: '3',
  step: 'Lookup',
  part: 'name',
  field: 'Row 1',
  text: hit,
  within: {
    kind: 'lookup',
    when: hit,
    returns: { before: 'finance', hit: '', after: '' },
  },
};
const CONDITION: FlowMatchPlace = {
  place: '5',
  step: 'If/Else',
  part: 'value',
  field: 'Condition',
  text: hit,
  within: {
    kind: 'condition',
    left: { kind: 'passed', place: '2', name: 'Home Group ID' },
    word: 'is equal to',
    right: hit,
  },
};
const FIELD: FlowMatchPlace = {
  place: '5.A',
  step: 'Add User to Group',
  part: 'value',
  field: 'Group',
  text: hit,
};
const LONG: FlowMatchPlace = {
  place: '5.B.II',
  step: 'Compose',
  part: 'value',
  field: 'Text',
  text: {
    before: '…after the manager agrees, add them to ',
    hit: GROUP_ID,
    after: ' and tell the team in their own channel …',
  },
};
const CARD: FlowMatchPlace = {
  place: null,
  step: 'Remove User from Group',
  part: 'card',
  field: null,
  text: null,
};

/** A Lookup's row, a condition and a field. */
export const Matched: Story = {
  args: { row: rowFor(101, { places: [LOOKUP, CONDITION, FIELD] }) },
};

/** The first three, then a button of its own that does not open the flow. */
export const MoreMatches: Story = {
  args: { row: rowFor(103, { places: [LOOKUP, CONDITION, FIELD, LONG, CARD] }) },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /^\+2 more/ }));
    await expect(canvas.getByText('Step 5.B.II, Compose')).toBeVisible();
    await expect(canvas.getByRole('button', { name: /^Show fewer/ })).toHaveFocus();
    await expect(args.onOpen).not.toHaveBeenCalled();
  },
};

export const FolderMissing: Story = { args: { row: rowFor(101, { folderPath: null }) } };
