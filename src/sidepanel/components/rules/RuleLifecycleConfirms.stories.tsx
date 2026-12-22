import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import RuleLifecycleConfirms from './RuleLifecycleConfirms';
import { ruleImpactQuote } from './ruleImpactQuote';
import type { FormattedRule } from '../../../shared/types';
import {
  IMPACT_DONE,
  IMPACT_FAILED,
  IMPACT_GROUP_A,
  IMPACT_GROUP_B,
  IMPACT_IDLE,
  IMPACT_RUNNING,
  IMPACT_WITHHELD,
} from './ruleImpactFixtures';

const rule = (over: Partial<FormattedRule> = {}): FormattedRule => ({
  id: '00rFAKE0000000000001',
  name: 'Engineering – Auto-assign by department',
  status: 'ACTIVE',
  condition: 'user.department == "Engineering"',
  conditionExpression: 'user.department == "Engineering"',
  groupIds: [IMPACT_GROUP_A, IMPACT_GROUP_B],
  groupNames: ['Engineering – All', 'Slack – Eng Channel'],
  userAttributes: ['department'],
  created: '2024-01-15T09:00:00.000Z',
  lastUpdated: '2026-06-01T14:30:00.000Z',
  ...over,
});

/** The confirms behind the rule strip's lifecycle verb. */
const meta = {
  title: 'Components/App screens/Rules/RuleLifecycleConfirms',
  component: RuleLifecycleConfirms,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'What activating or deactivating does, as label and value rows, stating only what ' +
          'Okta documents. Deactivate names who this rule alone holds first: its row carries ' +
          'the page’s impact read, and **Deactivate rule** waits only while that read has never ' +
          'run or is running. A failed or impossible read states what is unknown and never ' +
          'blocks. What happens to those members is withheld with its reason.',
      },
    },
  },
  args: {
    rule: rule(),
    isConfirmingActivate: false,
    onCancelActivate: fn(),
    onConfirmActivate: fn(),
    isConfirmingDeactivate: false,
    onCancelDeactivate: fn(),
    onConfirmDeactivate: fn(),
    impact: IMPACT_IDLE,
    impactQuote: ruleImpactQuote(2),
    onReadImpact: fn(),
    onCancelImpact: fn(),
  },
} satisfies Meta<typeof RuleLifecycleConfirms>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Activate: what it adds, to which groups, and that edits lock. */
export const Activate: Story = {
  args: { rule: rule({ status: 'INACTIVE' }), isConfirmingActivate: true },
  play: async ({ canvasElement, args }) => {
    const dialog = within(within(canvasElement.ownerDocument.body).getByRole('dialog'));
    await expect(dialog.getByText('Every user the condition matches')).toBeInTheDocument();
    await expect(dialog.getByText('Slack – Eng Channel')).toBeInTheDocument();
    await expect(dialog.getByText('Condition edits')).toBeInTheDocument();
    await expect(dialog.getByText('Locked while active')).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: 'Activate' }));
    await expect(args.onConfirmActivate).toHaveBeenCalledTimes(1);
  },
};

/** Deactivate before the impact is read: "Not read" beside the read, and Deactivate waits. */
export const DeactivateUnread: Story = {
  args: { isConfirmingDeactivate: true },
  play: async ({ canvasElement, args }) => {
    const dialog = within(within(canvasElement.ownerDocument.body).getByRole('dialog'));
    await expect(dialog.getByText('Not read')).toBeInTheDocument();
    const deactivate = dialog.getByRole('button', { name: 'Deactivate rule' });
    await expect(deactivate).toHaveAttribute('aria-disabled', 'true');
    await expect(deactivate).toHaveAccessibleDescription('Read who this rule alone holds first.');
    await userEvent.click(deactivate);
    await expect(args.onConfirmDeactivate).not.toHaveBeenCalled();
    await userEvent.click(dialog.getByRole('button', { name: 'Preview impact' }));
    await expect(args.onReadImpact).toHaveBeenCalledTimes(1);
  },
};

/** Deactivate while the impact reads: Cancel in the row, Deactivate still waits. */
export const DeactivateReading: Story = {
  args: { isConfirmingDeactivate: true, impact: IMPACT_RUNNING },
};

/** Deactivate once read: the count in the row, and the write offered. */
export const DeactivateRead: Story = {
  args: { isConfirmingDeactivate: true, impact: IMPACT_DONE },
  play: async ({ canvasElement, args }) => {
    const dialog = within(within(canvasElement.ownerDocument.body).getByRole('dialog'));
    await expect(dialog.getByText('Held only by this rule')).toBeInTheDocument();
    await expect(dialog.getByText('38')).toBeInTheDocument();
    // Okta documents nothing about existing members, so the row under the count withholds it.
    await expect(dialog.getByText('What happens to them')).toBeInTheDocument();
    await expect(dialog.getByRole('button', { name: 'Not stated' })).toHaveAccessibleDescription(
      'Okta doesn’t document what deactivating does to existing members.',
    );
    await expect(dialog.getByText('Condition edits')).toBeInTheDocument();
    await expect(dialog.queryByText(/lose access|removed from|stay/i)).not.toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: 'Deactivate rule' }));
    await expect(args.onConfirmDeactivate).toHaveBeenCalledTimes(1);
  },
};

/** The read failed: "Not read" with its reason and Retry, and Deactivate is not blocked. */
export const DeactivateReadFailed: Story = {
  args: { isConfirmingDeactivate: true, impact: IMPACT_FAILED },
  play: async ({ canvasElement, args }) => {
    const dialog = within(within(canvasElement.ownerDocument.body).getByRole('dialog'));
    await expect(dialog.getByRole('button', { name: 'Not read' })).toHaveAccessibleDescription(
      'Your admin role does not allow this.',
    );
    await expect(dialog.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: 'Deactivate rule' }));
    await expect(args.onConfirmDeactivate).toHaveBeenCalledTimes(1);
  },
};

/** No rules to compare against: "Not stated" with its reason, and Deactivate is offered. */
export const DeactivateWithheld: Story = {
  args: { isConfirmingDeactivate: true, impact: IMPACT_WITHHELD },
  play: async ({ canvasElement, args }) => {
    const dialog = within(within(canvasElement.ownerDocument.body).getByRole('dialog'));
    await expect(dialog.getAllByRole('button', { name: 'Not stated' })).toHaveLength(2);
    await userEvent.click(dialog.getByRole('button', { name: 'Deactivate rule' }));
    await expect(args.onConfirmDeactivate).toHaveBeenCalledTimes(1);
  },
};

/** No Okta tab: nothing can be read or written, and both say why. */
export const DeactivateNoTab: Story = {
  args: {
    isConfirmingDeactivate: true,
    impactUnavailableReason: 'No Okta admin tab is open in this window.',
    writeUnavailableReason: 'No Okta admin tab is open in this window.',
  },
  play: async ({ canvasElement, args }) => {
    const dialog = within(within(canvasElement.ownerDocument.body).getByRole('dialog'));
    await expect(dialog.getByRole('button', { name: 'Not read' })).toHaveAccessibleDescription(
      'No Okta admin tab is open in this window.',
    );
    await expect(dialog.queryByRole('button', { name: 'Preview impact' })).toBeNull();
    const deactivate = dialog.getByRole('button', { name: 'Deactivate rule' });
    await expect(deactivate).toHaveAccessibleDescription(
      'No Okta admin tab is open in this window.',
    );
    await userEvent.click(deactivate);
    await expect(args.onConfirmDeactivate).not.toHaveBeenCalled();
  },
};

/** A rule with no target group: no count to read, and Deactivate is offered. */
export const DeactivateNoTargets: Story = {
  args: { isConfirmingDeactivate: true, rule: rule({ groupIds: [], groupNames: [] }) },
  play: async ({ canvasElement, args }) => {
    const dialog = within(within(canvasElement.ownerDocument.body).getByRole('dialog'));
    await expect(dialog.queryByText('Held only by this rule')).toBeNull();
    await userEvent.click(dialog.getByRole('button', { name: 'Deactivate rule' }));
    await expect(args.onConfirmDeactivate).toHaveBeenCalledTimes(1);
  },
};
