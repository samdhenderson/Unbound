/**
 * @module sidepanel/components/shared/ValueToggle.stories
 * @description Stories for {@link ValueToggle}: its three looks, at rest, lit and not pressable.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import ValueToggle from './ValueToggle';

const meta = {
  title: 'Components/Design system/ValueToggle',
  component: ValueToggle,
  tags: ['autodocs'],
  args: { look: 'pill', children: 'Office', className: 'px-2.5', onPress: fn(), onPoint: fn() },
} satisfies Meta<typeof ValueToggle>;

export default meta;
type Story = StoryObj<typeof meta>;

/** At rest. The keyboard reaches it, points at it and presses it. */
export const Default: Story = {
  play: async ({ args, canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Office', pressed: false });
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await expect(args.onPoint).toHaveBeenLastCalledWith(true);
    await userEvent.keyboard('{Enter}');
    await expect(args.onPress).toHaveBeenCalledWith(button);
  },
};

/** Filtered by. */
export const Pressed: Story = { args: { lit: true, pressed: true } };

/** Typed text, at rest and lit. */
export const Chip: Story = {
  args: { look: 'chip', children: 'contractor', className: '' },
  render: (args) => (
    <div className="flex gap-2 text-sm">
      <ValueToggle {...args} />
      <ValueToggle {...args} lit />
    </div>
  ),
};

/** An id, at rest and lit. */
export const Mono: Story = {
  args: { look: 'mono', children: '00gFAKE1aaaaaaaaaaaa', className: '' },
  render: Chip.render,
};

/** Not a control, and still lit with its copies. */
export const NotPressable: Story = { args: { onPress: undefined, lit: true } };
