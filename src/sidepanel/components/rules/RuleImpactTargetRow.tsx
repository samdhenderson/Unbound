/**
 * @module sidepanel/components/rules/RuleImpactTargetRow
 * @description One row of the rule page's *Then add to groups* card: the group, and once the
 * impact is read, how many of its members this rule alone holds out of its roster, a thin bar of
 * that share, and the people behind the count.
 *
 * @remarks
 * - Before a read the count columns are empty and there is no bar track: an empty track reads as
 *   zero. The columns, the chevron's slot (at the row's end, so nothing indents) and the bar's
 *   slot are reserved in every state, so neither the names nor the card's foot move.
 * - The whole row toggles the people except the group link: the name, count and chevron sit
 *   above the `StretchedButton` with `pointer-events-none`, and only the link takes the pointer.
 * - The people list shows ten at a time; **N more** reveals the next ten. The shell has one
 *   scroller, so the list never scrolls on its own.
 *
 * @see docs/features.md
 */
import React, { useId, useState } from 'react';
import { Button, EntityLink, StretchedButton, type GroupNameResolver } from '../shared';
import Icon from '../shared/Icon';
import MissingGroupChip from './MissingGroupChip';
import type { TargetGroupImpact } from '../../../shared/membership/ruleImpact';

/** How many people each press shows. */
export const PEOPLE_BATCH = 10;

/** Where the read stands, for one row. */
export type ImpactRowPhase = 'unread' | 'reading' | 'done';

/** Props for {@link RuleImpactTargetRow}. */
export interface RuleImpactTargetRowProps {
  groupId: string;
  /** The name the rule's list carries for it, if any. */
  listedName?: string;
  /** The group's answer once read; `null` before one. */
  impact: TargetGroupImpact | null;
  phase: ImpactRowPhase;
  /** Show this row's count and bar. Off with one target: the card's foot states that number. */
  showCount: boolean;
  /** The group no longer exists. */
  missing?: boolean;
  resolveGroupName?: GroupNameResolver;
}

/** The share as a whole percentage, or `null` with no roster to divide by. */
function shareOf(impact: TargetGroupImpact): number | null {
  return impact.memberCount > 0
    ? Math.round((impact.heldSolelyCount / impact.memberCount) * 100)
    : null;
}

/** The count columns: fixed widths, so counts line up down the card. */
const Count: React.FC<{ impact: TargetGroupImpact | null; phase: ImpactRowPhase }> = ({
  impact,
  phase,
}) => (
  <span className="flex shrink-0 items-baseline tabular-nums">
    <span className="w-10 text-right text-sm font-semibold text-neutral-900">
      {phase === 'reading' ? (
        <span aria-hidden="true" className="skeleton ms-auto block h-4 w-8 rounded" />
      ) : phase === 'done' && impact ? (
        impact.heldSolelyCount.toLocaleString()
      ) : null}
    </span>
    <span className="w-12 ps-1 text-xs text-neutral-600">
      {phase === 'done' && impact ? `of ${impact.memberCount.toLocaleString()}` : null}
    </span>
  </span>
);

/** The people behind a row's count, ten more per press. */
const People: React.FC<{ impact: TargetGroupImpact }> = ({ impact }) => {
  const [shown, setShown] = useState(PEOPLE_BATCH);
  const people = impact.heldSolelyByRule.slice(0, shown);
  const rest = impact.heldSolelyCount - people.length;
  return (
    <ul className="divide-y divide-neutral-100 pt-1 pb-(--sp-row-y)">
      {people.map((person) => (
        <li key={person.id} className="flex items-center justify-between gap-3 py-1">
          <span className="min-w-0 text-sm break-words text-neutral-800">{person.name}</span>
          <span className="min-w-0 font-mono text-xs break-all text-neutral-600">
            {person.contact}
          </span>
        </li>
      ))}
      {rest > 0 && people.length < impact.heldSolelyByRule.length && (
        <li className="py-1">
          <Button
            variant="link"
            size="sm"
            onClick={() => setShown((n) => n + PEOPLE_BATCH)}
          >{`${rest.toLocaleString()} more`}</Button>
        </li>
      )}
    </ul>
  );
};

/** The group: a named chip with its id's copy control, or the id with the name's absence stated. */
const TargetLink: React.FC<{ groupId: string; name?: string }> = ({ groupId, name }) =>
  name ? (
    <EntityLink
      type="group"
      id={groupId}
      name={name}
      copyId
      copyIdLabel={`Copy group id ${groupId}`}
    />
  ) : (
    // Known only by id: `EntityLink` states the absence and still opens the group.
    <EntityLink
      type="group"
      id={groupId}
      unresolvedReason="This rule assigns to this group id. No name for it was loaded into this view."
    />
  );

/** One target group's row. */
const RuleImpactTargetRow: React.FC<RuleImpactTargetRowProps> = ({
  groupId,
  listedName,
  impact,
  phase,
  showCount,
  missing = false,
  resolveGroupName,
}) => {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  // The read's name is a fallback id when Okta gave none, so the loaded names lead.
  const fromRead = impact && impact.groupName !== groupId ? impact.groupName : undefined;
  const name = listedName ?? resolveGroupName?.(groupId) ?? fromRead;
  const read = phase === 'done' && !missing;
  const discloses = read && impact !== null && impact.heldSolelyByRule.length > 0;
  const share = read && showCount && impact ? shareOf(impact) : null;

  return (
    <li>
      <div className="relative flex min-h-8 items-center gap-(--sp-inline) py-1">
        {discloses && (
          <StretchedButton
            label={`Members held only by this rule in ${name ?? groupId}`}
            expanded={open}
            controls={bodyId}
            title=""
            onClick={() => setOpen((v) => !v)}
          />
        )}
        <span className="pointer-events-none relative z-10 min-w-0 flex-1">
          <span className="pointer-events-auto inline-flex max-w-full">
            {missing ? (
              <MissingGroupChip groupId={groupId} />
            ) : (
              <TargetLink groupId={groupId} name={name} />
            )}
          </span>
        </span>
        {/* Reserved in every state, empty before a read, so the name never rewraps. */}
        <span
          aria-hidden={!showCount || undefined}
          className="pointer-events-none relative z-10 flex shrink-0 items-center gap-1"
        >
          {showCount && (
            <Count impact={missing ? null : impact} phase={missing ? 'unread' : phase} />
          )}
          <span aria-hidden="true" className="flex h-5 w-4 items-center">
            {discloses && (
              <Icon
                type="chevron-right"
                size="sm"
                className={`text-neutral-400 transition-transform duration-(--dur-quick) ease-standard ${
                  open ? 'rotate-90' : ''
                }`}
              />
            )}
          </span>
        </span>
      </div>
      {/* The bar's slot, reserved in every state; the track draws only once read. */}
      <div aria-hidden="true" className="h-1">
        {share !== null && (
          <div className="h-full overflow-hidden rounded-full bg-neutral-100">
            {share > 0 && (
              <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
            )}
          </div>
        )}
      </div>
      {discloses && impact && (
        <div id={bodyId} className="disclose" data-open={open} inert={!open || undefined}>
          <div>
            <People impact={impact} />
          </div>
        </div>
      )}
    </li>
  );
};

export default RuleImpactTargetRow;
