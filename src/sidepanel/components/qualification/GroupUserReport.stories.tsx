import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import GroupUserReport from './GroupUserReport';
import { NavigationProvider } from '../../contexts/NavigationContext';
import { assessGroupForUser } from '../../../shared/membership/qualification';
import { groupVerdictBadge } from './storyQueries';
import {
  ENGINEERING,
  SECOPS,
  USER_ID,
  groupContext,
  groupNames,
  resolveGroupName,
  rule,
  subject,
  user,
} from './storyFixtures';

const secops = { id: SECOPS, type: 'OKTA_GROUP' };
const grants = rule({ id: '0prFAKEGRANT01', name: 'Engineers into SecOps' });
const blocks = rule({
  id: '0prFAKEBLOCK01',
  name: 'Directors into SecOps',
  conditionExpression: 'user.title == "Director"',
});
const undecided = rule({
  id: '0prFAKEUNDEC01',
  name: 'Senior staff into SecOps',
  conditionExpression: '!(user.employeeNumber > 5)',
});
const excludes = rule({
  id: '0prFAKEEXCL01',
  name: 'Everyone but Ada',
  excludedUserIds: [USER_ID],
});

const verdictOf = (feedingRules: Parameters<typeof assessGroupForUser>[0]['feedingRules']) =>
  assessGroupForUser({ group: secops, feedingRules, subject, groupNames });

const meta = {
  title: 'Components/App screens/Qualification/GroupUserReport',
  component: GroupUserReport,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'One group × one user: the provenance-first verdict as a badge at the right end of the first line, then every rule feeding the group as a compact `RuleUserReport`, granting rules first. Each card puts its own verdict in the same slot.\n\n' +
          'The only line under the badge is the one fact it cannot carry: that Okta applies a qualifying rule asynchronously. The kinds that carry no rules — app-managed, inventory unavailable, no feeding rule — render the badge alone: the absence is the answer.',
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
  args: { user, groupContext, resolveGroupName },
} satisfies Meta<typeof GroupUserReport>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WouldBeAdded: Story = {
  args: { verdict: verdictOf([blocks, grants]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(groupVerdictBadge(canvasElement, 'Qualifies')).toBeInTheDocument();
    await expect(canvas.getByText('Okta applies rules asynchronously.')).toBeInTheDocument();
    // Granting rule first, whatever order the inventory held them in.
    const names = canvas.getAllByRole('article').map((a) => a.getAttribute('aria-label'));
    await expect(names).toEqual(['Engineers into SecOps', 'Directors into SecOps']);
  },
};

export const NotQualified: Story = {
  args: { verdict: verdictOf([blocks, excludes]) },
  play: async ({ canvasElement }) => {
    await expect(groupVerdictBadge(canvasElement, 'Not qualified')).toBeInTheDocument();
  },
};

export const Undetermined: Story = {
  args: { verdict: verdictOf([undecided, blocks]) },
  play: async ({ canvasElement }) => {
    await expect(groupVerdictBadge(canvasElement, 'Cannot be determined')).toBeInTheDocument();
  },
};

export const AlreadyMember: Story = {
  args: {
    verdict: assessGroupForUser({
      group: { id: ENGINEERING, type: 'OKTA_GROUP' },
      feedingRules: [rule({ groupIds: [ENGINEERING] })],
      subject,
      groupNames,
    }),
  },
  play: async ({ canvasElement }) => {
    await expect(groupVerdictBadge(canvasElement, 'Member')).toBeInTheDocument();
  },
};

export const AppManaged: Story = {
  args: { verdict: { kind: 'app-managed' } },
};

export const InventoryUnavailable: Story = {
  args: { verdict: { kind: 'inventory-unavailable' } },
};

export const NoFeedingRule: Story = {
  args: { verdict: { kind: 'no-feeding-rule' } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('article')).not.toBeInTheDocument();
  },
};

/** At 360px: each card's name wraps beside its verdict, and the badges stay top-right. */
export const Compact360: Story = {
  args: { verdict: verdictOf([excludes, blocks, grants]) },
  parameters: { viewport: { value: 'sidepanelCompact' } },
  play: async ({ canvasElement }) => {
    // One badge for an exclusion, naming its route; never "Excluded" beside it.
    const card = within(canvasElement).getByRole('article', { name: 'Everyone but Ada' });
    await expect(within(card).getByText('On exclusion list')).toBeInTheDocument();
    await expect(within(card).queryByText('Excluded')).toBeNull();
  },
};
