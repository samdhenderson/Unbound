/**
 * @module sidepanel/components/rules/builder/ruleBuilderSave
 * @description Whether the builder rung offers **Save** (an existing rule) or **Create**
 * (a new one), why not when it does not, and the entry labels that follow from it.
 *
 * @remarks
 * - Pure. Every gate here reads a code (the parse state, the rule's status, the
 *   `putAcceptsExpressionChange` fact) and never a sentence, so the copy beside each code can
 *   be rewritten without moving a decision.
 * - A withheld save is omitted, never shipped disabled. Each reason lives on the card that
 *   causes it ({@link SAVE_WITHHELD_HOME}): a **Copy only** badge, a **Required** badge or the
 *   field's own error. Only a copy-only reason has a sentence ({@link copyOnlyReasonText}).
 * - The entry labels ride the same gate. **Edit condition** and **New rule** promise a save,
 *   so they are used only where one can be offered. Otherwise the entry reads **Draft
 *   condition** / **Draft new rule**, which promises only a draft.
 *
 * @see docs/claims.md
 */
import type { FormattedRule } from '../../../../shared/types';
import {
  RULE_CONDITION_FACTS,
  conditionSaveNotice,
  type RuleConditionFacts,
} from '../../../../shared/rules/ruleConditionFacts';
import {
  conditionSaveAvailability,
  type ConditionSaveBlock,
} from '../../../selection/verbs/ruleCondition';
import type { DraftStanding, RuleSourceState } from './useRuleBuilder';
import type { DraftEnvelope } from './useRuleDrafts';

/**
 * Whether the builder can set a new rule's name and target groups. `true`: a new-rule draft
 * carries both (`RuleEnvelopeSection`), so **Create** can be offered and the list's entry
 * reads **New rule**.
 */
export const RULE_BUILDER_EDITS_ENVELOPE = true;

/** Why Save or Create is not offered. A code; where it shows is {@link SAVE_WITHHELD_HOME}. */
export type BuilderSaveWithheld =
  /** No Okta tab is connected, so nothing can be written. */
  | 'not-connected'
  /** The rule is Broken (`INVALID`); Okta accepts only a delete. */
  | 'broken'
  /** See `ConditionSaveBlock`: the in-place condition change is unverified or refused. */
  | ConditionSaveBlock
  /** The editor is empty. */
  | 'empty'
  /** The text does not parse. It can be copied; it never saves. */
  | 'unparseable'
  /** The text is what Okta holds: there is nothing to save. */
  | 'unchanged'
  /** A new rule's draft carries no name, no target group, or neither. */
  | 'needs-name'
  | 'needs-targets'
  | 'needs-name-and-targets'
  /** The admin-group preflight found a target this draft adds holding admin roles. */
  | 'admin-target'
  /** The rule changed in Okta since the draft began. */
  | 'changed-since'
  /** The draft records no starting version to compare with. */
  | 'no-start';

/** The gate's answer. */
export type BuilderSaveGate =
  | {
      offered: true;
      /** Whether the "& activate" sibling is offered: an inactive rule, or any create. */
      activate: boolean;
    }
  | { offered: false; reason: BuilderSaveWithheld };

/** Input to {@link builderSaveGate}. */
export interface BuilderSaveGateInput {
  /** The rule being edited; `null` for a new rule. */
  rule: Pick<FormattedRule, 'status'> | null;
  /** Whether the editor text parses. */
  parseState: RuleSourceState;
  /** Whether the draft differs from what Okta holds. Ignored for a new rule. */
  changed: boolean;
  /**
   * Whether the condition text differs from what Okta holds. Only a changed condition
   * rests on the `putAcceptsExpressionChange` fact; a draft that changes only the name
   * or targets does not. Defaults to {@link BuilderSaveGateInput.changed}.
   */
  expressionChanged?: boolean;
  /** Whether an Okta tab is connected and a write path is wired. */
  connected: boolean;
  /** How the draft stands against the rule Okta holds. Defaults to `current`. */
  standing?: DraftStanding['kind'];
  /** The new rule's envelope. Ignored for an existing rule. */
  envelope?: DraftEnvelope;
  /** Targets the draft adds that the admin-group preflight found holding admin roles. */
  adminTargets?: readonly string[];
  /** Defaults to `RULE_CONDITION_FACTS`. */
  facts?: RuleConditionFacts;
}

/** The new-rule envelope's missing parts, as one code. */
function missingEnvelope(envelope: DraftEnvelope | undefined): BuilderSaveWithheld | null {
  const hasName = (envelope?.name ?? '').trim() !== '';
  const hasTargets = (envelope?.groupIds ?? []).length > 0;
  if (hasName && hasTargets) return null;
  if (!hasName && !hasTargets) return 'needs-name-and-targets';
  return hasName ? 'needs-targets' : 'needs-name';
}

/**
 * Decide whether the builder offers Save (existing rule) or Create (new rule).
 *
 * The first reason that holds wins, persistent ones first, so the card that carries it names
 * what the reader would have to change before anything else matters.
 */
export function builderSaveGate({
  rule,
  parseState,
  changed,
  expressionChanged = changed,
  connected,
  standing = 'current',
  envelope,
  adminTargets = [],
  facts = RULE_CONDITION_FACTS,
}: BuilderSaveGateInput): BuilderSaveGate {
  if (!connected) return { offered: false, reason: 'not-connected' };
  const adminBlocked = adminTargets.length > 0;

  if (rule === null) {
    const missing = missingEnvelope(envelope);
    if (missing) return { offered: false, reason: missing };
    if (parseState === 'empty') return { offered: false, reason: 'empty' };
    if (parseState === 'invalid') return { offered: false, reason: 'unparseable' };
    if (adminBlocked) return { offered: false, reason: 'admin-target' };
    return { offered: true, activate: true };
  }

  if (rule.status === 'INVALID') return { offered: false, reason: 'broken' };
  const availability = conditionSaveAvailability(facts);
  // Only a changed condition rests on the PUT fact: an untouched rule, or one whose name or
  // targets changed, is not marked Copy only.
  if (expressionChanged && !availability.available) {
    return { offered: false, reason: availability.reason };
  }
  if (standing === 'changed') return { offered: false, reason: 'changed-since' };
  if (standing === 'no-start') return { offered: false, reason: 'no-start' };
  if (parseState === 'empty') return { offered: false, reason: 'empty' };
  if (parseState === 'invalid') return { offered: false, reason: 'unparseable' };
  if (!changed) return { offered: false, reason: 'unchanged' };
  if (adminBlocked) return { offered: false, reason: 'admin-target' };
  return { offered: true, activate: rule.status === 'INACTIVE' };
}

/**
 * Whether **Copy expression** leads the strip: a write is withheld for a reason other than
 * `unchanged`. With nothing edited, nothing leads.
 */
export function copyLeads(gate: BuilderSaveGate): boolean {
  return !gate.offered && gate.reason !== 'unchanged';
}

/** A card on the builder rung that can carry a reason Save is withheld. */
export type BuilderCard = 'name' | 'condition' | 'targets';

/** How a card shows a withheld save. */
export type WithheldMark =
  /** The condition can be copied, never saved here: a **Copy only** badge with its reason. */
  | 'copy-only'
  /** A field the save needs is empty: a **Required** badge. */
  | 'required'
  /** The field's own error state already says it (the parse error, at its location). */
  | 'field-error'
  /** A finding row on the card already says it, with its fix (the admin-group block). */
  | 'finding';

/** Where one withheld reason shows. */
export interface WithheldHome {
  readonly card: BuilderCard;
  readonly mark: WithheldMark;
}

/** The reasons a **Copy only** badge carries. */
export type CopyOnlyReason = 'not-connected' | 'broken' | ConditionSaveBlock;

/**
 * Where each withheld reason shows. `changed-since` and `no-start` are the rung's own notice
 * (`DraftDriftNotice`), on no card. `unchanged` shows nowhere: with no edit there is
 * nothing to say, and **Copy expression** leading the strip is the whole answer.
 */
export const SAVE_WITHHELD_HOME: Readonly<Record<BuilderSaveWithheld, readonly WithheldHome[]>> = {
  'not-connected': [{ card: 'condition', mark: 'copy-only' }],
  broken: [{ card: 'condition', mark: 'copy-only' }],
  'put-unverified': [{ card: 'condition', mark: 'copy-only' }],
  'put-refused': [{ card: 'condition', mark: 'copy-only' }],
  empty: [{ card: 'condition', mark: 'required' }],
  unparseable: [{ card: 'condition', mark: 'field-error' }],
  unchanged: [],
  'changed-since': [],
  'no-start': [],
  'needs-name': [{ card: 'name', mark: 'required' }],
  'needs-targets': [{ card: 'targets', mark: 'required' }],
  'needs-name-and-targets': [
    { card: 'name', mark: 'required' },
    { card: 'targets', mark: 'required' },
  ],
  'admin-target': [{ card: 'targets', mark: 'finding' }],
};

/** What one card shows about a withheld save. */
export interface CardMark {
  /** Show **Required**. */
  readonly required: boolean;
  /** The **Copy only** reason, on the Condition card; `null` otherwise. */
  readonly copyOnly: CopyOnlyReason | null;
}

/** Input to {@link builderCardMarks}. */
export interface BuilderCardMarksInput {
  /** The gate's answer. */
  gate: BuilderSaveGate;
  /** Whether this is a new rule. */
  isNew: boolean;
  /** The draft's name. */
  name: string;
  /** The draft's target group ids. */
  groupIds: readonly string[];
  /** The condition's parse state. */
  parseState: RuleSourceState;
}

/** Whether a reason is one a **Copy only** badge carries. */
function isCopyOnly(reason: BuilderSaveWithheld): reason is CopyOnlyReason {
  return SAVE_WITHHELD_HOME[reason].some((home) => home.mark === 'copy-only');
}

/**
 * Each card's marks. The gate names only its first reason, so a new rule's **Required**
 * marks are read from the draft itself: every empty field a create needs is marked at once.
 */
export function builderCardMarks({
  gate,
  isNew,
  name,
  groupIds,
  parseState,
}: BuilderCardMarksInput): Readonly<Record<BuilderCard, CardMark>> {
  const homes = gate.offered ? [] : SAVE_WITHHELD_HOME[gate.reason];
  const requiredBy = (card: BuilderCard) =>
    homes.some((home) => home.card === card && home.mark === 'required');
  // An empty condition has nothing to copy, so it is Required alone.
  const copyOnly =
    !gate.offered && isCopyOnly(gate.reason) && parseState !== 'empty' ? gate.reason : null;
  return {
    name: { required: requiredBy('name') || (isNew && name.trim() === ''), copyOnly: null },
    condition: { required: requiredBy('condition') || parseState === 'empty', copyOnly },
    targets: {
      required: requiredBy('targets') || (isNew && groupIds.length === 0),
      copyOnly: null,
    },
  };
}

/**
 * Why the condition can be copied but not saved here: the **Copy only** badge's reason.
 *
 * @param reason - The copy-only reason.
 * @param facts - Defaults to `RULE_CONDITION_FACTS`; worded by `conditionSaveNotice`.
 */
export function copyOnlyReasonText(
  reason: CopyOnlyReason,
  facts: RuleConditionFacts = RULE_CONDITION_FACTS,
): string {
  switch (reason) {
    case 'not-connected':
      return 'No Okta tab is connected, so nothing here can be saved. Copy the expression instead.';
    case 'broken':
      return 'This rule is Broken. Okta can no longer evaluate it, so a changed condition is not saved here. Copy the expression into a new rule instead.';
    case 'put-unverified':
    case 'put-refused':
      return conditionSaveNotice(facts) ?? '';
  }
}

/**
 * The label for the way into the builder from a rule page's strip, and the builder's
 * crumb. **Edit condition** only where a changed condition can be saved.
 *
 * @param status - The rule's status. A Broken rule never saves.
 * @param facts - Defaults to `RULE_CONDITION_FACTS`.
 */
export function conditionEntryLabel(
  status: FormattedRule['status'],
  facts: RuleConditionFacts = RULE_CONDITION_FACTS,
): 'Edit condition' | 'Draft condition' {
  return status !== 'INVALID' && conditionSaveAvailability(facts).available
    ? 'Edit condition'
    : 'Draft condition';
}

/** The rules list's way into a new rule: its label and the `title` that says what it does. */
export function newRuleEntry(): { label: 'New rule' | 'Draft new rule'; title: string } {
  return RULE_BUILDER_EDITS_ENVELOPE
    ? { label: 'New rule', title: 'Write a new rule’s condition, name and target groups.' }
    : {
        label: 'Draft new rule',
        title:
          'Write a new rule’s condition and copy it into Okta. This panel does not set a new rule’s name or target groups yet.',
      };
}

/**
 * The builder rung's crumb: its entry's label, for an existing rule or a new one.
 *
 * @param ruleId - The rule being edited; `null` for a new rule.
 * @param rules - The loaded rules. A rule not among them reads as unsaveable.
 * @param facts - Defaults to `RULE_CONDITION_FACTS`.
 */
export function builderEntryLabel(
  ruleId: string | null,
  rules: readonly Pick<FormattedRule, 'id' | 'status'>[],
  facts: RuleConditionFacts = RULE_CONDITION_FACTS,
): string {
  if (ruleId === null) return newRuleEntry().label;
  return conditionEntryLabel(rules.find((r) => r.id === ruleId)?.status ?? 'INVALID', facts);
}
