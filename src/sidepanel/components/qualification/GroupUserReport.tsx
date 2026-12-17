/**
 * @module sidepanel/components/qualification/GroupUserReport
 * @description One group × one user: the provenance-first verdict as a badge at the right end of
 * the first line, then every rule feeding the group as a compact {@link RuleUserReport},
 * granting rules first.
 *
 * @remarks
 * - The badge is the answer. The one fact it cannot carry, that Okta applies a qualifying rule
 *   asynchronously, is a quiet line under it (`groupVerdictNote`).
 * - The kinds that carry no rules (`app-managed`, `inventory-unavailable`,
 *   `no-feeding-rule`) render the badge alone. The absence is the answer.
 */
import React from 'react';
import type { GroupUserVerdict } from '../../../shared/membership/qualificationTypes';
import type { RuleGroupContext } from '../../../shared/ruleEvaluator';
import type { OktaUser } from '../../../shared/types';
import { type GroupNameResolver } from '../shared';
import QualificationBadge from './QualificationBadge';
import RuleUserReport from './RuleUserReport';
import {
  groupVerdictNote,
  groupVerdictPresentation,
  orderByHeadline,
  rulesOf,
} from './qualificationText';

/** Props for {@link GroupUserReport}. */
export interface GroupUserReportProps {
  verdict: GroupUserVerdict;
  /** The subject, for the ledgers. */
  user: OktaUser;
  /** The subject's **complete** group list. */
  groupContext: RuleGroupContext;
  /** Names target and clause group ids the context cannot. */
  resolveGroupName?: GroupNameResolver;
}

/**
 * One group's qualification verdict for one user, with each feeding rule's
 * verdict as evidence.
 */
const GroupUserReport: React.FC<GroupUserReportProps> = ({
  verdict,
  user,
  groupContext,
  resolveGroupName,
}) => {
  const rules = orderByHeadline(rulesOf(verdict));
  const note = groupVerdictNote(verdict.kind);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        {rules.length > 0 && (
          <p className="py-0.5 text-xs font-medium text-neutral-600">
            {rules.length === 1
              ? 'The rule feeding this group'
              : `${rules.length} rules feed this group`}
          </p>
        )}
        <span className="ml-auto">
          <QualificationBadge mark={groupVerdictPresentation(verdict.kind)} />
        </span>
      </div>
      {note && <p className="text-right text-xs text-neutral-600">{note}</p>}
      {rules.length > 0 && (
        <ul className="space-y-2">
          {rules.map((rule) => (
            <li key={rule.ruleId}>
              <RuleUserReport
                verdict={rule}
                user={user}
                groupContext={groupContext}
                resolveGroupName={resolveGroupName}
                compact
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default GroupUserReport;
