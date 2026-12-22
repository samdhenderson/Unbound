/**
 * @module sidepanel/components/rules/builder/preview/PreviewChangedPerson
 * @description One person whose membership of a target group would change: their name, Joins
 * or Leaves, and **Why**, which opens the clause ledger for the draft condition.
 *
 * @remarks
 * - The ledger is handed no group list. None was read for these users, so a group-membership
 *   clause reads "not evaluated" rather than failing.
 * - Names are tenant PII: rendered, never logged.
 *
 * @see docs/rule-builder.md
 */
import React, { useId, useState } from 'react';
import { Badge, Button, ClauseLedger, type GroupNameResolver } from '../../../shared';
import type { MembershipChange } from '../../../../../shared/rules/builder/preview/previewInputs';
import type { OktaUser } from '../../../../../shared/types';
import { userDisplayName } from '../../../../../shared/utils/userDisplay';

/** Props for {@link PreviewChangedPerson}. */
export interface PreviewChangedPersonProps {
  change: MembershipChange;
  /** The user, when the sample holds them. **PII:** rendered, never logged. */
  user: OktaUser | undefined;
  /** The draft condition the change was decided against. Untrusted. */
  expression: string;
  /** Names group ids in the ledger. */
  resolveGroupName?: GroupNameResolver;
}

/** One person, their change, and the ledger behind it. */
const PreviewChangedPerson: React.FC<PreviewChangedPersonProps> = ({
  change,
  user,
  expression,
  resolveGroupName,
}) => {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const name = user ? userDisplayName(user) : change.userId;
  const joins = change.change === 'join';
  return (
    <li>
      <div className="flex items-center gap-(--sp-inline)">
        <span
          className="min-w-0 flex-1 truncate text-sm text-neutral-900"
          title={user?.profile.login}
        >
          {name}
        </span>
        <Badge variant={joins ? 'success' : 'warning'}>{joins ? 'Joins' : 'Leaves'}</Badge>
        {user && (
          <Button
            variant="link"
            size="xs"
            className="min-h-7"
            expanded={open}
            controls={bodyId}
            ariaLabel={`Why ${name} ${joins ? 'joins' : 'leaves'}`}
            onClick={() => setOpen((value) => !value)}
          >
            Why
          </Button>
        )}
      </div>
      {user && (
        <div id={bodyId} className="disclose" data-open={open} inert={!open || undefined}>
          <div>
            <div className="mt-1 rounded-md border border-neutral-200 px-(--sp-row-x) py-(--sp-row-y)">
              {open && (
                <ClauseLedger
                  expression={expression}
                  user={user}
                  resolveGroupName={resolveGroupName}
                  compact
                />
              )}
            </div>
          </div>
        </div>
      )}
    </li>
  );
};

export default PreviewChangedPerson;
