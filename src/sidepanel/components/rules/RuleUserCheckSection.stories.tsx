import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import RuleUserCheckSection from './RuleUserCheckSection';
import { NavigationProvider } from '../../contexts/NavigationContext';
import { rowEdges, stylesLoaded } from '../../../test/harness/layout';
import {
  doesNotMatchVerdict,
  excludedByGroupVerdict,
  excludedByUserVerdict,
  grantsVerdict,
  groupContext,
  inactiveVerdict,
  noConditionVerdict,
  resolveGroupName,
  undeterminedVerdict,
  user,
} from '../qualification/storyFixtures';

const loaded = { status: 'loaded', userId: user.id, user, groups: [], groupContext } as const;
const chosen = { userId: user.id, name: 'Ada Lovelace' };
const longUser = {
  ...user,
  profile: { ...user.profile, firstName: 'Maximiliana', lastName: 'Wolfeschlegelsteinhausen' },
};
const longLoaded = { ...loaded, user: longUser } as const;

/** The picker row's field and Check, measured as one row where the stylesheet applies. */
const expectOneRow = async (canvasElement: HTMLElement, fieldName: string) => {
  const canvas = within(canvasElement);
  const field = canvas.getByRole('button', { name: fieldName });
  const check = canvas.getByRole('button', { name: 'Check' });
  if (!stylesLoaded()) return;
  const { heights, tops } = rowEdges(field, check);
  await expect(heights[0]).toBe(heights[1]);
  await expect(tops[0]).toBe(tops[1]);
};

const meta = {
  title: 'Components/App screens/Rules/RuleUserCheckSection',
  component: RuleUserCheckSection,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'The rule rung\'s answer to "does this user qualify?": the picker row (the chosen user, and **Check** carrying what the read spends), then the load status or the `RuleUserReport`. ' +
          'The ledger’s chip says whether the condition matches; a badge beside it states each fact the condition cannot carry. Mounted once a user is chosen.',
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
  args: { chosen, onChoose: fn(), onCheck: fn(), onRetry: fn(), resolveGroupName },
} satisfies Meta<typeof RuleUserCheckSection>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Chosen, not yet read: Check carries the cost. */
export const Chosen: Story = {
  args: { subject: { status: 'idle' }, verdict: null },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const check = canvas.getByRole('button', { name: 'Check' });
    // The counts are the second line; the sentence naming the walk is the description.
    await expect(check).toHaveAccessibleDescription('Takes 1 request and 1 user group-list walk.');
    await expectOneRow(canvasElement, 'User Ada Lovelace');
    const field = canvas.getByRole('button', { name: 'User Ada Lovelace' });
    await userEvent.click(check);
    await expect(args.onCheck).toHaveBeenCalledTimes(1);
    await userEvent.click(field);
    await expect(args.onChoose).toHaveBeenCalledTimes(1);
  },
};

export const Loading: Story = {
  args: { subject: { status: 'loading', userId: user.id }, verdict: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/Reading the user/)).toBeInTheDocument();
    // Check spins in place, still named, and keeps its focus: busy and aria-disabled.
    const spinning = canvas.getByRole('button', { name: 'Check' });
    await expect(spinning).toHaveAttribute('aria-disabled', 'true');
    await expect(spinning).toHaveAttribute('aria-busy', 'true');
    await expect(canvas.queryByText('Rule matches this user')).not.toBeInTheDocument();
  },
};

export const Failed: Story = {
  args: {
    subject: {
      status: 'failed',
      userId: user.id,
      reason: 'groups-failed',
      failure: { code: 'transport' },
    },
    verdict: null,
  },
};

/** Active rule, condition matches: the chip alone is the answer. */
export const Matches: Story = {
  args: { subject: loaded, verdict: grantsVerdict },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Rule matches this user')).toBeInTheDocument();
    // The rule page's When card shows the expression, so the check offers no Raw switch.
    await expect(canvas.queryByRole('switch', { name: 'Raw expression' })).toBeNull();
  },
};

/** Condition matches on an inactive rule: the status badge says it places nobody. */
export const MatchesInactive: Story = { args: { subject: loaded, verdict: inactiveVerdict } };

export const DoesNotMatch: Story = { args: { subject: loaded, verdict: doesNotMatchVerdict } };

export const ExcludedByName: Story = { args: { subject: loaded, verdict: excludedByUserVerdict } };

export const ExcludedByGroup: Story = {
  args: { subject: loaded, verdict: excludedByGroupVerdict },
};

export const Undetermined: Story = { args: { subject: loaded, verdict: undeterminedVerdict } };

export const NoCondition: Story = { args: { subject: loaded, verdict: noConditionVerdict } };

/** The floor width: the field and Check stay on one row. */
export const Compact: Story = {
  args: { subject: loaded, verdict: grantsVerdict },
  parameters: { viewport: { value: 'sidepanelCompact' } },
  play: async ({ canvasElement }) => {
    await expectOneRow(canvasElement, 'User Ada Lovelace');
  },
};

/**
 * 360px, a long name and a qualifier: the name truncates in the field, Check keeps its width,
 * and the badge drops under the chip while the counts hold one line.
 */
export const CompactLongNameExcluded: Story = {
  args: {
    chosen: { userId: user.id, name: 'Maximiliana Wolfeschlegelsteinhausen' },
    subject: longLoaded,
    verdict: excludedByGroupVerdict,
  },
  parameters: { viewport: { value: 'sidepanelCompact' } },
  play: async ({ canvasElement }) => {
    await expectOneRow(canvasElement, 'User Maximiliana Wolfeschlegelsteinhausen');
    await expect(within(canvasElement).getByText('In excluded group')).toBeInTheDocument();
  },
};
