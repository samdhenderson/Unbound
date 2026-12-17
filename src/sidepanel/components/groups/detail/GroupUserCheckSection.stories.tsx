import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import GroupUserCheckSection from './GroupUserCheckSection';
import { NavigationProvider } from '../../../contexts/NavigationContext';
import { groupVerdictBadge } from '../../qualification/storyQueries';
import { assessGroupForUser } from '../../../../shared/membership/qualification';
import {
  SECOPS,
  groupContext,
  groupNames,
  resolveGroupName,
  rule,
  subject,
  user,
} from '../../qualification/storyFixtures';

const loaded = { status: 'loaded', userId: user.id, user, groups: [], groupContext } as const;
const chosen = { userId: user.id, name: 'Ada Lovelace' };

const verdict = assessGroupForUser({
  group: { id: SECOPS, type: 'OKTA_GROUP' },
  feedingRules: [
    rule({ id: '0prFAKEGRANT01', name: 'Engineers into SecOps' }),
    rule({
      id: '0prFAKEBLOCK01',
      name: 'Directors into SecOps',
      conditionExpression: 'user.title == "Director"',
    }),
  ],
  subject,
  groupNames,
});

const meta = {
  title: 'Components/App screens/Groups/GroupUserCheckSection',
  component: GroupUserCheckSection,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'The group rung\'s answer to "why isn\'t X a member?": a `DetailSection` holding the picker row (the chosen user, and **Check** carrying what the read spends), then the load status or the `GroupUserReport`. **Check** spins until the feeding rules have loaded too, so the wait needs no line of its own. Mounted between the strip and the tabs so it survives a tab switch.',
      },
    },
  },
  decorators: [
    (Story) => (
      <NavigationProvider handlers={{ group: fn() }}>
        <div className="max-w-[440px] p-4">
          <Story />
        </div>
      </NavigationProvider>
    ),
  ],
  args: {
    chosen,
    onChoose: fn(),
    onCheck: fn(),
    onRetry: fn(),
    resolveGroupName,
  },
} satisfies Meta<typeof GroupUserCheckSection>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Chosen, not yet read: Check carries the cost. */
export const Chosen: Story = {
  args: { subject: { status: 'idle' }, check: { kind: 'none' } },
};

export const Loading: Story = {
  args: { subject: { status: 'loading', userId: user.id }, check: { kind: 'none' } },
};

/** Subject loaded, feeding rules still loading: Check spins, the wait is named, no verdict. */
export const WaitingForRules: Story = {
  args: { subject: loaded, check: { kind: 'pending' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/Waiting for the feeding rules/)).toBeInTheDocument();
    // Spinning, Check keeps its focus: busy and aria-disabled, never natively disabled.
    const spinning = canvas.getByRole('button', { name: 'Check' });
    await expect(spinning).toHaveAttribute('aria-disabled', 'true');
    await expect(spinning).toHaveAttribute('aria-busy', 'true');
    await expect(canvas.queryByRole('article')).not.toBeInTheDocument();
  },
};

export const Verdict: Story = {
  args: { subject: loaded, check: { kind: 'verdict', verdict } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'User Ada Lovelace' })).toBeInTheDocument();
    await expect(groupVerdictBadge(canvasElement, 'Qualifies')).toBeInTheDocument();
    await expect(canvas.getByText('Okta applies rules asynchronously.')).toBeInTheDocument();
    await expect(canvas.getAllByRole('article')).toHaveLength(2);
  },
};

export const Failed: Story = {
  args: {
    subject: {
      status: 'failed',
      userId: user.id,
      reason: 'user-not-found',
      failure: { code: 'forbidden' },
    },
    check: { kind: 'none' },
  },
};

/** 360px: the picker row holds one line and each card keeps its verdict top-right. */
export const Verdict360: Story = {
  args: { subject: loaded, check: { kind: 'verdict', verdict } },
  parameters: { viewport: { value: 'sidepanelCompact' } },
};
