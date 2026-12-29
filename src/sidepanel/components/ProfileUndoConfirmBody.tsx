/**
 * @module sidepanel/components/ProfileUndoConfirmBody
 * @description The two profile confirm bodies of `AuditLogUndoModal`: what an undo of one user's
 * profile edit ({@link ProfileConfirmBody}) or of a bulk profile run
 * ({@link BulkProfileConfirmBody}) will write back.
 *
 * @remarks
 * - A bulk entry holds user ids and no names (`docs/security.md`), so its values are grouped and
 *   counted rather than listed per person.
 * - Everyone the undo leaves alone is counted with the reason, so the numbers add up to the entry.
 * - Attribute labels and values are tenant PII rendered through React's escaping. Nothing here
 *   logs.
 */
import React from 'react';
import type {
  BulkUpdateUserProfileMetadata,
  CaptureOmission,
  CapturedAttribute,
  UpdateUserProfileMetadata,
} from '../../shared/undoTypes';
import { restorableUsers } from '../../shared/undoability';
import { pluralNoun, pluralize } from '../../shared/utils/plural';
import { toDisplay } from './users/profileAttributes';

/** Why a captured attribute has no prior value to put back, in the admin's words. */
const OMISSION_REASON: Record<CaptureOmission, string> = {
  'too-large': 'Previous value was not captured (too large)',
  'too-many': 'Previous value was not captured (too many attributes changed at once)',
  'new-too-large': 'Neither value was kept (the new value is too large)',
};

/**
 * Fallback for an unrestorable change with no `omitted` code. Only reachable
 * from a history entry written by an older build.
 */
const OMISSION_FALLBACK = 'Previous value was not captured';

/** A value that may legitimately be the empty string, rendered so you can tell. */
const Value: React.FC<{ text: string; muted?: boolean }> = ({ text, muted = false }) =>
  text === '' ? (
    <em className="text-neutral-500">empty</em>
  ) : (
    <span className={muted ? 'text-neutral-600 line-through' : 'text-neutral-900'}>{text}</span>
  );

/** The value being replaced, then the one going back. */
const RestoredValue: React.FC<{ from: string; to: string }> = ({ from, to }) => (
  <p className="text-sm text-pretty break-words">
    <Value text={from} muted />
    <span aria-hidden="true"> → </span>
    <span className="sr-only"> will be restored to </span>
    <Value text={to} />
  </p>
);

/** One `after → before` line for an attribute that will be put back. */
const RestoreRow: React.FC<{ change: CapturedAttribute }> = ({ change }) => (
  <li>
    <p className="text-xs font-medium text-neutral-700">{change.label}</p>
    <RestoredValue from={change.afterDisplay ?? ''} to={change.beforeDisplay ?? ''} />
  </li>
);

/** The reminder that a restore is a write of its own. */
const NewWriteNote: React.FC = () => (
  <p className="text-xs text-pretty text-neutral-600">
    Okta has no rollback. This is a new write, logged in this history and linked to the original.
  </p>
);

/** One line for an attribute whose prior value was never captured. */
const SkippedRow: React.FC<{ change: CapturedAttribute }> = ({ change }) => (
  <li className="flex items-start justify-between gap-2">
    <span className="text-xs font-medium text-neutral-700">{change.label}</span>
    <span className="text-right text-xs text-neutral-600">
      {change.omitted ? OMISSION_REASON[change.omitted] : OMISSION_FALLBACK}
    </span>
  </li>
);

/** Props for {@link ProfileConfirmBody}. */
export interface ProfileConfirmBodyProps {
  /** The profile edit being undone. */
  metadata: UpdateUserProfileMetadata;
}

/**
 * The confirm body for one user's profile edit: what will be restored, what cannot be, and the reminder that
 * this is a write of its own.
 */
export const ProfileConfirmBody: React.FC<ProfileConfirmBodyProps> = ({
  metadata: { changes },
}) => {
  const restorable = changes.filter((change) => change.restorable);
  const skipped = changes.filter((change) => !change.restorable);

  return (
    <div className="space-y-(--sp-card)">
      <p className="text-sm text-pretty text-neutral-700">
        {restorable.length === changes.length
          ? `The previous value of ${restorable.length} ${pluralNoun(restorable.length, 'attribute')} will be written back to Okta.`
          : `${restorable.length} of ${changes.length} attributes can be restored.`}
      </p>

      <ul className="space-y-2">
        {restorable.map((change) => (
          <RestoreRow key={change.name} change={change} />
        ))}
      </ul>

      {skipped.length > 0 && (
        <div className="space-y-2 border-t border-neutral-200 pt-3">
          <p className="text-xs font-semibold text-neutral-700">
            Left unchanged ({skipped.length})
          </p>
          <ul className="space-y-1">
            {skipped.map((change) => (
              <SkippedRow key={change.name} change={change} />
            ))}
          </ul>
        </div>
      )}

      <NewWriteNote />
    </div>
  );
};

/** Props for {@link BulkProfileConfirmBody}. */
export interface BulkProfileConfirmBodyProps {
  /** The bulk run being undone. */
  metadata: BulkUpdateUserProfileMetadata;
}

/** Count items under a string key, most frequent first. */
function countBy<T>(items: readonly T[], keyOf: (item: T) => string): [string, number][] {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(keyOf(item), (counts.get(keyOf(item)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

/**
 * The confirm body for a bulk profile run: the attribute, how many people get
 * their previous value back, which values those are, and who is left alone.
 */
export const BulkProfileConfirmBody: React.FC<BulkProfileConfirmBodyProps> = ({ metadata }) => {
  const restorable = restorableUsers(metadata);
  const unconfirmed = metadata.unconfirmedUserIds.length;
  const total = metadata.users.length + unconfirmed;
  const restorableIds = new Set(restorable.map((user) => user.userId));
  const uncaptured = countBy(
    metadata.users.filter((user) => !restorableIds.has(user.userId)),
    (user) => (user.omitted ? OMISSION_REASON[user.omitted] : OMISSION_FALLBACK),
  );
  const skipped: [string, number][] =
    unconfirmed > 0
      ? [...uncaptured, ['Okta never confirmed the original change', unconfirmed]]
      : uncaptured;

  return (
    <div className="space-y-(--sp-card)">
      <p className="text-sm text-pretty text-neutral-700">
        {metadata.attributeLabel} will be set back to its previous value on{' '}
        {restorable.length === total
          ? pluralize(total, 'user')
          : `${restorable.length} of ${pluralize(total, 'user')}`}
        .
      </p>

      <ul className="space-y-2">
        {countBy(restorable, (user) => toDisplay(user.beforeRaw)).map(([before, count]) => (
          <li key={before}>
            <p className="text-xs font-medium text-neutral-700">{pluralize(count, 'user')}</p>
            <RestoredValue from={metadata.afterDisplay ?? ''} to={before} />
          </li>
        ))}
      </ul>

      {skipped.length > 0 && (
        <div className="space-y-2 border-t border-neutral-200 pt-3">
          <p className="text-xs font-semibold text-neutral-700">
            Left unchanged ({total - restorable.length})
          </p>
          <ul className="space-y-1">
            {skipped.map(([reason, count]) => (
              <li key={reason} className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-neutral-700">
                  {pluralize(count, 'user')}
                </span>
                <span className="text-right text-xs text-neutral-600">{reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <NewWriteNote />
    </div>
  );
};
