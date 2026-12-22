/**
 * @module sidepanel/selection/verbs/ruleConditionOutcome
 * @description The sentences a rule-condition save and a rule create state: the confirm's
 * predicted impact and membership consequence, the running stage's step labels, and what the
 * results say happened.
 *
 * @remarks
 * - Pure. Every function here reads a code (a {@link RuleEditResult}, a {@link RuleCreateResult},
 *   a preview's withheld reason, a fact's state) and returns copy. Nothing reads a sentence back
 *   (`docs/claims.md`).
 * - The confirm's impact comes only from a preview the reader ran on the very condition being
 *   saved. With no preview, or one run on different text, it says so and predicts nothing.
 * - Who leaves rests on `conditionEditRemovesNonMatching` in `shared/rules/ruleConditionFacts`.
 *   While that fact is pending, the line names the absence.
 * - An unconfirmed write is said as unconfirmed, never as failed.
 * - Step labels carry ids and counts only, never a name or an expression.
 *
 * @see docs/rule-builder.md
 */
import { MAX_PREVIEW_USERS } from '@/shared/rules/builder/preview/previewInputs';
import { pluralize, type NounForms } from '@/shared/utils/plural';
import type { RuleRejection } from '../../hooks/useOktaApi/ruleWrites';
import {
  diffGroupIds,
  sameGroupSet,
  type BlockReason,
  type RuleCreateStep,
} from '@/shared/rules/ruleEdit';
import type { RuleEditStep } from '@/shared/rules/ruleEdit';
import type {
  GainLose,
  GainLoseWithheldReason,
  MemberLossUndeterminedReason,
} from '@/shared/rules/builder/preview/stepDown';
import {
  RULE_CONDITION_FACTS,
  conditionEditConsequence,
  nonMatchingConsequence,
  type RemovalMoment,
  type RuleConditionFacts,
} from '@/shared/rules/ruleConditionFacts';
import type {
  RuleCreateResult,
  RuleEditExpected,
  RuleEditResult,
  RuleEditState,
  StepStatus as ReportStatus,
} from '../../hooks/ruleEditRun';
import type { ExclusionDrift, RuleBaseline } from '@/shared/rules/ruleBaseline';
import type { StepLine, StepStatus, VerbStatus } from './types';
import { BLOCK_SENTENCE, driftLines, joinNames } from './ruleTargetsOutcome';

const TARGET_GROUP: NounForms = { one: 'target group', other: 'target groups' };
const GROUP: NounForms = { one: 'group', other: 'groups' };
const USER: NounForms = { one: 'user', other: 'users' };
const PERSON: NounForms = { one: 'person', other: 'people' };
const MEMBER: NounForms = { one: 'member', other: 'members' };

/**
 * A next step the results may offer. A code; the label lives in
 * {@link CONDITION_FOLLOW_UP_COPY}.
 *
 * - `undo`: write the previous definition back (a recorded history entry).
 * - `resume`: turn the rule back on after a resume that did not land.
 * - `activate`: turn on a rule that was asked to turn on and did not.
 * - `review`: reload the rule (or the rule list) and look at what Okta holds.
 * - `back-to-edit`: close the results; the draft is still in the builder.
 * - `open-rule`: open the rule a create made.
 */
export type RuleConditionFollowUpKind =
  'undo' | 'resume' | 'activate' | 'review' | 'back-to-edit' | 'open-rule';

/** The control each follow-up renders as. */
export const CONDITION_FOLLOW_UP_COPY: Record<
  RuleConditionFollowUpKind,
  { label: string; tone: 'primary' | 'secondary'; icon?: 'refresh' | 'bolt' }
> = {
  undo: { label: 'Undo', tone: 'secondary', icon: 'refresh' },
  resume: { label: 'Activate rule', tone: 'primary', icon: 'bolt' },
  activate: { label: 'Activate rule', tone: 'primary', icon: 'bolt' },
  review: { label: 'Review rule', tone: 'secondary' },
  'back-to-edit': { label: 'Back to edit', tone: 'secondary' },
  'open-rule': { label: 'Open rule', tone: 'secondary' },
};

/** What the results say, as codes and copy. */
export interface DescribedConditionRun {
  status: VerbStatus;
  summary: string;
  lines: string[];
  followUps: RuleConditionFollowUpKind[];
}

/** Why a plan refuses, keyed by its code, worded for a whole-rule edit. */
export const CONDITION_BLOCK_SENTENCE: Record<BlockReason, string> = {
  ...BLOCK_SENTENCE,
  broken: 'This rule is Broken. Okta can no longer evaluate it, so this edit was not sent.',
  unchanged: 'Nothing changed.',
};

/** The confirm's line for a rule that is and stays inactive. */
export const CONDITION_INACTIVE_SENTENCE =
  'The rule is Inactive and stays Inactive. Saving adds and removes no one; that happens when the rule is activated.';

/** The confirm's line when Okta's version moved and nothing the edit rests on did. */
export const CONDITION_LATER_VERSION_SENTENCE =
  'Okta records a later update to this rule. Its name, condition, target groups and exclusions are the ones this draft started from.';

/** The pause sentence, shown in a confirm whose plan pauses the rule. */
export const CONDITION_PAUSE_SENTENCE =
  'This rule is deactivated while it is saved. Users who are new or changed in that time aren’t evaluated until it is active again.';

/** The impact the builder's preview found for one target group. */
export interface PreviewTargetImpact {
  /** The target group's id. */
  groupId: string;
  /** Joiners and leavers, from `shared/rules/builder/preview/stepDown.gainLose`. */
  gainLose: GainLose;
}

/**
 * A preview the reader ran, as the confirm quotes it. Built by the builder from
 * its step-down and per-target `gainLose`; cleared there on every edit.
 */
export interface PreviewCounts {
  /** The exact condition text the preview evaluated. Compared byte for byte. */
  expression: string;
  /** Users the preview evaluated. */
  checked: number;
  /** One entry per target group the preview compared. */
  targets: readonly PreviewTargetImpact[];
  withheld?: undefined;
}

/** A preview the reader ran that has no answer to quote. It carries no count. */
export interface PreviewOverCap {
  /** The exact condition text the preview searched for. Compared byte for byte. */
  expression: string;
  /** The search matched more people than a preview reads (`MAX_PREVIEW_USERS`). */
  withheld: 'search-over-cap';
}

/** What a preview hands the confirm: its counts, or why it has none. */
export type PreviewSummary = PreviewCounts | PreviewOverCap;

/** Why a joiner or leaver count is withheld, as the clause after the dash. */
export const WITHHELD_REASON: Record<GainLoseWithheldReason, string> = {
  'population-incomplete': 'the preview did not read every candidate user',
  'unevaluable-rows': 'some users could not be evaluated against this condition here',
  'status-scope-unverified': 'which user statuses Okta rules reach has not been verified',
  'members-incomplete': 'the group’s members were not read in full',
  'removal-unverified':
    'what Okta does with existing members after a condition change has not been verified',
  'removal-deferred-to-user-update':
    'Okta removes them at each user’s next profile update, not at reactivation',
  'okta-keeps-members': 'Okta keeps them in the group',
};

/** Why one member's departure is not predicted, as the clause after the dash. */
export const UNDETERMINED_REASON: Record<MemberLossUndeterminedReason, string> = {
  'membership-attribution-unknown': 'Okta did not say which rule added them',
  'other-source-unverified':
    'this rule added them, and what Okta does with someone who is also in the group by hand or through another rule has not been verified',
  'rule-unevaluable-after': 'another rule on the group could not be evaluated for them',
};

/** The leaver reasons the membership consequence line already states. */
const REMOVAL_REASONS: ReadonlySet<GainLoseWithheldReason> = new Set([
  'removal-unverified',
  'removal-deferred-to-user-update',
  'okta-keeps-members',
]);

/** A group's name, or its id when no name was loaded. */
function nameOf(id: string, names: Readonly<Record<string, string>>): string {
  return names[id] ?? id;
}

/** The preview's counts, when it has any and they apply to `expression`; `null` otherwise. */
function applicable(
  prediction: PreviewSummary | null | undefined,
  expression: string,
): PreviewCounts | null {
  if (!prediction || prediction.withheld !== undefined) return null;
  return prediction.expression === expression ? prediction : null;
}

/** Input to {@link predictionLines}. */
export interface PredictionInput {
  /** The condition being saved. */
  expression: string;
  /** The target groups the save leaves, in plan order. */
  groupIds: readonly string[];
  /** Display names by id. */
  names: Readonly<Record<string, string>>;
  /** The write leaves the rule inactive, so nobody moves until it is activated. */
  staysInactive?: boolean;
}

/**
 * The confirm's predicted-impact lines: who joins and who leaves each target
 * group, each count asserted or withheld with its reason. With no preview, or
 * one run on different text, a single line says nothing is predicted and why.
 *
 * @param prediction - The preview, if one was run.
 */
export function predictionLines(
  prediction: PreviewSummary | null | undefined,
  { expression, groupIds, names, staysInactive = false }: PredictionInput,
): string[] {
  if (!prediction) {
    return ['No preview was run, so who this change adds or removes is not predicted.'];
  }
  if (prediction.expression !== expression) {
    return [
      'The preview was run on a different condition, so who this change adds or removes is not predicted.',
    ];
  }
  if (prediction.withheld !== undefined) {
    return [
      `The preview’s search matches more than ${MAX_PREVIEW_USERS.toLocaleString()} people, so who this change adds or removes is not predicted.`,
    ];
  }
  const byGroup = new Map(prediction.targets.map((t) => [t.groupId, t.gainLose]));
  const checked = `The preview checked ${pluralize(prediction.checked, USER)}.`;
  const lines = [
    staysInactive
      ? `${checked} These changes happen when the rule is activated, not on save.`
      : checked,
  ];
  for (const id of groupIds) {
    const name = nameOf(id, names);
    const impact = byGroup.get(id);
    if (!impact) {
      lines.push(`${name}: not previewed, so who joins or leaves is not predicted.`);
      continue;
    }
    const { gain, lose } = impact;
    if (gain.state === 'withheld' && lose.state === 'withheld' && gain.reason === lose.reason) {
      lines.push(
        `${name}: who joins or leaves is not predicted — ${WITHHELD_REASON[gain.reason]}.`,
      );
      continue;
    }
    lines.push(
      gain.state === 'known'
        ? `${name}: ${gain.userIds.length === 0 ? 'no one joins' : `${pluralize(gain.userIds.length, PERSON)} ${gain.userIds.length === 1 ? 'joins' : 'join'}`}.`
        : `${name}: who joins is not predicted — ${WITHHELD_REASON[gain.reason]}.`,
    );
    if (lose.state === 'withheld') {
      if (!REMOVAL_REASONS.has(lose.reason)) {
        lines.push(`${name}: who leaves is not predicted — ${WITHHELD_REASON[lose.reason]}.`);
      }
      continue;
    }
    // "No one leaves" is claimed only when every member was decided.
    if (lose.leaving.length > 0 || lose.undetermined.length === 0)
      lines.push(
        `${name}: ${lose.leaving.length === 0 ? 'no one leaves' : `${pluralize(lose.leaving.length, PERSON)} ${lose.leaving.length === 1 ? 'leaves' : 'leave'}`}.`,
      );
    const tally = new Map<MemberLossUndeterminedReason, number>();
    for (const u of lose.undetermined) tally.set(u.reason, (tally.get(u.reason) ?? 0) + 1);
    for (const [reason, n] of tally) {
      lines.push(
        `${name}: whether ${pluralize(n, MEMBER)} ${n === 1 ? 'leaves' : 'leave'} is not predicted — ${UNDETERMINED_REASON[reason]}.`,
      );
    }
  }
  return lines;
}

/**
 * What a condition change does to people the rule already added. Counted only
 * when the preview predicted every target's leavers; otherwise the fact's
 * count-free sentence, which, while the fact is pending, names the absence.
 *
 * @param prediction - The preview, if one was run.
 * @param expression - The condition being saved.
 * @param groupIds - The target groups the save leaves.
 * @param facts - Defaults to `RULE_CONDITION_FACTS`.
 * @param moment - Which activation removes them.
 */
export function membershipLine(
  prediction: PreviewSummary | null | undefined,
  expression: string,
  groupIds: readonly string[],
  facts: RuleConditionFacts = RULE_CONDITION_FACTS,
  moment: RemovalMoment = 'reactivated',
): string {
  const preview = applicable(prediction, expression);
  if (preview) {
    const leaving = new Set<string>();
    let complete = true;
    for (const id of groupIds) {
      const lose = preview.targets.find((t) => t.groupId === id)?.gainLose.lose;
      if (lose?.state !== 'predicted' || lose.undetermined.length > 0) {
        complete = false;
        break;
      }
      for (const userId of lose.leaving) leaving.add(userId);
    }
    if (complete) return nonMatchingConsequence(leaving.size, facts, moment);
  }
  return conditionEditConsequence(facts, moment);
}

/**
 * The running stage's label for one edit step.
 *
 * @param step - Which write.
 * @param status - Where it stands.
 * @param ruleId - The rule's id. Identifiers only.
 */
export function editStepLabel(step: RuleEditStep, status: StepStatus, ruleId: string): string {
  switch (step) {
    case 'pause':
      return {
        waiting: `Deactivate ${ruleId}`,
        active: `Deactivating ${ruleId}…`,
        done: `Deactivated ${ruleId}`,
        unknown: `Deactivating ${ruleId} — Okta didn’t confirm it`,
        rejected: `Okta didn’t deactivate ${ruleId}`,
      }[status];
    case 'save':
      return {
        waiting: `Save ${ruleId}`,
        active: `Saving ${ruleId}…`,
        done: `Saved ${ruleId}`,
        unknown: `Saving ${ruleId} — Okta didn’t confirm it`,
        rejected: `Okta rejected the save of ${ruleId}`,
      }[status];
    case 'resume':
      return {
        waiting: 'Activate — starts after the save',
        active: `Activating ${ruleId}…`,
        done: `Activated ${ruleId}`,
        unknown: `Activating ${ruleId} — Okta didn’t confirm it`,
        rejected: `Okta didn’t activate ${ruleId}`,
      }[status];
  }
}

/**
 * The running stage's label for one create step. The rule has no id until
 * Okta returns one, so the labels name the step alone.
 *
 * @param step - Which write.
 * @param status - Where it stands.
 * @param groupCount - How many target groups the create sends.
 */
export function createStepLabel(
  step: RuleCreateStep,
  status: StepStatus,
  groupCount: number,
): string {
  const groups = pluralize(groupCount, TARGET_GROUP);
  if (step === 'create') {
    return {
      waiting: `Create the rule with ${groups}`,
      active: `Creating the rule with ${groups}…`,
      done: `Created the rule with ${groups}`,
      unknown: 'Creating the rule — Okta didn’t confirm it',
      rejected: 'Okta rejected the rule',
    }[status];
  }
  return {
    waiting: 'Activate — starts after the create',
    active: 'Turning the rule on…',
    done: 'Turned the rule on',
    unknown: 'Turning the rule on — Okta didn’t confirm it',
    rejected: 'Okta didn’t turn the rule on',
  }[status];
}

/**
 * A step list as it stands.
 *
 * @param steps - Each planned step and where it stands, in run order.
 * @param label - The label for one step at one status.
 */
export function stepLinesOf<S extends string>(
  steps: readonly { step: S; status: StepStatus }[],
  label: (step: S, status: StepStatus) => string,
): StepLine[] {
  return steps.map(({ step, status }) => ({ id: step, label: label(step, status), status }));
}

/** A rule status as the panel names it. */
const STATUS_WORD = { ACTIVE: 'Active', INACTIVE: 'Inactive', INVALID: 'Broken' } as const;

/**
 * What a rule holds now against what the draft started from, for a refusal.
 *
 * @param now - The rule as Okta holds it.
 * @param expected - What the draft started from.
 * @param names - Display names by id.
 * @param exclusions - How the exclusions compare.
 */
export function conditionDriftLines(
  now: Pick<RuleBaseline, 'groupIds' | 'name' | 'expression'>,
  expected: RuleEditExpected,
  names: Readonly<Record<string, string>>,
  exclusions: ExclusionDrift = 'same',
): string[] {
  const all = driftLines(now, expected, 'This draft started from', names);
  // The first line counts target groups, which says nothing when they are the same.
  const lines = sameGroupSet(now.groupIds, expected.groupIds) ? all.slice(1) : all;
  if (expected.expression !== undefined && now.expression !== expected.expression) {
    lines.push(
      'The condition was edited in Okta since.',
      now.expression === null
        ? 'The rule now has no condition.'
        : `Condition now in Okta: ${now.expression}`,
    );
  }
  if (exclusions === 'changed') lines.push('Who the rule excludes was changed in Okta since.');
  if (exclusions === 'unknown') {
    lines.push(
      'The rule was updated in Okta since, and who it excluded when this draft began was not loaded, so whether that changed is not known.',
    );
  }
  return lines;
}

/**
 * The line a structured rejection earns, in our words. Never Okta's text: its
 * `errorCauses` are prose, and a 400 does not say which field failed.
 */
function rejectionLines(rejection: RuleRejection | undefined): string[] {
  return rejection === 'validation'
    ? [
        'Okta’s validation refused it (400). Check the rule’s name, its expression and its target groups.',
      ]
    : [];
}

/** The sentence for a rule whose definition was saved and that is not on as asked. */
function notOnLine(
  state:
    | 'paused'
    | 'paused-cancelled'
    | 'unknown'
    | 'activation-rejected'
    | 'activation-cancelled'
    | 'activation-unknown',
): string {
  switch (state) {
    case 'paused':
      return 'Okta rejected activating the rule again, so it is inactive and adds no one until it is activated.';
    case 'unknown':
      return 'Okta didn’t confirm activating the rule again. Activate rule turns it on whether or not that landed.';
    case 'paused-cancelled':
      return 'Cancelled before the rule was activated again, so it is Inactive and adds no one until it is activated.';
    case 'activation-cancelled':
      return 'Cancelled before the rule was turned on, so it is Inactive and adds no one until it is activated.';
    case 'activation-rejected':
      return 'Okta rejected turning the rule on, so it is Inactive and adds no one until it is activated.';
    case 'activation-unknown':
      return 'Okta didn’t confirm turning the rule on. Activate rule turns it on whether or not that landed.';
  }
}

/** Which {@link notOnLine} an asked-for activation that did not land earns. */
function activationState(
  resume: { status: ReportStatus; stopped?: true } | undefined,
): 'activation-unknown' | 'activation-cancelled' | 'activation-rejected' {
  if (resume?.status === 'unknown') return 'activation-unknown';
  return resume?.stopped ? 'activation-cancelled' : 'activation-rejected';
}

/** Input to {@link describeConditionEdit}. */
export interface DescribeConditionEditInput {
  /** The rule's name as loaded. */
  ruleName: string;
  /** Whether the rule was active when the preflight read it. */
  wasActive: boolean;
  /** Whether the run asked an inactive rule to turn on. */
  activate: boolean;
  /** Display names by id. */
  names: Readonly<Record<string, string>>;
}

/** The past-tense lines for what a saved edit changed. */
function changedLines(
  before: RuleEditState,
  after: RuleEditState,
  expressionChanged: boolean,
  names: Readonly<Record<string, string>>,
): string[] {
  const lines: string[] = [];
  if (expressionChanged) lines.push('The condition was replaced.');
  if (after.name !== before.name) lines.push(`Renamed from ${before.name} to ${after.name}.`);
  const { added, removed } = diffGroupIds(before.groupIds, after.groupIds);
  if (added.length > 0) {
    lines.push(`${pluralize(added.length, GROUP)} added: ${joinNames(added, names)}.`);
  }
  if (removed.length > 0) {
    lines.push(`${pluralize(removed.length, GROUP)} removed: ${joinNames(removed, names)}.`);
  }
  return lines;
}

/**
 * What an edit's results say.
 *
 * @param result - What `executeRuleEdit` reported.
 */
export function describeConditionEdit(
  result: RuleEditResult,
  { ruleName, wasActive, activate, names }: DescribeConditionEditInput,
): DescribedConditionRun {
  switch (result.kind) {
    case 'unreadable':
      return {
        status: 'refused',
        summary: 'Nothing changed. The rule could not be read before saving, so nothing was sent.',
        lines: [],
        followUps: ['back-to-edit'],
      };
    case 'changed-since':
      return {
        status: 'refused',
        summary: result.statusNow
          ? `Nothing changed. This rule is now ${STATUS_WORD[result.statusNow]} in Okta, which was not so when you confirmed. Save again to see what the save does now.`
          : 'Nothing changed. This rule changed in Okta after this draft began, so nothing was overwritten.',
        lines: conditionDriftLines(result.current, result.expected, names, result.exclusions),
        followUps: ['review', 'back-to-edit'],
      };
    case 'blocked':
      return {
        status: 'refused',
        summary: CONDITION_BLOCK_SENTENCE[result.reason],
        lines: [],
        followUps: ['back-to-edit'],
      };
    case 'ran':
      break;
  }

  const { before, after, ruleStatus, steps, definition, entry, expressionChanged } = result;
  const pause = steps.find((s) => s.step === 'pause');
  const save = steps.find((s) => s.step === 'save');
  const resume = steps.find((s) => s.step === 'resume');
  // An inactive rule asked to turn on whose activation did not land.
  const activationMissed =
    !pause &&
    activate &&
    resume !== undefined &&
    resume.status !== 'done' &&
    definition !== 'unchanged';
  const what = expressionChanged ? `the condition on ${ruleName}` : ruleName;

  /** Why a rule left off is off, told from the resume step's own report. */
  const offLine = (state: 'paused' | 'unknown') =>
    notOnLine(state === 'paused' && resume?.stopped ? 'paused-cancelled' : state);

  if (definition === 'mismatch') {
    return {
      status: 'partly-done',
      summary: `Okta stored a different condition on ${ruleName} than the one sent. ${
        pause
          ? 'The rule was left Inactive, so the stored condition adds no one.'
          : 'The rule is still Inactive, so the stored condition adds no one.'
      }`,
      lines: [
        after.expression === null
          ? 'Okta stored no condition.'
          : `Condition Okta stored: ${after.expression}`,
        ...changedLines(before, after, false, names),
        ...(entry
          ? [
              'Undo writes the previous definition back. The rule stays Inactive until it is activated.',
            ]
          : []),
      ],
      followUps: [...(entry ? (['undo'] as const) : []), 'review', 'back-to-edit'],
    };
  }

  if (definition === 'saved') {
    const lines = changedLines(before, after, expressionChanged, names);
    if (!pause && save && ruleStatus === 'as-before' && !activationMissed) {
      lines.push('The rule is Inactive, so no one was added or removed.');
    }
    const undo: RuleConditionFollowUpKind[] = entry ? ['undo'] : [];
    if (activationMissed) {
      return {
        status: 'partly-done',
        summary: `Saved ${what}. ${notOnLine(activationState(resume))}`,
        lines,
        followUps: ['activate', ...undo],
      };
    }
    if (ruleStatus === 'paused' || ruleStatus === 'unknown') {
      return {
        status: 'partly-done',
        summary: `Saved ${what}. ${offLine(ruleStatus)}`,
        lines,
        followUps: ['resume', ...undo],
      };
    }
    return {
      status: 'done',
      summary:
        ruleStatus === 'activated' ? `Saved ${what} and turned the rule on.` : `Saved ${what}.`,
      lines,
      followUps: undo,
    };
  }

  const resumeFollowUp: RuleConditionFollowUpKind[] =
    ruleStatus === 'paused' || ruleStatus === 'unknown' ? ['resume'] : [];

  if (definition === 'unknown') {
    return {
      status: 'partly-done',
      summary: `Okta didn’t confirm saving ${ruleName}, so whether it changed is not known. Review rule reloads it and shows what Okta holds.`,
      lines: ruleStatus === 'paused' || ruleStatus === 'unknown' ? [offLine(ruleStatus)] : [],
      followUps: [...resumeFollowUp, 'review'],
    };
  }

  // A pause Okta did not confirm, or refused, was sent: that is told below.
  if (save?.stopped && !(pause && (pause.status === 'unknown' || pause.status === 'rejected'))) {
    return ruleStatus === 'paused'
      ? {
          status: 'partly-done',
          summary:
            'Cancelled. The edit was not sent, so the rule keeps its previous definition. It was deactivated first and is now Inactive, so it adds no one until it is activated.',
          lines: [],
          followUps: ['resume', 'back-to-edit'],
        }
      : {
          status: 'partly-done',
          summary: `Cancelled before anything was sent. The rule is unchanged and is ${wasActive ? 'Active' : 'Inactive'}.`,
          lines: [],
          followUps: ['back-to-edit'],
        };
  }

  // Nothing was saved. Say which write stopped it.
  if (pause && pause.status !== 'done') {
    return pause.status === 'unknown'
      ? {
          status: 'partly-done',
          summary:
            'Nothing was saved. Okta didn’t confirm deactivating the rule, so the edit was not sent. Activate rule turns it back on whether or not the deactivation landed.',
          lines: [],
          followUps: ['resume', 'back-to-edit'],
        }
      : {
          status: 'partly-done',
          summary: 'Nothing changed. Okta didn’t deactivate the rule, so the edit was not sent.',
          lines: [],
          followUps: ['back-to-edit'],
        };
  }

  const tail =
    ruleStatus === 'paused' || ruleStatus === 'unknown'
      ? `. ${offLine(ruleStatus)}`
      : ` and is ${wasActive ? 'Active' : 'Inactive'}.`;
  return {
    status: 'partly-done',
    summary: `Nothing changed. Okta rejected the edit, and the rule keeps its previous definition${tail}`,
    lines: rejectionLines(save?.rejection),
    followUps: ['back-to-edit', ...resumeFollowUp],
  };
}

/** Input to {@link describeRuleCreate}. */
export interface DescribeRuleCreateInput {
  /** The new rule's name. */
  ruleName: string;
  /** Whether the run asked for the rule to be turned on. */
  activate: boolean;
}

/**
 * What a create's results say.
 *
 * @param result - What `executeRuleCreate` reported.
 */
export function describeRuleCreate(
  result: RuleCreateResult,
  { ruleName, activate }: DescribeRuleCreateInput,
): DescribedConditionRun {
  if (result.kind === 'blocked') {
    return {
      status: 'refused',
      summary: CONDITION_BLOCK_SENTENCE[result.reason],
      lines: [],
      followUps: ['back-to-edit'],
    };
  }
  switch (result.created) {
    case 'not-created':
      if (result.steps.some((s) => s.step === 'create' && s.stopped)) {
        return {
          status: 'partly-done',
          summary: 'Cancelled before anything was sent. No rule was created.',
          lines: [],
          followUps: ['back-to-edit'],
        };
      }
      return {
        status: 'partly-done',
        summary: `Nothing was created. Okta rejected the rule ${ruleName}.`,
        lines: rejectionLines(result.steps.find((s) => s.step === 'create')?.rejection),
        followUps: ['back-to-edit'],
      };
    case 'unknown':
      return {
        status: 'partly-done',
        summary: `Okta didn’t confirm creating ${ruleName}, so whether it exists is not known. Review rule reloads the rules and shows what Okta holds.`,
        lines: [],
        followUps: ['review'],
      };
    case 'created':
      break;
  }
  if (result.ruleStatus === 'active') {
    return {
      status: 'done',
      summary: `Created ${ruleName} and turned it on.`,
      lines: [],
      followUps: ['open-rule'],
    };
  }
  if (!activate) {
    return {
      status: 'done',
      summary: `Created ${ruleName}. It is Inactive and adds no one until it is activated.`,
      lines: [],
      followUps: ['open-rule'],
    };
  }
  return {
    status: 'partly-done',
    summary: `Created ${ruleName}. ${notOnLine(activationState(result.steps.find((s) => s.step === 'resume')))}`,
    lines: [],
    followUps: ['activate', 'open-rule'],
  };
}
