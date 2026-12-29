import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { NO_FILTERS } from '../../flows/flowModel';
import FlowsFilterPanel from './FlowsFilterPanel';

/** The flows list's filter card. */
const meta = {
  title: 'Components/App screens/Flows/FlowsFilterPanel',
  component: FlowsFilterPanel,
  tags: ['autodocs'],
  argTypes: {
    id: { description: "DOM id of the card: the toggle's `aria-controls`." },
    filters: { description: 'The filters that are on.' },
    onChange: { description: 'Called with every filter after a change.' },
    counts: { description: 'How many flows each pill leaves; `null` while a search is running.' },
    settled: { description: 'Whether a zero is a fact.' },
    note: { description: 'What the counts leave out.' },
    folder: { description: "The chosen folder's path." },
    onPickApps: { description: 'Open the app picker.' },
    onPickFolder: { description: 'Open the folder picker.' },
    onClear: { description: 'Reset every filter; absent when none is on.' },
    onClose: { description: 'Close the card (Escape).' },
  },
  args: {
    id: 'flow-filters',
    filters: NO_FILTERS,
    onChange: fn(),
    onPickApps: fn(),
    onPickFolder: fn(),
    onClose: fn(),
    settled: true,
    counts: {
      status: { all: 214, on: 131, off: 83 },
      type: { all: 214, standard: 176, helper: 38, connector: 0 },
    },
  },
} satisfies Meta<typeof FlowsFilterPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Helper (38)' }));
    await expect(args.onChange).toHaveBeenCalledWith({ ...NO_FILTERS, type: 'helper' });
    await userEvent.click(canvas.getByRole('button', { name: 'Apps Any app' }));
    await expect(args.onPickApps).toHaveBeenCalledOnce();
  },
};

/** Every filter on. The card is the same height for two apps or sixty. */
export const AllOn: Story = {
  args: {
    filters: {
      status: 'on',
      type: 'standard',
      apps: ['Slack', 'Jira', 'Zoom', 'Box'],
      folderId: 2,
    },
    folder: 'People Ops › Onboarding',
    onClear: fn(),
  },
};

/** Some flows did not load, so a zero is not a fact and its pill stays usable. */
export const Incomplete: Story = {
  args: { settled: false, note: 'Counts cover the 214 flows that loaded.' },
};

/** A search is still reading steps, so nothing is counted. */
export const CountsWithheld: Story = { args: { counts: null, settled: false } };
