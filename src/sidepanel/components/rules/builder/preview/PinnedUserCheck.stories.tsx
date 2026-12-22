import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import PinnedUserCheck from './PinnedUserCheck';
import { fakeGroupName, fakeUser, pinnedOffer, pinnedVerdict } from './previewFixtures';

const offerUser = fakeUser(0);

/** The draft condition tested against one user, the one open in the Okta tab by default. */
const meta = {
  title: 'Components/App screens/Rules/PinnedUserCheck',
  component: PinnedUserCheck,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'The preview’s test user: any user the admin picks, the one open in the Okta tab by default. ' +
          'Read on a press of **Check**, which carries what the read spends; admin navigation never fetches on its own. ' +
          'Once read, the same `RuleUserReport` the rule rung shows follows every edit at no cost. The rule’s status is not part of a draft’s answer; the user’s status scope is.\n\n' +
          'Omitted entirely when no Okta tab is connected.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="max-w-[440px] p-4">
        <Story />
      </div>
    ),
  ],
  argTypes: {
    view: { description: 'The chosen user, their read, and the draft’s verdict once read.' },
    onChoose: { description: 'Open the user picker.' },
    onCheck: { description: 'Read the chosen user. Absent omits Check.' },
    onRetry: { description: 'Read a failed user again.' },
    resolveGroupName: { description: 'Names group ids in the ledger.' },
  },
  args: {
    view: pinnedOffer,
    onChoose: fn(),
    onCheck: fn(),
    onRetry: fn(),
    resolveGroupName: fakeGroupName,
  },
} satisfies Meta<typeof PinnedUserCheck>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The draft condition matches the test user. */
export const Matches: Story = { args: { view: pinnedVerdict('Engineering') } };

/** The draft condition does not match the test user. */
export const DoesNotMatch: Story = { args: { view: pinnedVerdict('Sales') } };

/** A match on a user whose status Okta rules skip: the badge says the rule would not place them. */
export const MatchesStatusSkipped: Story = {
  args: { view: pinnedVerdict('Engineering', 'SUSPENDED', 'out') },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Rules skip Suspended')).toBeInTheDocument();
  },
};

/** 360px with a qualifier: the counts hold one line and the badge drops under the chip. */
export const MatchesStatusSkipped360: Story = {
  args: { view: pinnedVerdict('Engineering', 'SUSPENDED', 'out') },
  parameters: { viewport: { value: 'sidepanelCompact' } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Rules skip Suspended')).toBeInTheDocument();
  },
};

/** 360px and a long name: the field truncates the name and Check keeps its width. */
export const LongName360: Story = {
  args: {
    view: {
      ...pinnedOffer,
      chosen: {
        userId: pinnedOffer.chosen?.userId ?? '',
        name: 'Maximiliana Wolfeschlegelsteinhausen',
      },
    },
  },
  parameters: { viewport: { value: 'sidepanelCompact' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('button', { name: 'User Maximiliana Wolfeschlegelsteinhausen' }),
    ).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Check' })).toBeEnabled();
  },
};

/** A match on a user whose status scope is not verified. */
export const MatchesStatusUnverified: Story = {
  args: { view: pinnedVerdict('Engineering', 'SUSPENDED', 'unverified') },
};

/** The default user chosen, not yet read: Check and what it spends. */
export const Offer: Story = {};

/** No user open in the Okta tab and none picked: the field alone. */
export const NothingChosen: Story = {
  args: { view: { chosen: null, subject: { status: 'idle' }, verdict: null, statusScope: null } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'User Choose a user' })).toBeInTheDocument();
    await expect(canvas.queryByRole('button', { name: /^Check/ })).not.toBeInTheDocument();
  },
};

/** Reading the user: Check spins in place, and a quiet placeholder holds the answer's space. */
export const Loading: Story = {
  args: {
    view: {
      ...pinnedOffer,
      subject: { status: 'loading', userId: offerUser.id },
    },
  },
};

/** The user could not be read. */
export const ErrorState: Story = {
  args: {
    view: {
      ...pinnedOffer,
      subject: {
        status: 'failed',
        userId: offerUser.id,
        reason: 'groups-failed',
        failure: { code: 'transport' },
      },
    },
  },
};
