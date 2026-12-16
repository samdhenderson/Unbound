import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import RuleUserReport from './RuleUserReport';
import { NavigationProvider } from '../../contexts/NavigationContext';
import {
  alreadyMemberVerdict,
  doesNotMatchVerdict,
  excludedByGroupVerdict,
  excludedByUserVerdict,
  grantsVerdict,
  groupContext,
  inactiveVerdict,
  missingTargetVerdict,
  noConditionVerdict,
  resolveGroupName,
  undeterminedVerdict,
  user,
} from './storyFixtures';

const meta = {
  title: 'Components/App screens/Qualification/RuleUserReport',
  component: RuleUserReport,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'One rule × one user: the clause ledger, whose chip says whether the *condition* matches, with a badge beside it for each fact the condition cannot carry (the rule is inactive, the user is excluded, the rule has no condition), then a row per target group saying whether the user already holds it.\n\n' +
          'The chip and the badges legitimately differ (a match under an exclusion, a match on an inactive rule) and neither is rewritten to agree with the other. `compact` (inside a group report) folds the ledger, so the qualification headline leads.',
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
} satisfies Meta<typeof RuleUserReport>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Active rule, condition matches: the chip alone is the answer, with no qualifying badge. */
export const Qualifies: Story = {
  args: { verdict: grantsVerdict },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Rule matches this user')).toBeInTheDocument();
    await expect(canvas.queryByText('Inactive')).not.toBeInTheDocument();
    await expect(canvas.getByText('Not a member')).toBeInTheDocument();
  },
};

/** The condition matches; the rule places nobody today. Two marks, one truth. */
export const InactiveWouldMatch: Story = {
  args: { verdict: inactiveVerdict },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Inactive')).toBeInTheDocument();
    await expect(canvas.getByText('Rule matches this user')).toBeInTheDocument();
  },
};

export const DoesNotMatch: Story = {
  args: { verdict: doesNotMatchVerdict },
};

/** The badge says excluded; the ledger still says the condition matches. */
export const ExcludedByUser: Story = {
  args: { verdict: excludedByUserVerdict },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('On exclusion list')).toBeInTheDocument();
    await expect(canvas.getByText('Rule matches this user')).toBeInTheDocument();
  },
};

export const ExcludedByGroup: Story = {
  args: { verdict: excludedByGroupVerdict },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('In excluded group')).toBeInTheDocument();
  },
};

/** A string compared as a number: never rounded to "does not match". */
export const Undetermined: Story = {
  args: { verdict: undeterminedVerdict },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Cannot be determined')).toBeInTheDocument();
    await expect(canvas.queryByText('Rule does not match')).not.toBeInTheDocument();
  },
};

export const NoCondition: Story = {
  args: { verdict: noConditionVerdict },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('No condition')).toBeInTheDocument();
  },
};

/** One target already held, one not — read from the complete list. */
export const AlreadyMemberOfOneTarget: Story = {
  args: { verdict: alreadyMemberVerdict },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Member')).toBeInTheDocument();
    await expect(canvas.getByText('Not a member')).toBeInTheDocument();
  },
};

/** A target the org no longer has, per the producer's verdict. */
export const MissingTarget: Story = {
  args: { verdict: missingTargetVerdict },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Group no longer exists')).toBeInTheDocument();
  },
};

/** The shape used inside a group report: the name leads, the ledger folds. */
export const Compact: Story = {
  args: { verdict: doesNotMatchVerdict, compact: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Engineers into SecOps')).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: /Condition/ })).toBeInTheDocument();
  },
};

/** Compact on an inactive rule: what the condition says, then the status beside it. */
export const CompactInactive: Story = {
  args: { verdict: inactiveVerdict, compact: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Matches')).toBeInTheDocument();
    await expect(canvas.getByText('Inactive')).toBeInTheDocument();
  },
};

/** Compact and excluded: one badge, naming the route, in the headline's place. */
export const CompactExcluded: Story = {
  args: { verdict: excludedByGroupVerdict, compact: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('In excluded group')).toBeInTheDocument();
    await expect(canvas.queryByText('Excluded')).toBeNull();
  },
};

/**
 * At 360px with a qualifier: the counts hold one line, the chip stays top-right, and the
 * badge drops beneath it when the line is full.
 */
export const ExcludedByGroup360: Story = {
  args: { verdict: excludedByGroupVerdict },
  parameters: { viewport: { value: 'sidepanelCompact' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('In excluded group')).toBeInTheDocument();
    await expect(canvas.getByText('Rule matches this user')).toBeInTheDocument();
  },
};
