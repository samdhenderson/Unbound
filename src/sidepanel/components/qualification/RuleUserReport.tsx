/**
 * @module sidepanel/components/qualification/RuleUserReport
 * @description One rule × one user: the clause ledger, whose chip says whether the condition
 * matches, with a badge for each fact the condition cannot carry (the rule is inactive, the user
 * is excluded, the rule has no condition), then one row per target group saying whether the user
 * already holds it.
 *
 * @remarks
 * - The ledger's chip and the badges beside it are the verdict. They legitimately differ, for a
 *   condition that matches under an exclusion or on an inactive rule, and neither is rewritten to
 *   agree with the other (`docs/claims.md`). `checkQualifiers` decides the badges from the typed
 *   verdict.
 * - `compact` folds the ledger into a disclosure, for a list of these inside a group report, so
 *   the qualification headline leads instead: what the condition says, then each fact beside it
 *   (`compactPresentation`). An exclusion shows its route in the headline's place.
 * - The verdict sits in one slot everywhere: the right end of the first line.
 * - `draft` is the builder's check of a condition being written: the rule's status is not part
 *   of the answer, the user's status scope is, and no target rows are listed.
 *
 * @see docs/claims.md
 */
import React from 'react';
import type {
  RuleUserVerdict,
  TargetGroupFact,
} from '../../../shared/membership/qualificationTypes';
import type { RuleGroupContext } from '../../../shared/ruleEvaluator';
import type { OktaUser } from '../../../shared/types';
import {
  Badge,
  ClauseLedger,
  CollapsibleSection,
  EntityLink,
  Eyebrow,
  type GroupNameResolver,
} from '../shared';
import MissingGroupChip from '../rules/MissingGroupChip';
import QualificationBadge from './QualificationBadge';
import {
  checkQualifiers,
  compactPresentation,
  qualifierPresentation,
  type CheckQualifier,
  type QualifierContext,
} from './qualificationText';

/** Props for {@link RuleUserReport}. */
export interface RuleUserReportProps {
  verdict: RuleUserVerdict;
  /** The subject, for the ledger. */
  user: OktaUser;
  /** The subject's **complete** group list. */
  groupContext: RuleGroupContext;
  /** Names target and clause group ids the context cannot. */
  resolveGroupName?: GroupNameResolver;
  /** Fold the ledger behind a disclosure and lead with the rule's name and headline. */
  compact?: boolean;
  /** The builder's draft check. See the module remarks. */
  draft?: QualifierContext['draft'];
  /** The heading over the target rows. Defaults to "Then add to groups". */
  targetsTitle?: string;
  /** Offer the ledger's Raw expression switch. Off where the page shows the expression. */
  rawSwitch?: boolean;
}

/** One target group and whether the subject holds it today. */
const TargetRow: React.FC<{ target: TargetGroupFact; resolveGroupName?: GroupNameResolver }> = ({
  target,
  resolveGroupName,
}) => (
  <li className="flex flex-wrap items-center justify-between gap-2 py-1">
    {target.missing ? (
      <MissingGroupChip groupId={target.groupId} />
    ) : (
      <EntityLink
        type="group"
        id={target.groupId}
        name={target.groupName ?? resolveGroupName?.(target.groupId)}
      />
    )}
    <Badge variant={target.member ? 'success' : 'neutral'}>
      {target.member ? 'Member' : 'Not a member'}
    </Badge>
  </li>
);

/** One badge per qualifier. */
const QualifierBadges: React.FC<{ marks: readonly CheckQualifier[] }> = ({ marks }) => (
  <>
    {marks.map((mark) => (
      <QualificationBadge key={mark.kind} mark={qualifierPresentation(mark)} />
    ))}
  </>
);

/** One rule's qualification verdict for one user, with its evidence. */
const RuleUserReport: React.FC<RuleUserReportProps> = ({
  verdict,
  user,
  groupContext,
  resolveGroupName,
  compact = false,
  draft,
  targetsTitle = 'Then add to groups',
  rawSwitch = true,
}) => {
  const marks = checkQualifiers(verdict, { draft });
  const hasCondition = verdict.expression !== '';

  const targets = !draft && verdict.targets.length > 0 && (
    <div>
      <Eyebrow as="div">{targetsTitle}</Eyebrow>
      <ul className="mt-1 divide-y divide-neutral-100">
        {verdict.targets.map((target) => (
          <TargetRow key={target.groupId} target={target} resolveGroupName={resolveGroupName} />
        ))}
      </ul>
    </div>
  );

  if (compact) {
    return (
      <article
        className="rounded-md border border-neutral-200 bg-white p-(--sp-card)"
        aria-label={verdict.ruleName}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p
            className="min-w-32 flex-1 text-sm font-semibold break-words text-neutral-900"
            title={verdict.ruleName}
          >
            {verdict.ruleName}
          </p>
          {/* Reversed, so the headline is first from the right and qualifiers wrap beneath it. */}
          <div className="ml-auto flex flex-row-reverse flex-wrap items-center gap-(--sp-inline)">
            {compactPresentation(verdict).map((mark) => (
              <QualificationBadge key={mark.label} mark={mark} />
            ))}
          </div>
        </div>
        {hasCondition && (
          <div className="mt-2">
            <CollapsibleSection title="Condition" defaultOpen={false}>
              <ClauseLedger
                expression={verdict.expression}
                user={user}
                groupContext={groupContext}
                resolveGroupName={resolveGroupName}
              />
            </CollapsibleSection>
          </div>
        )}
        {targets && <div className="mt-2">{targets}</div>}
      </article>
    );
  }

  return (
    <div className="space-y-4">
      {hasCondition ? (
        <ClauseLedger
          expression={verdict.expression}
          user={user}
          groupContext={groupContext}
          resolveGroupName={resolveGroupName}
          badges={marks.length > 0 ? <QualifierBadges marks={marks} /> : undefined}
          rawSwitch={rawSwitch}
        />
      ) : (
        <div className="flex flex-row-reverse flex-wrap items-center gap-(--sp-inline)">
          <QualifierBadges marks={marks} />
        </div>
      )}
      {targets}
    </div>
  );
};

export default RuleUserReport;
