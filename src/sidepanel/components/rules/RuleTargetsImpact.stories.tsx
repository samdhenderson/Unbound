import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import RuleTargetsImpact from './RuleTargetsImpact';
import { DetailSection } from '../shared';
import { NavigationProvider } from '../../contexts/NavigationContext';
import { ruleImpactQuote } from './ruleImpactQuote';
import { DELETED_REASON } from './MissingGroupChip';
import {
  IMPACT_DONE,
  IMPACT_FAILED,
  IMPACT_GROUP_A,
  IMPACT_GROUP_B,
  IMPACT_IDLE,
  IMPACT_RUNNING,
  IMPACT_SUMMARY,
  IMPACT_WITHHELD,
} from './ruleImpactFixtures';

const names: Record<string, string> = {
  [IMPACT_GROUP_A]: 'Engineering – All',
  [IMPACT_GROUP_B]: 'Slack – Eng Channel',
};

const COST = 'Takes 2 requests, 2 membership walks and 1 group-rule walk.';

/** The *Then add to groups* card's read-only body, state by state. */
const meta = {
  title: 'Components/App screens/Rules/RuleTargetsImpact',
  component: RuleTargetsImpact,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'One row per target group, then a foot counting the members no other active rule ' +
          'assigns to them. Once read, each row carries its count, "of N" and a thin bar, and ' +
          'opens to its people; with one target the foot alone states the number. The foot’s ' +
          'button reads **Preview impact**, **Refresh** or **Retry** with its cost as the ' +
          'second line, and **Cancel** while reading. Every state fills the same slots.',
      },
    },
  },
  decorators: [
    (Story) => (
      <NavigationProvider handlers={{ group: fn() }}>
        <DetailSection title="Then add to groups">
          <Story />
        </DetailSection>
      </NavigationProvider>
    ),
  ],
  args: {
    groupIds: [IMPACT_GROUP_A, IMPACT_GROUP_B],
    resolveGroupName: (id: string) => names[id],
    view: IMPACT_IDLE,
    quote: ruleImpactQuote(2),
    onRead: fn(),
    onCancel: fn(),
  },
} satisfies Meta<typeof RuleTargetsImpact>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Before a read: the groups alone, no count or bar, "Not read", and the read with its cost. */
export const Idle: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const read = canvas.getByRole('button', { name: 'Preview impact' });
    await expect(read).toHaveAccessibleDescription(COST);
    await expect(canvas.getByText('Not read')).toBeInTheDocument();
    await expect(canvas.queryByText('0')).not.toBeInTheDocument();
    await expect(canvas.queryByText(/^of /)).not.toBeInTheDocument();
    await expect(canvas.queryByRole('button', { name: /^Members held only/ })).toBeNull();
    await userEvent.click(read);
    await expect(args.onRead).toHaveBeenCalledTimes(1);
  },
};

/** Reading: Cancel in the button's place, skeletons in the counts', progress in its slot. */
export const Running: Story = {
  args: { view: IMPACT_RUNNING },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }));
    await expect(args.onCancel).toHaveBeenCalledTimes(1);
    await expect(canvas.getByRole('status')).toHaveTextContent('Loading members for');
  },
};

/** The answer: 38 of 296; each row its share; a press anywhere on a row opens and closes it. */
export const Done: Story = {
  args: { view: IMPACT_DONE },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('38')).toBeInTheDocument();
    await expect(canvas.getByText('of 296 members')).toBeInTheDocument();
    await expect(canvas.getByText('31')).toBeInTheDocument();
    await expect(canvas.getByText('of 240')).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Refresh' })).toHaveAccessibleDescription(COST);
    await expect(canvas.getByRole('status')).toHaveTextContent('38 held only by this rule');

    const row = canvas.getByRole('button', {
      name: 'Members held only by this rule in Slack – Eng Channel',
    });
    await userEvent.click(row);
    await expect(row).toHaveAttribute('aria-expanded', 'true');
    await expect(canvas.getByText('person40@example.com')).toBeVisible();
    await userEvent.click(row);
    await expect(row).toHaveAttribute('aria-expanded', 'false');
  },
};

/** Ten people at a time: "N more" reveals the next ten. */
export const ManyPeople: Story = {
  args: { view: IMPACT_DONE },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Members held only by this rule in Engineering – All' }),
    );
    await expect(canvas.getByText('person10@example.com')).toBeVisible();
    await expect(canvas.queryByText('person11@example.com')).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: '21 more' }));
    await expect(canvas.getByText('person20@example.com')).toBeVisible();
    await expect(canvas.getByRole('button', { name: '11 more' })).toBeInTheDocument();
  },
};

/** One target: the row carries no count or bar; the foot states the number once. */
export const OneTarget: Story = {
  args: {
    groupIds: [IMPACT_GROUP_A],
    quote: ruleImpactQuote(1),
    view: {
      ...IMPACT_DONE,
      summary: {
        ...IMPACT_SUMMARY,
        distinctMemberCount: 240,
        totalHeldSolely: 31,
        targetGroups: [IMPACT_SUMMARY.targetGroups[0]],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText('31')).toHaveLength(1);
    await expect(canvas.getByText('of 240 members')).toBeInTheDocument();
    await expect(canvas.queryByText('of 240')).not.toBeInTheDocument();
  },
};

/** The read failed: "Not read" in danger, its reason on the mark, and Retry with its cost. */
export const Failed: Story = {
  args: { view: IMPACT_FAILED },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Retry' })).toHaveAccessibleDescription(COST);
    await expect(canvas.getByRole('button', { name: 'Not read' })).toHaveAccessibleDescription(
      'Your admin role does not allow this.',
    );
    await expect(canvas.getByRole('status')).toHaveTextContent(
      'Your admin role does not allow this.',
    );
  },
};

/** No rules to compare against: the count is withheld with its reason, never 0. */
export const Withheld: Story = {
  args: { view: IMPACT_WITHHELD },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Not stated' })).toBeInTheDocument();
    await expect(canvas.queryByText('of 296 members')).not.toBeInTheDocument();
    await expect(canvas.queryByText('of 240')).not.toBeInTheDocument();
  },
};

/** No Okta tab: the read stands down, keeps its name and size, and the answer says why. */
export const NoTab: Story = {
  args: { unavailableReason: 'No Okta admin tab is open in this window.' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Preview impact' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expect(canvas.getByRole('button', { name: 'Not read' })).toHaveAccessibleDescription(
      'No Okta admin tab is open in this window.',
    );
  },
};

/** A deleted target: struck through, Deleted with its reason on the badge, and never counted. */
export const DeletedTarget: Story = {
  args: { view: IMPACT_DONE, missingGroupIds: [IMPACT_GROUP_B] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Deleted' })).toHaveAccessibleDescription(
      DELETED_REASON,
    );
    await expect(canvas.queryByText('of 56')).not.toBeInTheDocument();
  },
};

/** The 360px floor. */
export const Narrow: Story = {
  args: { view: IMPACT_DONE },
  parameters: { viewport: { value: 'sidepanelCompact' } },
};
