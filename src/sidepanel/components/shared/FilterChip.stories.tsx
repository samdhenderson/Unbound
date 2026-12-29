import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import FilterChip from './FilterChip';

/** One filter in force. */
const meta = {
  title: 'Components/Design system/FilterChip',
  component: FilterChip,
  tags: ['autodocs'],
  argTypes: {
    label: { description: 'The axis and its value, as the pill says them.' },
    onRemove: { description: 'Take this filter off.' },
  },
  args: { label: 'Type: Helper', onRemove: fn() },
} satisfies Meta<typeof FilterChip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Remove Type: Helper' }),
    );
    await expect(args.onRemove).toHaveBeenCalledOnce();
  },
};

/** A long value is cut short, with the whole of it in the title. */
export const LongValue: Story = {
  args: { label: 'Folder: People Ops › Contractor to employee conversions, EMEA and APAC' },
  decorators: [
    (Story) => (
      <div className="w-64">
        <Story />
      </div>
    ),
  ],
};
