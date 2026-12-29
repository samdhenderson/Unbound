/**
 * @module shared/undoability
 * @description Whether a recorded entry can be undone, and which of its captured values can go
 * back. The History row, the undo confirmation and `hooks/useUndoAction` all read it here.
 *
 * @see docs/selection-verbs.md
 */
import { NOT_UNDOABLE_STATUS, NOT_UNDOABLE_TYPE, type NotUndoableCode } from './reversibility';
import type {
  BulkProfileUserCapture,
  BulkUpdateUserProfileMetadata,
  CapturedAttribute,
  UndoAction,
} from './undoTypes';

/** The verdict on one entry: how much of it can go back, or the code for why none can. */
export type Undoability =
  | { undoable: true; restorable: number; total: number }
  | { undoable: false; code: NotUndoableCode };

/**
 * A captured change that still has its prior state, with the optionality gone.
 * `CapturedAttribute` types `beforeDisplay`/`beforeRaw` as optional because they
 * are absent, not empty, when the capture policy dropped an over-cap value.
 * Narrowing once at the filter keeps a `?? ''` from turning "not captured" into
 * "was empty".
 */
export interface RestorableChange {
  name: string;
  label: string;
  beforeDisplay: string;
  beforeRaw: unknown;
  afterDisplay: string;
}

/**
 * Keep only the changes whose prior state was captured faithfully.
 *
 * @param changes - Every attribute the original write touched.
 * @returns The subset that can be restored, in the original order.
 */
export function restorableChanges(changes: readonly CapturedAttribute[]): RestorableChange[] {
  const restorable: RestorableChange[] = [];
  for (const change of changes) {
    // `restorable` is the contract; the `undefined` check is what proves it to
    // the type system, and guards a hand-written entry that disagrees with itself.
    if (
      !change.restorable ||
      change.beforeDisplay === undefined ||
      change.afterDisplay === undefined
    ) {
      continue;
    }
    restorable.push({
      name: change.name,
      label: change.label,
      beforeDisplay: change.beforeDisplay,
      beforeRaw: change.beforeRaw,
      afterDisplay: change.afterDisplay,
    });
  }
  return restorable;
}

/** The users of a bulk entry whose prior value was captured faithfully. */
export function restorableUsers(
  metadata: BulkUpdateUserProfileMetadata,
): (BulkProfileUserCapture & { beforeRaw: unknown })[] {
  // The `restorable` flag is the contract; the presence check is what proves it
  // to the type system and guards an entry that disagrees with itself.
  return metadata.users.filter(
    (user): user is BulkProfileUserCapture & { beforeRaw: unknown } =>
      user.restorable && 'beforeRaw' in user,
  );
}

/** Can this entry be undone at all, and if not, why? */
export function undoabilityOf(action: UndoAction): Undoability {
  if (action.status !== 'completed') {
    return { undoable: false, code: NOT_UNDOABLE_STATUS[action.status] };
  }

  const metadata = action.metadata;
  if (metadata.type === 'BULK_UPDATE_USER_PROFILE') {
    // A bulk entry counts people where a single-user entry counts attributes:
    // one run, one attribute, a cohort of prior values.
    if (metadata.afterDisplay === undefined) {
      return { undoable: false, code: 'restore-has-no-undo' };
    }
    const restorable = restorableUsers(metadata).length;
    if (restorable === 0) return { undoable: false, code: 'nothing-captured-bulk' };
    return {
      undoable: true,
      restorable,
      total: metadata.users.length + metadata.unconfirmedUserIds.length,
    };
  }

  if (metadata.type === 'UPDATE_RULE_TARGETS') {
    // One rule, put back whole: its previous groups (and name) in one edit.
    return { undoable: true, restorable: 1, total: 1 };
  }

  if (metadata.type === 'UPDATE_RULE_CONDITION') {
    // One rule, put back whole: its previous name, groups and condition. An
    // entry with no previous expression has nothing a restore could write.
    if (metadata.before.expression.trim() === '') {
      return { undoable: false, code: 'no-previous-condition' };
    }
    return { undoable: true, restorable: 1, total: 1 };
  }

  if (metadata.type !== 'UPDATE_USER_PROFILE') {
    return { undoable: false, code: NOT_UNDOABLE_TYPE[metadata.type] };
  }

  const total = metadata.changes.length;
  const restorable = restorableChanges(metadata.changes).length;
  if (restorable === 0) {
    return { undoable: false, code: 'nothing-captured' };
  }

  return { undoable: true, restorable, total };
}
