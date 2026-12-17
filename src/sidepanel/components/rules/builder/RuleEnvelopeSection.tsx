/**
 * @module sidepanel/components/rules/builder/RuleEnvelopeSection
 * @description The builder rung's cards in reading order: **Name**, the condition (its
 * `children`), **Added to** and **Except**, the same for a new rule and an existing one.
 *
 * @remarks
 * - Each is its own `DetailSection`, with its badges in the header's trailing slot
 *   ({@link CardMarks}), so a mark sits in the same place on every card.
 * - **Name** is the shared `Input`. Its hint is the live `n/50` count (trimmed, as Okta and the
 *   planner count it). Its lint findings (`name-too-long`, `name-taken`, and `name-empty` on an
 *   existing rule) are the field's error. A new rule's missing name is the card's **Required**.
 * - **Added to** is {@link EnvelopeTargets}. **Except** is {@link EnvelopeExclusions}, on an
 *   existing rule only.
 * - It is presentational: the draft is `useRuleEnvelope`'s and the preflight
 *   `useAdminTargetCheck`'s, wired by `useBuilderEnvelope`.
 */
import React, { useId } from 'react';
import { Badge, DetailSection, Input } from '../../shared';
import type { Finding } from '../../../../shared/rules/builder/lint';
import { MAX_RULE_NAME_LENGTH } from '../../../../shared/rules/ruleEdit';
import type { RuleConditionFacts } from '../../../../shared/rules/ruleConditionFacts';
import type { AdminTargetReport } from '../../../selection/verbs/ruleAdminTargets';
import type { GroupHit } from '../RuleTargetPicker';
import { lintCopy } from './lintCopy';
import CardMarks from './CardMarks';
import EnvelopeTargets from './EnvelopeTargets';
import EnvelopeExclusions from './EnvelopeExclusions';

/** Props for {@link RuleEnvelopeSection}. */
export interface RuleEnvelopeSectionProps {
  /** Whether this is a new rule. A new rule's missing name and targets are not flagged as lint. */
  isNew: boolean;
  /** The name as the draft holds it. */
  name: string;
  /** Stage a new name. */
  onNameChange: (next: string) => void;
  /** The target group ids as the draft holds them. */
  groupIds: readonly string[];
  /** Targets the draft adds. */
  added: readonly string[];
  /** Targets the draft removes from the rule. */
  removed: readonly string[];
  /** Held targets the org's complete group list does not hold; omitted while it is not complete. */
  missing?: ReadonlySet<string>;
  /** Names a group id, or `undefined` when no name is held. */
  nameOf: (groupId: string) => string | undefined;
  /** Stage a group as a target. */
  onAddTarget: (group: { id: string; name?: string }) => void;
  /** Stage a target's removal. */
  onRemoveTarget: (groupId: string) => void;
  /** Search the org's groups by name. Absent (no Okta tab): no picker. */
  searchGroups?: (query: string) => Promise<GroupHit[]>;
  /** The draft's envelope lint findings (`name-*`, `targets-*`). */
  findings: readonly Finding[];
  /** What the admin-group preflight has read so far. */
  adminReport: AdminTargetReport;
  /** The excluded user ids; `[]` for none; `null` when not loaded. */
  excludedUserIds: readonly string[] | null;
  /** Names an excluded user from data already held. */
  resolveUserName?: (userId: string) => string | undefined;
  /** The facts the status scope and admin consequence are worded by. */
  facts: RuleConditionFacts;
  /** Which cards show **Required**. Omitted: none. */
  required?: { readonly name: boolean; readonly targets: boolean };
  /** The condition card, between **Name** and **Added to**. */
  children?: React.ReactNode;
}

/** Codes a new rule leaves to the cards' **Required** badges. */
const NEW_RULE_SILENT: ReadonlySet<Finding['code']> = new Set(['name-empty', 'targets-none']);

/** The envelope's cards, with the condition between them. */
const RuleEnvelopeSection: React.FC<RuleEnvelopeSectionProps> = ({
  isNew,
  name,
  onNameChange,
  groupIds,
  added,
  removed,
  missing,
  nameOf,
  onAddTarget,
  onRemoveTarget,
  searchGroups,
  findings,
  adminReport,
  excludedUserIds,
  resolveUserName,
  facts,
  required,
  children,
}) => {
  const nameHeadingId = useId();
  const shown = isNew ? findings.filter((f) => !NEW_RULE_SILENT.has(f.code)) : findings;
  const nameErrors = shown.filter((f) => f.code.startsWith('name-')).map((f) => lintCopy(f));
  const targetFindings = shown.filter((f) => f.code.startsWith('targets-'));
  const length = name.trim().length;

  return (
    <>
      <DetailSection
        title="Name"
        headingId={nameHeadingId}
        actions={<CardMarks>{required?.name && <Badge>Required</Badge>}</CardMarks>}
      >
        <Input
          ariaLabel="Name"
          value={name}
          onChange={onNameChange}
          placeholder="Engineering – auto-assign by department"
          error={nameErrors.length > 0 ? nameErrors.join(' ') : undefined}
          hint={`${length}/${MAX_RULE_NAME_LENGTH}`}
        />
      </DetailSection>

      {children}

      <EnvelopeTargets
        groupIds={groupIds}
        added={added}
        removed={removed}
        missing={missing}
        nameOf={nameOf}
        onAdd={onAddTarget}
        onRemove={onRemoveTarget}
        searchGroups={searchGroups}
        findings={targetFindings}
        adminReport={adminReport}
        facts={facts}
        required={required?.targets}
      />

      {!isNew && <EnvelopeExclusions userIds={excludedUserIds} resolveUserName={resolveUserName} />}
    </>
  );
};

export default RuleEnvelopeSection;
