import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import RuleEnvelopeSection from './RuleEnvelopeSection';
import { RULE_CONDITION_FACTS } from '../../../../shared/rules/ruleConditionFacts';
import type { AdminTargetReport } from '../../../selection/verbs/ruleAdminTargets';
import type { Finding } from '../../../../shared/rules/builder/lint';

const KEPT = '00gFAKE00000000KEPT1';
const ADDED = '00gFAKE0000000ADDED1';
const ADMINS = '00gFAKE000000ADMINS1';
const NAMES: Record<string, string> = {
  [KEPT]: 'Engineering – All',
  [ADDED]: 'Engineering Managers',
  [ADMINS]: 'Helpdesk Admins',
};

/** Excluded users, as many as the near-limit story needs. */
const excluded = (count: number) =>
  Array.from({ length: count }, (_, i) => `00uFAKE${String(i + 1).padStart(13, '0')}`);

const noReport: AdminTargetReport = new Map();

/**
 * The builder's cards around the condition: Name, Added to and Except.
 */
const meta = {
  title: 'Components/App screens/Rules/Builder/RuleEnvelopeSection',
  component: RuleEnvelopeSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The rule builder’s cards in reading order: **Name**, the condition (its `children`), ' +
          '**Added to** and **Except**. Each card’s badges sit in its header’s trailing slot. ' +
          '**Name** is the shared `Input` whose hint is the live `n/50` count; its lint findings ' +
          'are the field’s error. **Added to** holds the targets as chips whose state shows the ' +
          'pending change (added, removed with **Put back**, not found), with an `n/100` count, ' +
          'and adds through the group picker; beneath them sit the admin-group preflight’s ' +
          'findings for added targets. **Except** counts the rule’s excluded users, lists them ' +
          'on **Review**, warns from 90 of Okta’s 100, and is marked **Read-only**.\n\n' +
          'Presentational: the draft is `useRuleEnvelope`’s and the preflight ' +
          '`useAdminTargetCheck`’s.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="max-w-[440px] space-y-(--sp-rung) p-(--sp-gutter)">
        <Story />
      </div>
    ),
  ],
  args: {
    isNew: false,
    name: 'Engineering – auto-assign',
    onNameChange: fn(),
    groupIds: [KEPT],
    added: [],
    removed: [],
    nameOf: (id: string) => NAMES[id],
    onAddTarget: fn(),
    onRemoveTarget: fn(),
    searchGroups: fn(async () => [{ id: ADDED, name: 'Engineering Managers', type: 'OKTA_GROUP' }]),
    findings: [],
    adminReport: noReport,
    excludedUserIds: [],
    facts: RULE_CONDITION_FACTS,
  },
  argTypes: {
    isNew: {
      description: 'Whether this is a new rule; its missing name and targets are not flagged here.',
    },
    name: { description: 'The name as the draft holds it.' },
    groupIds: { description: 'The target group ids as the draft holds them.' },
    added: { description: 'Targets the draft adds. Only these are read for admin roles.' },
    removed: { description: 'Targets the draft removes from the rule.' },
    findings: { description: 'The draft’s envelope lint findings (`name-*`, `targets-*`).' },
    adminReport: { description: 'What the admin-group preflight has read so far.' },
    excludedUserIds: {
      description: 'The excluded user ids; `[]` for none; `null` when not loaded.',
    },
    searchGroups: { description: 'Searches the org’s groups. Absent: no picker.' },
  },
} satisfies Meta<typeof RuleEnvelopeSection>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An existing rule as Okta holds it: its name, one target, no exclusions. */
export const ExistingRule: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('textbox', { name: 'Name' })).toHaveValue(
      'Engineering – auto-assign',
    );
    await expect(canvas.getByText('25/50')).toBeInTheDocument();
    await expect(canvas.getByText('1/100')).toBeInTheDocument();
    await expect(canvas.queryByText('Applies to')).not.toBeInTheDocument();
    await expect(
      within(canvas.getByRole('region', { name: 'Except' })).getByText('No one'),
    ).toBeInTheDocument();
  },
};

/** A new rule with nothing in it: Name and Added to are marked **Required**. */
export const NewRuleRequired: Story = {
  args: {
    isNew: true,
    name: '',
    groupIds: [],
    excludedUserIds: [],
    required: { name: true, targets: true },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const name of ['Name', 'Added to']) {
      await expect(
        within(canvas.getByRole('region', { name })).getByText('Required'),
      ).toBeInTheDocument();
    }
  },
};

/** A held target the org's complete group list lacks: its chip's alert mark carries why. */
export const TargetMissing: Story = {
  args: { groupIds: [KEPT, ADDED], missing: new Set([KEPT]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Not found' })).toHaveAccessibleDescription(
      'The org’s complete group list does not hold this group.',
    );
  },
};

/** A new rule, nothing staged: no Except field, and no error for what is still missing. */
export const NewRuleEmpty: Story = {
  args: { isNew: true, name: '', groupIds: [], excludedUserIds: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('0/50')).toBeInTheDocument();
    await expect(canvas.getByText('No target groups.')).toBeInTheDocument();
    await expect(canvas.queryByText('Except')).not.toBeInTheDocument();
  },
};

/** A name over Okta’s 50 characters: the counter turns and the lint is the field’s error. */
export const NameTooLong: Story = {
  args: {
    name: 'Engineering – auto-assign every full-time engineer by department',
    findings: [
      { code: 'name-too-long', severity: 'danger', span: null, data: { length: 64, limit: 50 } },
    ] satisfies Finding[],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription(
      'The rule name is 64 characters. Okta allows at most 50.',
    );
  },
};

/** A target staged for removal: its chip is struck, and **Put back** undoes it. */
export const TargetRemoved: Story = {
  args: { groupIds: [ADDED], removed: [KEPT] },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Put back Engineering – All' }));
    await expect(args.onAddTarget).toHaveBeenCalledWith({ id: KEPT });
  },
};

/** The preflight found an added group holding admin roles: blocked, with a remove fix. */
export const AdminTargetBlocked: Story = {
  args: {
    groupIds: [KEPT, ADMINS],
    added: [ADMINS],
    adminReport: new Map([[ADMINS, { kind: 'admin', roles: ['Help Desk Administrator'] }]]),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Roles read: Help Desk Administrator')).toBeInTheDocument();
    await userEvent.click(
      canvas.getByRole('button', { name: 'Remove Helpdesk Admins from the target groups' }),
    );
    await expect(args.onRemoveTarget).toHaveBeenCalledWith(ADMINS);
  },
};

/** Okta refused the roles read (403): the added group is stated as not checked. */
export const AdminNotChecked: Story = {
  args: {
    groupIds: [KEPT, ADDED],
    added: [ADDED],
    adminReport: new Map([[ADDED, { kind: 'not-checked', reason: 'forbidden' }]]),
  },
};

/** Near Okta’s exclusion limit: the count warns, and **Review** lists the users. */
export const ExclusionsNearLimit: Story = {
  args: { excludedUserIds: excluded(94) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText('94 of the 100 excluded users Okta allows on one rule.'),
    ).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Review' }));
    await expect(canvas.getByRole('list', { name: 'Excluded users' })).toBeInTheDocument();
  },
};

/** Exclusions that were not read: stated as not loaded, never as no one. */
export const ExclusionsNotLoaded: Story = {
  args: { excludedUserIds: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Except')).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Not loaded' })).toHaveAccessibleDescription(
      'This view did not read the rule’s excluded users.',
    );
    await expect(canvas.queryByText('No one')).not.toBeInTheDocument();
  },
};

/** No Okta tab: the picker is omitted, without a line of its own. */
export const Disconnected: Story = {
  args: { searchGroups: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText(/No Okta tab/)).not.toBeInTheDocument();
    await expect(canvas.queryByRole('combobox')).not.toBeInTheDocument();
  },
};
