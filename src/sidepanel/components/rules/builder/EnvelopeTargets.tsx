/**
 * @module sidepanel/components/rules/builder/EnvelopeTargets
 * @description The **Added to** card: the draft's target groups as chips whose state shows the
 * pending change, an `n/100` count, the group picker that adds one, and the findings that belong
 * to the targets.
 *
 * @remarks
 * - A chip is unchanged, added, removed (struck, with **Put back**) or missing (a target the
 *   rule holds that the org's complete group list does not). The chip says it; no line repeats it.
 * - The target lints are `targets-over-limit`, and `targets-none` on an existing rule. A new
 *   rule's missing targets are the card's **Required** badge.
 * - The admin-group preflight's results cover targets this draft adds. A group with admin roles
 *   blocks with a **Remove target** fix, and a read Okta refused is stated as not checked.
 * - With no group search (no Okta tab) the picker is omitted without comment.
 *
 * @see docs/rule-builder.md
 */
import React, { useId } from 'react';
import { Badge, Button, DetailSection, SelectionChips, type ChipState } from '../../shared';
import Icon from '../../shared/Icon';
import RuleTargetPicker, { type GroupHit } from '../RuleTargetPicker';
import type { Finding, LintSeverity } from '../../../../shared/rules/builder/lint';
import { MAX_RULE_TARGETS } from '../../../../shared/rules/ruleEdit';
import type { RuleConditionFacts } from '../../../../shared/rules/ruleConditionFacts';
import {
  adminNotCheckedText,
  adminTargetBlockText,
  type AdminTargetReport,
} from '../../../selection/verbs/ruleAdminTargets';
import { lintCopy } from './lintCopy';
import CardMarks from './CardMarks';

/** Why a chip is marked missing. */
const MISSING_REASON = 'The org’s complete group list does not hold this group.';

/** Props for {@link EnvelopeTargets}. */
export interface EnvelopeTargetsProps {
  /** The target group ids as the draft holds them. */
  groupIds: readonly string[];
  /** Targets the draft adds. Only these were read for admin roles. */
  added: readonly string[];
  /** Targets the draft removes from the rule. */
  removed: readonly string[];
  /**
   * Held targets the org's complete group list does not hold. Omitted while that list is not
   * complete: a name that is not held proves nothing.
   */
  missing?: ReadonlySet<string>;
  /** Names a group id, or `undefined` when no name is held. */
  nameOf: (groupId: string) => string | undefined;
  /** Stage a group as a target. */
  onAdd: (group: { id: string; name?: string }) => void;
  /** Stage a target's removal. */
  onRemove: (groupId: string) => void;
  /** Search the org's groups by name. Absent (no Okta tab): the picker is omitted. */
  searchGroups?: (query: string) => Promise<GroupHit[]>;
  /** The target lints to show (`targets-*`). */
  findings: readonly Finding[];
  /** What the admin-group preflight has read so far. */
  adminReport: AdminTargetReport;
  /** The facts the admin consequence is worded by. */
  facts: RuleConditionFacts;
  /** Show **Required**: a new rule with no target yet. */
  required?: boolean;
}

const TONE: Record<LintSeverity, string> = {
  danger: 'text-danger',
  warning: 'text-warning',
  info: 'text-primary-text',
};

/** Props for {@link FindingRow}. */
interface FindingRowProps {
  /** How much the finding matters; drives the glyph colour. */
  severity: LintSeverity;
  /** The sentence. */
  text: string;
  /** A second, quieter line. */
  detail?: string;
  /** The fix, as one button. */
  action?: { label: string; ariaLabel: string; run: () => void };
}

/** One finding beneath the chips: a flat row on the card, never a card of its own. */
const FindingRow: React.FC<FindingRowProps> = ({ severity, text, detail, action }) => (
  <li>
    <div className="flex items-start gap-2">
      <Icon
        type={severity === 'info' ? 'book' : 'alert'}
        size="sm"
        className={`mt-0.5 shrink-0 ${TONE[severity]}`}
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-neutral-900">{text}</p>
        {detail && <p className="text-xs text-neutral-600">{detail}</p>}
        {action && (
          <Button
            variant="secondary"
            size="sm"
            className="mt-1"
            onClick={action.run}
            ariaLabel={action.ariaLabel}
          >
            {action.label}
          </Button>
        )}
      </div>
    </div>
  </li>
);

/** The **Added to** card. */
const EnvelopeTargets: React.FC<EnvelopeTargetsProps> = ({
  groupIds,
  added,
  removed,
  missing,
  nameOf,
  onAdd,
  onRemove,
  searchGroups,
  findings,
  adminReport,
  facts,
  required = false,
}) => {
  const headingId = useId();
  const label = (id: string) => nameOf(id) ?? id;
  const over = groupIds.length > MAX_RULE_TARGETS;
  const adminRows = added.flatMap((id) => {
    const found = adminReport.get(id);
    return found && found.kind !== 'clear' ? [{ id, found }] : [];
  });
  const addedSet = new Set(added);
  const removedSet = new Set(removed);
  const stateOf = (id: string): ChipState =>
    removedSet.has(id)
      ? 'removed'
      : addedSet.has(id)
        ? 'added'
        : missing?.has(id)
          ? 'missing'
          : 'unchanged';

  return (
    <DetailSection
      title="Added to"
      headingId={headingId}
      actions={
        <CardMarks>
          {required && <Badge>Required</Badge>}
          <span
            className={`inline-flex items-center text-xs tabular-nums ${over ? 'text-danger-text' : 'text-neutral-600'}`}
          >
            <span aria-hidden="true">{`${groupIds.length}/${MAX_RULE_TARGETS}`}</span>
            <span className="sr-only">{`${groupIds.length} of ${MAX_RULE_TARGETS} target groups`}</span>
          </span>
        </CardMarks>
      }
    >
      <div className="space-y-(--sp-inline)">
        <SelectionChips
          items={[...groupIds, ...removed]}
          getKey={(id) => id}
          getLabel={label}
          getState={stateOf}
          onRemove={onRemove}
          onRestore={(id) => onAdd({ id })}
          getReason={() => MISSING_REASON}
          emptyMessage="No target groups."
        />

        {searchGroups ? (
          <RuleTargetPicker
            searchGroups={searchGroups}
            takenIds={new Set(groupIds)}
            onPick={(group) => onAdd(group)}
          />
        ) : null}

        {findings.length + adminRows.length > 0 && (
          <ul className="space-y-(--sp-inline)" aria-label="Target group findings">
            {findings.map((finding) => (
              <FindingRow key={finding.code} severity={finding.severity} text={lintCopy(finding)} />
            ))}
            {adminRows.map(({ id, found }) =>
              found.kind === 'admin' ? (
                <FindingRow
                  key={id}
                  severity="danger"
                  text={adminTargetBlockText(label(id), facts)}
                  detail={`Roles read: ${found.roles.join(', ')}`}
                  action={{
                    label: 'Remove target',
                    ariaLabel: `Remove ${label(id)} from the target groups`,
                    run: () => onRemove(id),
                  }}
                />
              ) : found.kind === 'not-checked' ? (
                <FindingRow
                  key={id}
                  severity="info"
                  text={adminNotCheckedText(label(id), found.reason)}
                />
              ) : null,
            )}
          </ul>
        )}
      </div>
    </DetailSection>
  );
};

export default EnvelopeTargets;
