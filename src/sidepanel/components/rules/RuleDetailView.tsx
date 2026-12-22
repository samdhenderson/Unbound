/**
 * @module sidepanel/components/rules/RuleDetailView
 * @description The rule detail rung: one rule's condition, the groups it feeds, who it alone
 * holds there, the rules it conflicts with, and a user check, under the rung's own `ActionBar`.
 *
 * @remarks
 * - It is a `DetailSection` stack, not tabbed panes: a rule has one condition and a few facts
 *   about it.
 * - It fetches nothing on arrival. Everything but the impact and the check is on the
 *   `FormattedRule` the list was rendering, so `RulesTab` pushes the rung straight from a row.
 * - Requests happen only when asked for, each quoting its cost: the impact read ("Held only by
 *   this rule"), a user checked against the rule, a target-group edit (`RuleTargetsEditor`)
 *   saved through the house `VerbRunner`, or a target group moved to another loaded rule
 *   (`RuleMovePicker`, `useRuleTargetMove`) through that same runner.
 */
import React, { useCallback, useMemo, useRef } from 'react';
import { AlertMessage, Rung, type GroupNameResolver } from '../shared';
import RuleActionBar from './RuleActionBar';
import RuleConditionSection from './RuleConditionSection';
import RuleTargetsEditor from './RuleTargetsEditor';
import RuleTargetsImpact from './RuleTargetsImpact';
import RuleConflictsSection from './RuleConflictsSection';
import RuleUserCheckSection from './RuleUserCheckSection';
import RuleLifecycleConfirms from './RuleLifecycleConfirms';
import UserPickerModal from '../qualification/UserPickerModal';
import VerbRunner from '../selection/run/VerbRunner';
import { useOktaApi } from '../../hooks/useOktaApi';
import { ruleImpactQuote } from './ruleImpactQuote';
import { useRuleImpact } from '../../hooks/useRuleImpact';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useRuleUserCheck } from '../../hooks/useRuleUserCheck';
import { useRuleTargetEdit } from '../../hooks/useRuleTargetEdit';
import { useRuleTargetRun } from './useRuleTargetRun';
import { useRuleTargetMove } from './useRuleTargetMove';
import { useRuleConditionFacts } from './builder/useRuleConditionFacts';
import { conditionSaveAvailability } from '../../selection/verbs/ruleCondition';
import { useRuleArrival, type RuleArrival } from './useRuleArrival';
import RuleMovePicker from './RuleMovePicker';
import type { FormattedRule } from '../../../shared/types';

/** Why the impact read stands down with no Okta tab. */
const NO_TAB_TEXT = 'No Okta admin tab is open in this window.';
/** Why there is nothing to read when every target is deleted. */
const NO_LIVE_TARGET_TEXT = 'Every target group was deleted.';
/** Why a Broken rule's impact is not read: no member counts as held by a rule Okta can't evaluate. */
const BROKEN_TEXT = 'Okta can no longer evaluate this rule.';

/** Props for {@link RuleDetailView}. */
export interface RuleDetailViewProps {
  /** The rule being browsed. */
  rule: FormattedRule;
  /** Okta org origin, scoping the rung's client (the org snapshot it reads). */
  oktaOrigin?: string | null;
  /**
   * Names the group ids inside the condition. Supplied by `RulesTab`, which owns
   * `useGroupNameResolver`. `rule.allGroupNamesMap` is the first source when the load path
   * populated it.
   */
  resolveGroupName?: GroupNameResolver;
  /**
   * The tab whose content script serves the rung's reads and writes. `null` (the default)
   * offers no user check and stands the impact read down.
   */
  targetTabId?: number | null;
  /** Whether the tab is visible. Gates the picker's search. Defaults to `true`. */
  isActive?: boolean;
  /** Whether the strip's More tier is open. */
  tierOpen: boolean;
  onTierOpenChange: (open: boolean) => void;
  /** True while a confirmed lifecycle write is in flight. */
  isLifecycleLoading?: boolean;
  /** Whether the activation confirm is armed. */
  isConfirmingActivate: boolean;
  onRequestActivate: () => void;
  onCancelActivate: () => void;
  onConfirmActivate: () => void;
  /** Whether the deactivation confirm is armed. */
  isConfirmingDeactivate?: boolean;
  /** Arm the deactivation confirm. */
  onRequestDeactivate: () => void;
  onCancelDeactivate?: () => void;
  onConfirmDeactivate?: () => void;
  /**
   * Reload the rules after a target-group write, so the rung states what Okta
   * now holds. With {@link RuleDetailViewProps.onResumeRule}, required for the
   * card to offer **Edit groups** at all.
   */
  onTargetsSaved?: () => void;
  /** Resume (activate) a rule an edit left paused. Required for **Edit groups**. */
  onResumeRule?: (ruleId: string) => void;
  /**
   * Every rule the tab has loaded: the destinations a target group can move
   * to, filtered in memory. Omitted, the edit rows offer no move.
   */
  rules?: readonly FormattedRule[];
  /** Open the condition builder on this rule. Omitted, the strip offers no builder. */
  onDraftCondition?: () => void;
  /** Whether a draft of this rule's condition is held. */
  hasConditionDraft?: boolean;
  /** Drop the held condition draft, from the *When* card's **Discard**. */
  onDiscardConditionDraft?: () => void;
  /** Defaults to `true`; pass `false` in a story, where there is nothing to scroll. */
  sticky?: boolean;
  /** A link's destination on this rule: a verb to land on arrival (`useRuleArrival`). */
  arrival?: RuleArrival | null;
  /** Called once {@link RuleDetailViewProps.arrival} has landed or been withheld. */
  onArrivalSpent?: () => void;
}

const noop = () => {};

/**
 * The rule detail rung.
 *
 * The header is not here: `RulesTab` keeps one `PageHeader` and feeds it {@link ruleIdentity}. It
 * states the rule's name, status (a Broken rule's one line included), id and counts, so this body
 * never repeats them.
 */
const RuleDetailView: React.FC<RuleDetailViewProps> = ({
  rule,
  oktaOrigin,
  resolveGroupName: resolveFromHost,
  targetTabId = null,
  isActive = true,
  tierOpen,
  onTierOpenChange,
  isLifecycleLoading,
  isConfirmingActivate,
  onRequestActivate,
  onCancelActivate,
  onConfirmActivate,
  isConfirmingDeactivate = false,
  onRequestDeactivate,
  onCancelDeactivate = noop,
  onConfirmDeactivate = noop,
  onTargetsSaved,
  onResumeRule,
  rules,
  onDraftCondition,
  hasConditionDraft,
  onDiscardConditionDraft,
  sticky = true,
  arrival = null,
  onArrivalSpent,
}) => {
  // Per-rule map first, host resolver second. `allGroupNamesMap` is populated
  // only when the rules were fetched with `resolveGroupNames: true` and the
  // org's group walk had rows, so a cold snapshot falls through to the resolver.
  const names = rule.allGroupNamesMap;
  const resolveGroupName = useMemo<GroupNameResolver>(
    () => (groupId: string) => names?.[groupId] ?? resolveFromHost?.(groupId),
    [names, resolveFromHost],
  );

  // A subject chosen ad hoc for this rule — the rung fetches nothing about
  // people until asked, and drops it on a rule change.
  const check = useRuleUserCheck({ rule, targetTabId, enabled: isActive });

  // The *Then add to groups* draft, and the run that saves it. `RulesTab` keys
  // this view by rule, so a different rule starts with a clean draft.
  const edit = useRuleTargetEdit(rule);
  // One client for the rung, handed to every hook that reads or writes rather than
  // each mounting its own: a second would be a second `wrapOperation` island, and
  // the ActivityBar's one cancel control could then target the wrong operation.
  const api = useOktaApi({ targetTabId, oktaOrigin: oktaOrigin ?? null });
  const targets = useRuleTargetRun({
    rule,
    edit,
    api,
    targetTabId,
    oktaOrigin,
    onTargetsSaved,
    onResumeRule,
  });
  const move = useRuleTargetMove({ rule, rules, targets, onTargetsSaved, onResumeRule });

  // Who this rule alone holds in its target groups: read only when asked. A deleted target
  // is not read: its row reads Deleted, and its failing read would abort the others.
  const { id, name, groupIds, groupNames, missingGroupIds, status } = rule;
  const read = useMemo(() => {
    const missing = new Set(missingGroupIds ?? []);
    const ids: string[] = [];
    const names: string[] = [];
    groupIds.forEach((groupId, index) => {
      if (missing.has(groupId)) return;
      ids.push(groupId);
      names.push(groupNames?.[index] ?? groupId);
    });
    return { ids, names };
  }, [groupIds, groupNames, missingGroupIds]);
  const impact = useRuleImpact(api.captureRuleImpact, `${id}:${read.ids.join(',')}`);
  const { open: openImpact } = impact;
  const impactUnavailable =
    status === 'INVALID' ? BROKEN_TEXT : targetTabId === null ? NO_TAB_TEXT : undefined;
  const impactReason = read.ids.length === 0 ? NO_LIVE_TARGET_TEXT : impactUnavailable;
  const canReadImpact = impactReason === undefined;
  const readImpact = useCallback(
    () => openImpact({ id, name, groupIds: read.ids, groupNames: read.names }),
    [openImpact, id, name, read],
  );
  const impactQuote = useMemo(() => ruleImpactQuote(read.ids.length), [read.ids.length]);

  // A link that starts the read brings it into view below the sticky bands and hands it focus.
  const impactBody = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const arriveAtImpact = useCallback(() => {
    readImpact();
    window.requestAnimationFrame(() => {
      const body = impactBody.current;
      body?.scrollIntoView?.({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
      body?.querySelector<HTMLElement>('[data-impact-read] button')?.focus({ preventScroll: true });
    });
  }, [readImpact, reduced]);

  const canSaveCondition =
    conditionSaveAvailability(useRuleConditionFacts()).available &&
    rule.status !== 'INVALID' &&
    targetTabId !== null;
  useRuleArrival({
    arrival,
    isActive,
    checkUser: check.checkUser,
    editCondition: canSaveCondition ? onDraftCondition : undefined,
    canEdit: targets.canEdit,
    beginEdit: edit.begin,
    previewImpact: canReadImpact ? arriveAtImpact : undefined,
    onSpent: onArrivalSpent,
  });

  return (
    <Rung
      strip={
        <RuleActionBar
          rule={rule}
          onEditCondition={onDraftCondition}
          hasConditionDraft={hasConditionDraft}
          tierOpen={tierOpen}
          onTierOpenChange={onTierOpenChange}
          isLifecycleLoading={isLifecycleLoading}
          onRequestActivate={onRequestActivate}
          onRequestDeactivate={onRequestDeactivate}
          sticky={sticky}
        />
      }
    >
      {/* An edit saved the groups and the resume did not land: the rule adds no
          one until it is turned back on, which is the one thing to do next. */}
      {targets.leftPaused && (
        <AlertMessage
          message={{ text: 'Groups saved. The rule is inactive.', type: 'danger' }}
          action={targets.resume ? { label: 'Activate rule', onClick: targets.resume } : undefined}
        />
      )}

      {targets.actorNotice && (
        <AlertMessage message={targets.actorNotice} onDismiss={targets.dismissActorNotice} />
      )}

      <RuleConditionSection
        rule={rule}
        result={check.verdict?.condition}
        resolveGroupName={resolveGroupName}
        hasDraft={hasConditionDraft && onDraftCondition !== undefined}
        onDiscardDraft={onDiscardConditionDraft}
      />

      <RuleTargetsEditor
        rule={rule}
        edit={edit}
        canEdit={targets.canEdit}
        onReview={targets.review}
        searchGroups={targets.searchGroups}
        onMove={move.open}
        flash={targets.flash}
        onFlashEnd={targets.endFlash}
        readOnlyBody={
          <RuleTargetsImpact
            groupIds={rule.groupIds}
            groupNames={rule.groupNames}
            missingGroupIds={rule.missingGroupIds}
            resolveGroupName={resolveGroupName}
            view={impact}
            quote={impactQuote}
            onRead={readImpact}
            onCancel={impact.cancel}
            unavailableReason={impactReason}
            bodyRef={impactBody}
          />
        }
      />

      <RuleConflictsSection ruleId={rule.id} conflicts={rule.conflicts} />

      {check.openPicker && (
        <RuleUserCheckSection
          chosen={check.chosen}
          subject={check.subject}
          verdict={check.verdict}
          resolveGroupName={resolveGroupName}
          onChoose={check.openPicker}
          onCheck={check.check}
          onRetry={check.retry}
        />
      )}

      <RuleLifecycleConfirms
        rule={rule}
        resolveGroupName={resolveGroupName}
        isConfirmingActivate={isConfirmingActivate}
        onCancelActivate={onCancelActivate}
        onConfirmActivate={onConfirmActivate}
        isConfirmingDeactivate={isConfirmingDeactivate}
        onCancelDeactivate={onCancelDeactivate}
        onConfirmDeactivate={onConfirmDeactivate}
        impact={impact}
        impactQuote={impactQuote}
        onReadImpact={readImpact}
        onCancelImpact={impact.cancel}
        impactUnavailableReason={impactReason}
        writeUnavailableReason={targetTabId === null ? NO_TAB_TEXT : undefined}
      />

      <UserPickerModal picker={check.picker} title="Check user" />

      <RuleMovePicker {...move.picker} />

      <VerbRunner run={targets.run} basket={targets.basket} />
    </Rung>
  );
};

export default RuleDetailView;
