/**
 * @module sidepanel/components/shared/LinkChip.stories
 * @description Stories for {@link LinkChip}: both sizes, and a name too long for its place.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import LinkChip from './LinkChip';

const meta = {
  title: 'Components/Design system/LinkChip',
  component: LinkChip,
  tags: ['autodocs'],
  args: { icon: 'flow', name: 'Assign one app', onClick: fn() },
} satisfies Meta<typeof LinkChip>;

export default meta;
type Story = StoryObj<typeof meta>;

/** In running text. The keyboard reaches it and opens it. */
export const Default: Story = {
  play: async ({ args, canvasElement }) => {
    await userEvent.tab();
    await expect(within(canvasElement).getByRole('button', { name: args.name })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};

/** As a row's primary line. */
export const Medium: Story = { args: { size: 'md' } };

/** Cut after two lines, with the whole name as its tooltip. */
export const LongName: Story = {
  args: {
    name: 'Give every regional onboarding coordinator the apps their contractors need on day one, and tell their manager',
  },
  decorators: [
    (Story) => (
      <div style={{ width: 240 }}>
        <Story />
      </div>
    ),
  ],
};
