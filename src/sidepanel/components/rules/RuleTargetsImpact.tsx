/**
 * @module sidepanel/components/rules/RuleTargetsImpact
 * @description The read-only body of the rule page's *Then add to groups* card: one row per
 * target group, and a foot that counts the members no other active rule assigns to them.
 *
 * @remarks
 * - Each number shows once. With several targets each row carries its group's count, "of N" and
 *   a thin bar, and the foot the distinct total. With one target the row carries none: the foot
 *   states the same number.
 * - Fixed slots: the foot's answer, its reserved progress line and the read button hold one box
 *   from idle to reading, done, failed and withheld, and each row reserves its bar's slot.
 * - A deleted target reads Deleted and is not read: the capture skips it.
 * - The live region states the progress while reading and the outcome after.
 *
 * @see docs/features.md
 */
import React from 'react';
import { type GroupNameResolver } from '../shared';
import RuleImpactTargetRow, { type ImpactRowPhase } from './RuleImpactTargetRow';
import ImpactReadButton from './ImpactReadButton';
import ImpactAnswer from './ImpactAnswer';
import { impactAnnouncement } from './impactCopy';
import type { VerbCost } from '../../selection/verbs/types';
import type { RuleImpactView } from '../../hooks/useRuleImpact';

/** The foot's label. */
export const IMPACT_TITLE = 'Held only by this rule';

/** Props for {@link RuleTargetsImpact}. */
export interface RuleTargetsImpactProps {
  /** The rule's target groups, in its order. */
  groupIds: readonly string[];
  /** Their names, positionally; an entry equal to its id is the formatter's "unresolved". */
  groupNames?: readonly string[];
  /** Target ids the org has no group for. */
  missingGroupIds?: readonly string[];
  resolveGroupName?: GroupNameResolver;
  /** Where the read stands. */
  view: RuleImpactView;
  /** What one read spends. */
  quote: VerbCost;
  /** Read (or read again). */
  onRead: () => void;
  /** Stop the read in flight. */
  onCancel: () => void;
  /** Why no read can be made; stands the button down and is stated on the answer. */
  unavailableReason?: string;
  /** Holds the card's body, so an arrival can bring the read into view and focus its button. */
  bodyRef?: React.Ref<HTMLDivElement>;
}

/** The thin determinate bar and its count. Decorative: the live region says it in words. */
const ProgressLine: React.FC<{ current: number; total: number }> = ({ current, total }) => (
  <div aria-hidden="true" className="flex h-4 items-center gap-(--sp-inline)">
    <div className="h-1 flex-1 overflow-hidden rounded-full bg-neutral-100">
      <div
        className="h-full rounded-full bg-primary transition-[width] duration-(--dur-quick) ease-standard"
        style={{ width: `${total === 0 ? 0 : Math.round((current / total) * 100)}%` }}
      />
    </div>
    <span className="text-xs text-neutral-600 tabular-nums">
      {current.toLocaleString()} / {total.toLocaleString()}
    </span>
  </div>
);

const phaseOf = (view: RuleImpactView): ImpactRowPhase =>
  view.status === 'loading' ? 'reading' : view.status === 'done' ? 'done' : 'unread';

/** The rows and the foot. `null` for a rule with no target group: there is nothing to hold. */
const RuleTargetsImpact: React.FC<RuleTargetsImpactProps> = ({
  groupIds,
  groupNames,
  missingGroupIds,
  resolveGroupName,
  view,
  quote,
  onRead,
  onCancel,
  unavailableReason,
  bodyRef,
}) => {
  if (groupIds.length === 0) return null;
  const reading = view.status === 'loading';
  const summary = view.status === 'done' ? view.summary : null;
  const byGroup = new Map(summary?.targetGroups.map((group) => [group.groupId, group]) ?? []);
  const phase = summary?.emptyRuleInventory ? 'unread' : phaseOf(view);
  const showCount = groupIds.length > 1;
  return (
    // The scroll margin clears the sticky header and strip, and the card's own heading row.
    <div
      ref={bodyRef}
      className="scroll-mt-[calc(var(--header-h,0px)+var(--strip-h,0px)+var(--sp-rung)+3.5rem)]"
    >
      <ul className="space-y-1" aria-label="Target groups">
        {groupIds.map((groupId, index) => (
          <RuleImpactTargetRow
            key={groupId}
            groupId={groupId}
            listedName={groupNames?.[index] !== groupId ? groupNames?.[index] : undefined}
            impact={byGroup.get(groupId) ?? null}
            phase={phase}
            showCount={showCount}
            missing={missingGroupIds?.includes(groupId)}
            resolveGroupName={resolveGroupName}
          />
        ))}
      </ul>
      <div
        data-impact-foot
        className="mt-(--sp-field) flex items-center gap-3 border-t border-neutral-200 pt-(--sp-field)"
      >
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-wide text-neutral-600 uppercase">
            {IMPACT_TITLE}
          </p>
          <div className="flex h-14 items-center">
            <ImpactAnswer view={view} unavailableReason={unavailableReason} />
          </div>
          <div className="h-4">
            {reading && view.progress && (
              <ProgressLine current={view.progress.current} total={view.progress.total} />
            )}
          </div>
        </div>
        <ImpactReadButton
          status={view.status}
          quote={quote}
          onRead={onRead}
          onCancel={onCancel}
          unavailableReason={unavailableReason}
        />
      </div>
      <p role="status" className="sr-only">
        {impactAnnouncement(view)}
      </p>
    </div>
  );
};

export default RuleTargetsImpact;
