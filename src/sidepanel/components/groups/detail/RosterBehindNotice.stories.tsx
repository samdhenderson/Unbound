import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import RosterBehindNotice from './RosterBehindNotice';

const roster = {
  kind: 'behind' as const,
  members: [],
  stillListed: 2,
  readAt: Date.UTC(2026, 0, 5, 15, 42),
  rereading: true,
};

const meta = {
  title: 'Components/App screens/Groups/RosterBehindNotice',
  component: RosterBehindNotice,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Okta can confirm a removal before its member list drops the person. The group page ' +
          'then shows this above its tabs instead of stating the old roster as current.',
      },
    },
  },
  args: { roster, onReadAgain: fn() },
} satisfies Meta<typeof RosterBehindNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The page is reading the list again on its own. */
export const Rereading: Story = {};

/** The automatic reads have ended, so reading again is the reader's move. */
export const Stopped: Story = {
  args: { roster: { ...roster, stillListed: 1, rereading: false } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/still showed 1 removed member\./)).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Read again' }));
    await expect(args.onReadAgain).toHaveBeenCalledOnce();
  },
};

/** No Okta tab connected: the fact stands, with nothing to press. */
export const NoTab: Story = {
  args: { roster: { ...roster, rereading: false }, onReadAgain: undefined },
};
