import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import AuditLogUndoModal from './AuditLogUndoModal';
import type { BulkProfileUserCapture, CapturedAttribute, UndoAction } from '../../shared/undoTypes';

const captured = (name: string, before: string, after: string): CapturedAttribute => ({
  name,
  label: name,
  beforeDisplay: before,
  beforeRaw: before,
  afterDisplay: after,
  restorable: true,
});

/** An attribute the capture policy dropped rather than truncated: no prior value at all. */
const omitted = (
  name: string,
  after: string,
  reason: CapturedAttribute['omitted'],
): CapturedAttribute => ({
  name,
  label: name,
  afterDisplay: after,
  restorable: false,
  omitted: reason,
});

/** Build a profile-write entry around a set of captured changes. */
const entry = (changes: CapturedAttribute[]): UndoAction => ({
  id: 'action_profile',
  type: 'UPDATE_USER_PROFILE',
  timestamp: Date.now() - 5 * 60 * 1000,
  description: 'Updated department, title on Ada Lovelace',
  status: 'completed',
  metadata: {
    type: 'UPDATE_USER_PROFILE',
    userId: '00uFAKE0000000000001',
    userLogin: 'user@example.com',
    userName: 'Ada Lovelace',
    changes,
  },
});

/** Everything captured: a clean, whole restore. */
const fullyRestorable = entry([
  captured('department', 'Platform', 'Engineering'),
  captured('title', 'Intern', 'Engineer'),
]);

/** Three of five — the partial restore, announced rather than performed quietly. */
const partiallyRestorable = entry([
  captured('department', 'Platform', 'Engineering'),
  omitted('bio', 'A long biography that exceeded the capture cap', 'too-large'),
  captured('title', 'Intern', 'Engineer'),
  omitted('notes', 'Another long note', 'too-many'),
  captured('city', '', 'Berlin'),
]);

/** A bulk run: one attribute set to one value, over users who held different ones before. */
const bulkEntry = (
  users: BulkProfileUserCapture[],
  unconfirmedUserIds: string[] = [],
): UndoAction => ({
  id: 'action_bulk_profile',
  type: 'BULK_UPDATE_USER_PROFILE',
  timestamp: Date.now() - 5 * 60 * 1000,
  description: `Set Department on ${users.length} users`,
  status: 'completed',
  metadata: {
    type: 'BULK_UPDATE_USER_PROFILE',
    attributeName: 'department',
    attributeLabel: 'Department',
    afterDisplay: 'Engineering',
    users,
    unconfirmedUserIds,
  },
});

/** One user of a bulk run whose previous value was kept; `null` is an attribute that was unset. */
const bulkUser = (index: number, before: string | null): BulkProfileUserCapture => ({
  userId: `00uFAKEbulk${index}`,
  beforeRaw: before,
  restorable: true,
});

/** One user of a bulk run whose previous value was over the capture cap. */
const bulkOmitted = (index: number): BulkProfileUserCapture => ({
  userId: `00uFAKEbulk${index}`,
  restorable: false,
  omitted: 'too-large',
});

const bulkRestorable = bulkEntry([
  bulkUser(1, 'Platform'),
  bulkUser(2, 'Sales'),
  bulkUser(3, 'Platform'),
  bulkUser(4, null),
  bulkUser(5, 'Platform'),
]);

/** A rule target-group edit that added one group and renamed the rule. */
const ruleTargetsEdit: UndoAction = {
  id: 'action_rule_targets',
  type: 'UPDATE_RULE_TARGETS',
  timestamp: Date.now() - 5 * 60 * 1000,
  description: 'Renamed rule Engineers to Engineering — all and edited its target groups',
  status: 'completed',
  metadata: {
    type: 'UPDATE_RULE_TARGETS',
    ruleId: '0prFAKE0000000000001',
    before: { groupIds: ['00gFAKE0000000000001'], name: 'Engineers' },
    after: {
      groupIds: ['00gFAKE0000000000001', '00gFAKE0000000000002'],
      name: 'Engineering — all',
    },
  },
};

/** A rule condition edit whose expression and name both changed. */
const ruleConditionEdit: UndoAction = {
  id: 'action_rule_condition',
  type: 'UPDATE_RULE_CONDITION',
  timestamp: Date.now() - 5 * 60 * 1000,
  description: 'Edited the condition of rule Engineers',
  status: 'completed',
  metadata: {
    type: 'UPDATE_RULE_CONDITION',
    ruleId: '0prFAKE0000000000001',
    ruleName: 'Engineering — all',
    before: {
      name: 'Engineers',
      groupIds: ['00gFAKE0000000000001'],
      expression: 'user.department=="Engineering"',
    },
    after: {
      name: 'Engineering — all',
      groupIds: ['00gFAKE0000000000001'],
      expression: 'user.department=="Engineering" OR user.title=="Engineer"',
    },
  },
};

/** The dialog that confirms — or refuses — an undo of a recorded profile write. */
const meta = {
  title: 'Components/App screens/History/Undo/AuditLogUndoModal',
  component: AuditLogUndoModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The confirmation for undoing a recorded profile write, and the place a refusal is ' +
          'explained. Undo here is a forward write — Okta has no rollback, so restoring an ' +
          'attribute issues a new update that happens to set the old value, and the dialog ' +
          'says so.\n\n' +
          'The confirm body lists every attribute `after → before`, naming any whose prior ' +
          'value was never captured. A bulk run states its attribute, how many people go back, ' +
          'and each previous value with its count. An entry with nothing to restore says why and ' +
          'has no confirm button. The `drifted` body is a refusal with no confirm button, ' +
          'and shows attribute names only, never values.',
      },
    },
  },
  args: {
    action: fullyRestorable,
    onClose: fn(),
    onConfirm: fn(),
    isUndoing: false,
  },
  argTypes: {
    action: { description: 'The entry being undone. `null` closes the dialog.' },
    onClose: {
      description: 'Called on Cancel, Escape, overlay click, or the header close button.',
    },
    onConfirm: { description: 'Runs the restoring write. The dialog never calls Okta itself.' },
    isUndoing: {
      description: 'Whether the restoring write is in flight; drives the confirm spinner.',
    },
    drifted: {
      description: 'Attributes changed in Okta since the original write; present means refused.',
    },
    error: { description: 'Message from a restore that was attempted and did not succeed.' },
  },
} satisfies Meta<typeof AuditLogUndoModal>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Everything can be put back: two attributes, each `after → before`. Restore confirms. */
export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await expect(canvas.getByRole('dialog', { name: 'Restore previous values' })).toBeVisible();

    await userEvent.click(canvas.getByRole('button', { name: 'Restore' }));
    await expect(args.onConfirm).toHaveBeenCalledTimes(1);
  },
};

/** Cancel leaves the write unmade: the dialog closes and nothing is confirmed. */
export const CancelMakesNoWrite: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }));
    await expect(args.onClose).toHaveBeenCalledTimes(1);
    await expect(args.onConfirm).not.toHaveBeenCalled();
  },
};

/** Three of five: the two the capture policy dropped are named, with why. */
export const PartialRestore: Story = {
  args: { action: partiallyRestorable },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await expect(canvas.getByText('3 of 5 attributes can be restored.')).toBeVisible();
    await expect(canvas.getByText('Previous value was not captured (too large)')).toBeVisible();
    await expect(
      canvas.getByText('Previous value was not captured (too many attributes changed at once)'),
    ).toBeVisible();
  },
};

/** A genuinely empty prior value reads as empty, never as blank space. */
export const RestoringToEmpty: Story = {
  args: { action: entry([captured('city', '', 'Berlin')]) },
};

/** The refusal: attributes changed in Okta since the write. No confirm button, no values. */
export const Drifted: Story = {
  args: { drifted: ['department', 'title'] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await expect(canvas.getByRole('dialog', { name: 'Undo refused' })).toBeVisible();
    await expect(canvas.queryByRole('button', { name: 'Restore' })).toBeNull();
    await expect(canvas.getByRole('button', { name: 'Close' })).toBeVisible();
    // Names only: no captured or current value is rendered.
    await expect(canvas.queryByText(/Platform/)).toBeNull();
    await expect(canvas.queryByText(/Engineering/)).toBeNull();
  },
};

/** The restoring write is in flight; the confirm button carries its own spinner. */
export const Undoing: Story = {
  args: { isUndoing: true },
};

/** A restore that was attempted and rejected, retryable without reopening. */
export const ErrorState: Story = {
  args: { error: 'Okta rejected the profile update.' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await expect(canvas.getByRole('alert')).toHaveTextContent('Okta rejected the profile update.');
    await expect(canvas.getByRole('button', { name: 'Restore' })).toBeVisible();
  },
};

/** `action: null` — the shared `Modal` renders nothing at all. */
export const Closed: Story = {
  args: { action: null },
};

/** The 360px floor, where an attribute's `after → before` pair has to wrap. */
export const Compact: Story = {
  args: { action: partiallyRestorable },
  parameters: { viewport: { value: 'sidepanelCompact' } },
};

/** A rule target-group edit: the count going back, what that removes, and the previous name. */
export const RuleTargets: Story = {
  args: { action: ruleTargetsEdit },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await expect(
      canvas.getByText(
        'Engineering — all will be set back to the 1 target group it had before this edit, which removes 1 target group.',
      ),
    ).toBeVisible();
    await expect(canvas.getByText('Its name will be set back to Engineers.')).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Restore' })).toBeVisible();
  },
};

/** A rule target-group undo refused: the rule changed after the edit. */
export const RuleTargetsDrifted: Story = {
  args: { action: ruleTargetsEdit, drifted: ['Target groups'] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await expect(canvas.getByRole('dialog', { name: 'Undo refused' })).toBeVisible();
    await expect(
      canvas.getByText('Nothing was written. This rule is no longer what this edit left.'),
    ).toBeVisible();
    await expect(canvas.queryByRole('button', { name: 'Restore' })).toBeNull();
  },
};

/** A rule condition edit going back: the condition this edit set, and the one restored. */
export const RuleCondition: Story = {
  args: { action: ruleConditionEdit },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await expect(
      canvas.getByText(
        'Engineering — all will be set back to the definition it had before this edit.',
      ),
    ).toBeVisible();
    await expect(canvas.getByText('Condition — Will be restored')).toBeVisible();
    await expect(canvas.getByText('user.department=="Engineering"')).toBeVisible();
    // The membership consequence rides on a pending Okta fact: named as absent, never guessed.
    await expect(canvas.getByText(/Who leaves the rule’s groups: not stated\./)).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Restore' })).toBeVisible();
  },
};

/** A rule condition undo refused: the rule changed after the edit. */
export const RuleConditionDrifted: Story = {
  args: { action: ruleConditionEdit, drifted: ['Condition'] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await expect(canvas.getByRole('dialog', { name: 'Undo refused' })).toBeVisible();
    await expect(canvas.getByText('Open the rule to check its current definition.')).toBeVisible();
    await expect(canvas.queryByRole('button', { name: 'Restore' })).toBeNull();
  },
};

/** A bulk run going back: the attribute, how many people, and each previous value with its count. */
export const BulkProfile: Story = {
  args: { action: bulkRestorable },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await expect(
      canvas.getByText('Department will be set back to its previous value on 5 users.'),
    ).toBeVisible();
    const rows = canvas.getAllByRole('listitem').map((row) => row.textContent);
    await expect(rows).toEqual([
      '3 usersEngineering →  will be restored to Platform',
      '1 userEngineering →  will be restored to Sales',
      '1 userEngineering →  will be restored to empty',
    ]);
    await expect(canvas.queryByText(/Left unchanged/)).toBeNull();
    await expect(canvas.queryByText(/nothing to restore/)).toBeNull();

    await userEvent.click(canvas.getByRole('button', { name: 'Restore' }));
    await expect(args.onConfirm).toHaveBeenCalledTimes(1);
  },
};

/** A bulk run that can only partly go back: who is left alone is counted, with why. */
export const BulkProfilePartial: Story = {
  args: {
    action: bulkEntry(
      [bulkUser(1, 'Platform'), bulkUser(2, 'Sales'), bulkOmitted(3)],
      ['00uFAKEbulk4', '00uFAKEbulk5'],
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await expect(
      canvas.getByText('Department will be set back to its previous value on 2 of 5 users.'),
    ).toBeVisible();
    await expect(canvas.getByText('Left unchanged (3)')).toBeVisible();
    const rows = canvas.getAllByRole('listitem').map((row) => row.textContent);
    await expect(rows.slice(2)).toEqual([
      '1 userPrevious value was not captured (too large)',
      '2 usersOkta never confirmed the original change',
    ]);
    await expect(canvas.getByRole('button', { name: 'Restore' })).toBeVisible();
  },
};

/** A bulk run with no previous value kept: the reason, and no Restore to press. */
export const BulkProfileNothingCaptured: Story = {
  args: { action: bulkEntry([bulkOmitted(1), bulkOmitted(2)]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await expect(
      canvas.getByText(
        'No previous values were captured for this run, so there is nothing to restore.',
      ),
    ).toBeVisible();
    await expect(canvas.queryByRole('button', { name: 'Restore' })).toBeNull();
    await expect(canvas.getByRole('button', { name: 'Close' })).toBeVisible();
  },
};

/** A single-user edit with no previous value kept offers no Restore either. */
export const NothingCaptured: Story = {
  args: { action: entry([omitted('bio', 'A long biography', 'too-large')]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body);
    await expect(
      canvas.getByText(
        'No previous values were captured for this edit, so there is nothing to restore.',
      ),
    ).toBeVisible();
    await expect(canvas.queryByRole('button', { name: 'Restore' })).toBeNull();
  },
};
