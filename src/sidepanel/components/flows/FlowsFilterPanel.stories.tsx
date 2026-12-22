import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import FlowsFilterPanel from './FlowsFilterPanel';

const NONE = { status: 'all', helpersOnly: false, app: null } as const;

/** The flows list's filter card. */
const meta = {
  title: 'Components/App screens/Flows/FlowsFilterPanel',
  component: FlowsFilterPanel,
  tags: ['autodocs'],
  argTypes: {
    id: { description: "DOM id of the card: the toggle's `aria-controls`." },
    filters: { description: 'The filters that are on.' },
    onChange: { description: 'Called with every filter after a change.' },
    counts: { description: 'The number on each pill.' },
    complete: { description: 'Whether the counts cover every flow, so a zero is a fact.' },
    onClear: { description: 'Reset every filter; absent when none is on.' },
    onClose: { description: 'Close the card (Escape).' },
  },
  args: {
    id: 'flow-filters',
    filters: NONE,
    onChange: fn(),
    onClose: fn(),
    complete: true,
    counts: {
      all: 214,
      on: 131,
      off: 83,
      helpers: 38,
      apps: [
        { app: 'Okta', count: 168 },
        { app: 'Slack', count: 52 },
        { app: 'Gmail', count: 31 },
        { app: 'Jira', count: 9 },
      ],
    },
  },
} satisfies Meta<typeof FlowsFilterPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const OneOn: Story = {
  args: { filters: { ...NONE, status: 'on' }, onClear: fn() },
};

/** Past eight apps, the rest are asked for. */
export const ManyApps: Story = {
  args: {
    counts: {
      ...meta.args.counts,
      apps: Array.from({ length: 12 }, (_, i) => ({ app: `App ${i + 1}`, count: 12 - i })),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole('button', { name: 'App 12 (1)' })).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Show all 12 apps' }));
    await expect(canvas.getByRole('button', { name: 'App 12 (1)' })).toBeVisible();
  },
};
