import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import RuleActionBar from './RuleActionBar';
import type { FormattedRule } from '../../../shared/types';

const rule = (over: Partial<FormattedRule> = {}): FormattedRule => ({
  id: '00rFAKE0000000000001',
  name: 'Engineering – Auto-assign by department',
  status: 'ACTIVE',
  condition: 'user.department == "Engineering"',
  conditionExpression: 'user.department == "Engineering"',
  groupIds: ['00g1a2b3c4d5e6f7g8h9', '00g9z8y7x6w5v4u3t2s1'],
  groupNames: ['Engineering – All', 'Slack – Eng Channel'],
  userAttributes: ['department'],
  created: '2024-01-15T09:00:00.000Z',
  lastUpdated: '2026-06-01T14:30:00.000Z',
  ...over,
});

/** The rule-detail rung's action strip: the builder's way in, then the lifecycle verb. */
const meta = {
  title: 'Components/App screens/Rules/RuleActionBar',
  component: RuleActionBar,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'Every verb whose object is the whole rule. The row leads with the way into the ' +
          'condition builder, the `primary`: **Edit condition** where a changed condition can ' +
          'be saved, **Draft condition** where it cannot, **Resume draft** while a draft is ' +
          'held.\n\n' +
          'The lifecycle verb follows it on the row, with no sentence beside it: Activate and ' +
          'Deactivate undo each other, and the confirm carries the consequence. A Broken rule ' +
          'has neither, because Okta neither ' +
          'activates nor deactivates an `INVALID` rule. The page’s reads (impact, the user ' +
          'check) are cards with their own buttons.',
      },
    },
  },
  args: {
    rule: rule(),
    onEditCondition: fn(),
    tierOpen: false,
    onTierOpenChange: fn(),
    isLifecycleLoading: false,
    onRequestActivate: fn(),
    onRequestDeactivate: fn(),
    // Nothing scrolls in a story, so the strip renders at its resting geometry.
    sticky: false,
  },
  argTypes: {
    rule: { description: 'The rule every verb in the strip acts on.' },
    onEditCondition: { description: 'Opens the condition builder on this rule.' },
    hasConditionDraft: { description: 'Whether a draft of this condition is held.' },
    tierOpen: { description: 'Whether the disclosure tier is showing. Owned by the tab.' },
    onTierOpenChange: { description: 'Called with the tier’s next open state.' },
    isLifecycleLoading: { description: 'True while a confirmed lifecycle write is in flight.' },
    sticky: { description: 'Pin the strip below the header.' },
  },
} satisfies Meta<typeof RuleActionBar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The row: the builder's way in, `primary`, then Deactivate, with no **More**. */
export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    // The checked-in facts mark the in-place condition change unverified, so it drafts.
    await userEvent.click(canvas.getByRole('button', { name: 'Draft condition' }));
    await expect(args.onEditCondition).toHaveBeenCalledTimes(1);
    await expect(canvas.getByRole('button', { name: 'Deactivate rule' })).toBeVisible();
    await expect(canvas.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
    // Reads are cards on the page now, not strip verbs.
    await expect(canvas.queryByRole('button', { name: 'Check user' })).not.toBeInTheDocument();
    await expect(canvas.queryByRole('button', { name: 'Preview impact' })).not.toBeInTheDocument();
  },
};

/** A draft of this condition is held: the verb resumes it. */
export const DraftHeld: Story = {
  args: { hasConditionDraft: true },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole('button', { name: 'Resume draft' }),
    ).toBeInTheDocument();
  },
};

/** An ACTIVE rule: Deactivate stands alone on the row. */
export const Active: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Deactivate rule' }));
    await expect(args.onRequestDeactivate).toHaveBeenCalledTimes(1);
    await expect(canvas.queryByRole('button', { name: 'Activate rule' })).not.toBeInTheDocument();
  },
};

/** An INACTIVE rule: the row offers activation instead. */
export const Inactive: Story = {
  args: { rule: rule({ status: 'INACTIVE' }) },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Activate rule' }));
    await expect(args.onRequestActivate).toHaveBeenCalledTimes(1);
  },
};

/** A Broken rule: Okta neither activates nor deactivates it, so there is no lifecycle verb. */
export const BrokenRule: Story = {
  args: { rule: rule({ status: 'INVALID' }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Draft condition' })).toBeInTheDocument();
    await expect(
      canvas.queryByRole('button', { name: /Activate rule|Deactivate rule/ }),
    ).toBeNull();
    await expect(canvas.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
  },
};

/** A lifecycle write is in flight: the verb spins. */
export const LifecycleRunning: Story = {
  args: { isLifecycleLoading: true },
};

/** The 360px floor: both verbs still on the row. */
export const Narrow: Story = {
  parameters: { viewport: { value: 'sidepanelCompact' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Deactivate rule' })).toBeVisible();
  },
};
