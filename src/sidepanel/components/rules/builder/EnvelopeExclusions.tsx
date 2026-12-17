/**
 * @module sidepanel/components/rules/builder/EnvelopeExclusions
 * @description The **Except** card: how many users the rule excludes
 * (`conditions.people.users.exclude` on the rule as Okta holds it), a **Review** toggle that lists
 * them, and a warning once the count nears Okta's per-rule limit.
 *
 * @remarks
 * - Read-only: exclusions are edited in Okta, not here. The header's **Read-only** badge says it,
 *   with the reason reachable.
 * - A user is named only from data the panel already holds (the user open in the Okta tab).
 *   Every other row is its id, which still opens the user.
 * - A list that was not loaded says so. It never reads as "no one".
 *
 * @see docs/rule-builder.md
 */
import React, { useId, useState } from 'react';
import { Badge, Button, DetailSection, EntityLink, ReasonMark } from '../../shared';
import Icon from '../../shared/Icon';
import { GROUP_RULE_DIALECT } from '../../../../shared/rules/dialect/groupRule';
import { pluralize } from '../../../../shared/utils/plural';
import CardMarks from './CardMarks';

/** Okta's limit on excluded users per rule. */
const LIMIT = GROUP_RULE_DIALECT.limits.exclusionsPerRule;

/** From this many excluded users on, the card warns that the limit is near. */
export const EXCLUSIONS_WARN_AT = 90;

/** Why the excluded users are absent. */
const NOT_LOADED_REASON = 'This view did not read the rule’s excluded users.';

/** Props for {@link EnvelopeExclusions}. */
export interface EnvelopeExclusionsProps {
  /** The excluded user ids; `[]` for none; `null` when they were not loaded. */
  userIds: readonly string[] | null;
  /** Names a user id from data already held, or `undefined`. */
  resolveUserName?: (userId: string) => string | undefined;
}

/** The **Except** card. */
const EnvelopeExclusions: React.FC<EnvelopeExclusionsProps> = ({ userIds, resolveUserName }) => {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const headingId = useId();
  const count = userIds?.length ?? 0;

  return (
    <DetailSection
      title="Except"
      headingId={headingId}
      actions={
        <CardMarks>
          <ReasonMark tone="plain" reason="Exclusions are edited in Okta.">
            <Badge>Read-only</Badge>
          </ReasonMark>
        </CardMarks>
      }
    >
      {userIds === null ? (
        <ReasonMark reason={NOT_LOADED_REASON}>Not loaded</ReasonMark>
      ) : count === 0 ? (
        <p className="text-sm text-neutral-700">No one</p>
      ) : (
        <div className="space-y-(--sp-inline)">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-neutral-900">{pluralize(count, 'user')}</p>
            <Button
              variant="link"
              size="sm"
              onClick={() => setOpen((was) => !was)}
              expanded={open}
              controls={open ? listId : undefined}
            >
              {open ? 'Hide' : 'Review'}
            </Button>
          </div>
          {count >= EXCLUSIONS_WARN_AT && (
            <p className="flex items-start gap-2 text-sm text-neutral-900">
              <Icon type="alert" size="sm" className="mt-0.5 shrink-0 text-warning" />
              {`${count} of the ${LIMIT} excluded users Okta allows on one rule.`}
            </p>
          )}
          {open && (
            <ul id={listId} className="space-y-1" aria-label="Excluded users">
              {userIds.map((userId) => (
                <li key={userId}>
                  <EntityLink
                    type="user"
                    id={userId}
                    name={resolveUserName?.(userId)}
                    unresolvedReason="This rule excludes this user id. No name for it is held in this view."
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </DetailSection>
  );
};

export default EnvelopeExclusions;
