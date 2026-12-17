/**
 * @module sidepanel/components/rules/RuleConflictsSection
 * @description The rule page's *Conflicts* card, named as the list's filter pill names them: each
 * other active rule that assigns into one of
 * this rule's target groups on an attribute this rule also reads, as one row: the rule, the
 * attributes both read, and how many target groups they share.
 *
 * @remarks
 * - The other rule is whichever side of the conflict is not this one, so a rule never lists
 *   itself.
 * - Absent when there is no conflict: "0 conflicts" is the state most rules are in.
 *
 * @see docs/features.md
 */
import React from 'react';
import { DetailSection, EntityLink } from '../shared';
import RuleAttributeChips from './RuleAttributeChips';
import type { RuleConflict } from '../../../shared/types';
import { pluralize } from '../../../shared/utils/plural';

/** Props for {@link RuleConflictsSection}. */
export interface RuleConflictsSectionProps {
  /** The rule on screen. */
  ruleId: string;
  /** The conflicts the loaded rules hold for it. */
  conflicts: readonly RuleConflict[] | undefined;
}

/** The card; `null` with no conflict. */
const RuleConflictsSection: React.FC<RuleConflictsSectionProps> = ({ ruleId, conflicts }) => {
  if (!conflicts || conflicts.length === 0) return null;
  return (
    <DetailSection title="Conflicts">
      <ul className="divide-y divide-neutral-100">
        {conflicts.map((conflict) => {
          const other = conflict.rule1.id === ruleId ? conflict.rule2 : conflict.rule1;
          return (
            <li
              key={`${other.id}:${conflict.affectedGroups.join(',')}`}
              className="flex flex-wrap items-center gap-x-(--sp-field) gap-y-1 py-(--sp-row-y) first:pt-0 last:pb-0"
            >
              <span className="min-w-0 flex-1 basis-40">
                <EntityLink type="rule" id={other.id} name={other.name} />
              </span>
              <span className="text-xs text-neutral-600 tabular-nums">
                {pluralize(conflict.affectedGroups.length, 'shared group')}
              </span>
              {conflict.sharedAttributes && (
                <span className="basis-full">
                  <RuleAttributeChips attributes={conflict.sharedAttributes} />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </DetailSection>
  );
};

export default RuleConflictsSection;
