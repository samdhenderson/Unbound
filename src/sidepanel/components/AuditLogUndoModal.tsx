/**
 * @module sidepanel/components/AuditLogUndoModal
 * @description The confirmation for undoing a recorded profile write or rule edit, and the
 * place a refusal is explained.
 *
 * @remarks
 * - Undo is a forward write. Okta has no rollback, so restoring an attribute issues a new
 *   update that sets the old value. The dialog says so, because the restore can fail, costs a
 *   rate-limit slot, and appears in the history as its own entry rather than erasing the one
 *   it undoes.
 * - A profile edit and a bulk profile run (`BULK_UPDATE_USER_PROFILE`) each get their own
 *   confirm body in `ProfileUndoConfirmBody`. A partial restore is stated as "3 of 5", never
 *   performed quietly.
 * - An entry `undoabilityOf` rules out shows that reason and offers no Restore. The executor
 *   reads the same verdict, so the button never promises a write that would not run.
 * - Drifted body: an attribute is no longer what the original write set, so the undo is
 *   refused. Attribute names only; a drifted value is never rendered.
 * - Failed: a `danger` alert above the confirm body, so the action can be retried without
 *   reopening.
 * - A rule target-group edit (`UPDATE_RULE_TARGETS`) and a rule condition edit
 *   (`UPDATE_RULE_CONDITION`) each get their own confirm body in `RuleUndoConfirmBody`, and a
 *   refusal that points at the rule rather than the user.
 * - Attribute names, labels and values here are tenant PII rendered through React's escaping.
 *   This component logs nothing.
 */
import React, { useState } from 'react';
import { AlertMessage, Badge, Button, Modal } from './shared';
import type { UndoAction } from '../../shared/undoTypes';
import { BulkProfileConfirmBody, ProfileConfirmBody } from './ProfileUndoConfirmBody';
import { RuleConditionConfirmBody, RuleTargetsConfirmBody } from './RuleUndoConfirmBody';
import { NOT_UNDOABLE_TEXT } from '../../shared/reversibility';
import { undoabilityOf } from '../../shared/undoability';

/** Props for {@link AuditLogUndoModal}. */
export interface AuditLogUndoModalProps {
  /** The entry being undone. `null` closes the dialog. */
  action: UndoAction | null;
  /** Called on Cancel, Escape, overlay click, or the header close button. */
  onClose: () => void;
  /** Runs the restoring write. The dialog never calls Okta itself. */
  onConfirm: () => void;
  /** Whether the restoring write is in flight; drives the confirm button's spinner. */
  isUndoing: boolean;
  /**
   * Attributes the executor found changed in Okta since the original write.
   * Present means the undo was **refused**: names only, never values.
   */
  drifted?: readonly string[];
  /** Message from a restore that was attempted and did not succeed. */
  error?: string;
}

/** Where a refused undo sends the admin to look, per kind of entry. */
const DRIFT_HINT = {
  user: 'Open the user in Okta to check the current values.',
  'rule-targets': 'Open the rule to check its current target groups.',
  'rule-condition': 'Open the rule to check its current definition.',
} as const;

/**
 * The refusal body. Named attributes changed in Okta after the original write,
 * so restoring would overwrite whoever changed them.
 */
const DriftedBody: React.FC<{
  attributeNames: readonly string[];
  subject: keyof typeof DRIFT_HINT;
}> = ({ attributeNames, subject }) => (
  <div className="space-y-(--sp-card)">
    <AlertMessage
      message={{
        type: 'warning',
        text:
          subject !== 'user'
            ? 'Nothing was written. This rule is no longer what this edit left.'
            : 'Nothing was written. These attributes are no longer what this edit set.',
      }}
    />

    <ul className="flex flex-wrap gap-(--sp-inline)">
      {attributeNames.map((name) => (
        <li key={name}>
          <Badge variant="warning">{name}</Badge>
        </li>
      ))}
    </ul>

    <p className="text-sm text-pretty text-neutral-700">
      Changed since. Restoring the previous {attributeNames.length === 1 ? 'value' : 'values'} would
      overwrite that.
    </p>
    <p className="text-xs text-pretty text-neutral-600">{DRIFT_HINT[subject]}</p>
  </div>
);

/** What the undo will write back, per kind of entry, or why it can write nothing. */
const ConfirmBody: React.FC<{ action: UndoAction }> = ({ action }) => {
  const verdict = undoabilityOf(action);
  if (!verdict.undoable) {
    return (
      <p className="text-sm text-pretty text-neutral-700">{NOT_UNDOABLE_TEXT[verdict.code].long}</p>
    );
  }
  const { metadata } = action;
  switch (metadata.type) {
    case 'UPDATE_USER_PROFILE':
      return <ProfileConfirmBody metadata={metadata} />;
    case 'BULK_UPDATE_USER_PROFILE':
      return <BulkProfileConfirmBody metadata={metadata} />;
    case 'UPDATE_RULE_TARGETS':
      return <RuleTargetsConfirmBody metadata={metadata} />;
    case 'UPDATE_RULE_CONDITION':
      return <RuleConditionConfirmBody metadata={metadata} />;
    default:
      return null;
  }
};

/** Confirms an undo of a recorded profile write or rule edit, or explains why it was refused. */
const AuditLogUndoModal: React.FC<AuditLogUndoModalProps> = ({
  action,
  onClose,
  onConfirm,
  isUndoing,
  drifted,
  error,
}) => {
  const isDrifted = drifted !== undefined && drifted.length > 0;
  // The shared Modal keeps its body on screen for the exit animation, after `action`
  // is already null, so the last entry is held for it.
  const [shown, setShown] = useState(action);
  if (action !== null && action !== shown) setShown(action);
  const canRestore = shown !== null && !isDrifted && undoabilityOf(shown).undoable;
  const type = shown?.metadata.type;
  const driftSubject =
    type === 'UPDATE_RULE_TARGETS'
      ? 'rule-targets'
      : type === 'UPDATE_RULE_CONDITION'
        ? 'rule-condition'
        : 'user';

  return (
    <Modal
      isOpen={action !== null}
      onClose={onClose}
      title={isDrifted ? 'Undo refused' : 'Restore previous values'}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {canRestore ? 'Cancel' : 'Close'}
          </Button>
          {/* A refusal, or an entry with nothing to put back, has nothing to confirm —
              offering the action here would invite the admin to press past the guard. */}
          {canRestore && (
            <Button variant="primary" loading={isUndoing} onClick={onConfirm}>
              Restore
            </Button>
          )}
        </>
      }
    >
      {isDrifted ? (
        <DriftedBody attributeNames={drifted} subject={driftSubject} />
      ) : (
        <div className="space-y-(--sp-card)">
          {error !== undefined && <AlertMessage message={{ type: 'danger', text: error }} />}
          {shown !== null && <ConfirmBody action={shown} />}
        </div>
      )}
    </Modal>
  );
};

export default AuditLogUndoModal;
