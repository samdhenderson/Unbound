import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import MissingGroupChip, { DELETED_REASON } from './MissingGroupChip';

const meta = {
  title: 'Components/App screens/Rules/MissingGroupChip',
  component: MissingGroupChip,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          "A rule target the org has no group for: the id struck through and a **Deleted** badge. A proven absence, so the badge is danger. Distinct from `EntityLink`'s id-only mode, which says the name has not been loaded.",
      },
    },
  },
  args: { groupId: '00gFAKEGONE001' },
} satisfies Meta<typeof MissingGroupChip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Deleted')).toBeInTheDocument();
    await expect(canvas.getByText('00gFAKEGONE001')).toBeInTheDocument();
    // The reason is the badge's description, reachable by keyboard rather than a `title`.
    await expect(canvas.getByRole('button', { name: 'Deleted' })).toHaveAccessibleDescription(
      DELETED_REASON,
    );
  },
};
