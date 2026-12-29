import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import SavedFlowsLine from './SavedFlowsLine';

const meta = {
  title: 'Flows/SavedFlowsLine',
  component: SavedFlowsLine,
  args: {
    readAt: Date.now() - 2 * 60 * 60 * 1000,
    refreshing: false,
    action: { label: 'Refresh', icon: 'refresh', onClick: fn() },
    onClear: fn(),
  },
} satisfies Meta<typeof SavedFlowsLine>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TwoHoursOld: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Loaded 2 hours ago')).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Clear saved flows' }));
    await expect(args.onClear).toHaveBeenCalledOnce();
  },
};

export const Refreshing: Story = {
  args: { refreshing: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('status')).toHaveTextContent('Refreshing…');
    const refresh = canvas.getByRole('button', { name: 'Refresh' });
    refresh.focus();
    await expect(refresh).toHaveFocus();
  },
};

/** No Workflows tab, so there is nothing to reload through. */
export const WithoutTab: Story = {
  args: { action: { label: 'Open Workflows', onClick: fn() } },
};

export const AtNarrowestPanel: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
};
