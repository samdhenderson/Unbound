/**
 * @module sidepanel/components/rules/builder/RuleBuilderView
 * @description The builder rung: a group-rule condition as editable text, with the rule's
 * envelope (name, target groups, exclusions), the draft's lint findings, and the **Save** or
 * **Create** that writes it through the house `VerbRunner`.
 *
 * @remarks
 * - The header is not here: `RulesTab` feeds its one `PageHeader` `ruleBuilderIdentity`, which
 *   names the rule (or says it is new). The body is four cards, the same for a new rule and an
 *   existing one ({@link RuleEnvelopeSection}): **Name**, **Condition** ({@link ConditionEditor}),
 *   **Added to** and **Except**. The envelope is staged in the same draft as the text
 *   ({@link useBuilderEnvelope}).
 * - The text lives in the tab's draft store (`useRuleDrafts`), so this rung can unmount and come
 *   back with the admin's text intact. Logic lives in {@link useRuleBuilder}. On an existing rule
 *   the starting text is the rule as Okta holds it, read once when the rung opens
 *   (`useLoadedRawRule`), so a rule the list formats without its raw condition is still edited
 *   against what Okta holds.
 * - The editor completes as you type (profile attributes after `user.`, dialect functions on a
 *   bare identifier) through {@link useExpressionSuggestions}, with the list in flow beneath the
 *   field ({@link SuggestionList}). Beneath that sit the condition's lint findings
 *   ({@link RuleLintList}, driven by {@link useRuleLint}), each with its location and, where one
 *   exists, its fix. The envelope's findings show beside the envelope's fields instead. One schema
 *   query ({@link useBuilderSchema}) feeds both.
 * - Every edit, from either editor or a lint fix, records an undo entry in the draft's history
 *   ({@link useDraftHistoryControls}), which a discard or a save clears.
 * - The strip ({@link RuleBuilderActionBar}) holds **Save** (or **Create**), **Copy expression**,
 *   **Undo edit** and **Redo edit**, and **Discard draft** behind More. Save runs through
 *   {@link useBuilderSave} and the house `VerbRunner`, and is offered only when
 *   `ruleBuilderSave.builderSaveGate` says so. While it is withheld for a cause, Copy leads, and the card
 *   that causes it carries the reason (`ruleBuilderSave.SAVE_WITHHELD_HOME`): **Copy only**,
 *   **Required**, or the field's own error. Copy works whatever the text, unparseable included.
 * - **Who this catches** follows the cards.
 */
import React, { useMemo, useState } from 'react';
import { AlertMessage, Rung, type GroupNameResolver } from '../../shared';
import VerbRunner from '../../selection/run/VerbRunner';
import AuditLogUndoModal from '../../AuditLogUndoModal';
import type { PreviewSummary } from '../../../selection/verbs/ruleConditionOutcome';
import type { FormattedRule } from '../../../../shared/types';
import type { OktaUserProfileSchema } from '../../../../shared/schemas/okta';
import type { RuleDraftKey, RuleDrafts } from './useRuleDrafts';
import { useRuleBuilder } from './useRuleBuilder';
import { useExpressionSuggestions } from './useExpressionSuggestions';
import { useBuilderSchema } from './useBuilderSchema';
import { useRuleLint, useRuleLintContext } from './useRuleLint';
import { useConditionMode } from './useConditionMode';
import ConditionEditor from './ConditionEditor';
import RulePreviewSection, { type RulePreviewHost } from './preview/RulePreviewSection';
import type { HeldPopulation } from '../../../../shared/rules/builder/lint';
import RuleBuilderActionBar, { type DraftChange } from './RuleBuilderActionBar';
import { useKnownRule, type RuleBuilderSaveHost } from './useRuleConditionRun';
import { useBuilderSave } from './useBuilderSave';
import { copyLeads } from './ruleBuilderSave';
import { useRuleConditionFacts } from './useRuleConditionFacts';
import { isEnvelopeFinding, useBuilderEnvelope } from './useBuilderEnvelope';
import RuleEnvelopeSection from './RuleEnvelopeSection';
import DraftDriftNotice from './DraftDriftNotice';
import { useDraftHistory, useDraftHistoryControls, type DraftHistory } from './useDraftHistory';
import { useRuleGroupSearch } from '../useRuleGroupSearch';
import { useOrgEntityIndexIfMounted } from '../../../contexts/OrgEntityIndexContext';

/** Props for {@link RuleBuilderView}. */
export interface RuleBuilderViewProps {
  /** Which draft this rung edits. */
  draftKey: RuleDraftKey;
  /** The rule being drafted against, re-resolved against the live list; `null` for a new rule. */
  rule: FormattedRule | null;
  /** The tab's draft store, which outlives this rung. */
  drafts: RuleDrafts;
  /** The tab's group-name resolver, asked after the rule's own name map. */
  resolveGroupName?: GroupNameResolver;
  /** Ask the resolver for the ids the read-back is about to print. */
  requestGroupNames?: (groupIds: readonly string[]) => void;
  /** Whether the tab is on screen; gates the name requests and the schema fetch. Defaults to `true`. */
  isActive?: boolean;
  /**
   * Fetch the org's profile schema, which names the attributes `user.` completes
   * to. Omitted when no Okta tab is connected: Okta's base attributes are offered.
   */
  getUserProfileSchema?: () => Promise<OktaUserProfileSchema | null>;
  /** The Okta org origin, which keys the cached schema and the snapshot's groups. */
  oktaOrigin?: string | null;
  /** The org's loaded group rules, which the duplicate, cascade and name lints read. */
  rules?: readonly FormattedRule[];
  /** The live Okta tab, for the preview. Omitted (a story, a test): no preview section. */
  previewHost?: RulePreviewHost;
  /** The write side, for Save and Create. Omitted: the rung drafts and copies only. */
  saveHost?: RuleBuilderSaveHost;
  /** Pin the strip below the header. Defaults to `true`; pass `false` in a story. */
  sticky?: boolean;
  /**
   * The tab's draft undo history, which outlives this rung so each draft keeps its
   * own. Omitted (a story, a test): the rung holds one for its own life.
   */
  history?: DraftHistory;
}

/** Input to {@link draftChanges}. */
interface DraftChangesInput {
  /** The name the draft started from; `null` for a new rule. */
  startName: string | null;
  name: string;
  expressionChanged: boolean;
  added: readonly string[];
  removed: readonly string[];
  label: (groupId: string) => string;
}

/** What the draft changes, one row each, for the discard confirm. */
function draftChanges({
  startName,
  name,
  expressionChanged,
  added,
  removed,
  label,
}: DraftChangesInput): DraftChange[] {
  const isNew = startName === null;
  const renamed = isNew ? name.trim() !== '' : name !== startName;
  return [
    ...(renamed ? [{ label: 'Name', value: isNew ? name : `${startName} → ${name}` }] : []),
    ...(expressionChanged ? [{ label: 'Condition', value: isNew ? 'Written' : 'Edited' }] : []),
    ...(added.length > 0 ? [{ label: 'Added to', value: added.map(label).join(', ') }] : []),
    ...(removed.length > 0 ? [{ label: 'Removed', value: removed.map(label).join(', ') }] : []),
  ];
}

/** The builder rung. */
const RuleBuilderView: React.FC<RuleBuilderViewProps> = ({
  draftKey,
  rule,
  drafts,
  resolveGroupName: resolveFromHost,
  requestGroupNames,
  isActive = true,
  getUserProfileSchema,
  oktaOrigin,
  rules,
  previewHost,
  saveHost,
  sticky = true,
  history: tabHistory,
}) => {
  const facts = useRuleConditionFacts();
  const { known, noteKnown } = useKnownRule(rule);
  const connected = saveHost !== undefined && saveHost.targetTabId !== null;
  // Every picker on the rung: the snapshot when its groups are walked, else `q=`.
  const searchGroups = useRuleGroupSearch({
    searchGroups: connected ? saveHost.api.searchGroups : undefined,
    oktaOrigin,
    index: useOrgEntityIndexIfMounted(),
  });
  const builder = useRuleBuilder({
    draftKey,
    rule,
    drafts,
    resolveGroupName: resolveFromHost,
    requestGroupNames,
    isActive,
    known,
    getRawGroupRule: connected ? saveHost.api.getRawGroupRule : undefined,
  });
  const { source, state } = builder;
  const { envelope, admin, adminTargets, lintEnvelope, excludedUserIds } = useBuilderEnvelope({
    draftKey,
    rule,
    drafts,
    builder,
    saveHost,
    requestGroupNames,
    isActive,
  });
  const ownHistory = useDraftHistory();
  const history = useDraftHistoryControls({
    history: tabHistory ?? ownHistory,
    draftKey,
    source,
    setSource: builder.setSource,
  });
  // Every editor write below records an undo entry; keystrokes fold (`history.type`).
  const editor = { ...builder, setSource: history.edit };
  const schema = useBuilderSchema({ getUserProfileSchema, oktaOrigin, isActive });
  const suggestions = useExpressionSuggestions({
    source,
    setSource: history.edit,
    typeSource: history.type,
    schema,
  });
  const mode = useConditionMode({
    drafts,
    draftKey,
    selectRange: suggestions.selectRange,
    edit: suggestions.edit,
    setSource: history.edit,
    source,
    state,
    textRef: suggestions.field.textareaRef,
  });
  // The users the preview holds, for the data-backed lints. React state only.
  const [population, setPopulation] = useState<HeldPopulation | null>(null);
  const lintContext = useRuleLintContext({
    schema,
    rules,
    rule,
    oktaOrigin,
    envelope: lintEnvelope,
    population,
  });
  const lint = useRuleLint(source, lintContext, {
    selectRange: mode.selectInText,
    edit: mode.edit,
  });
  const envelopeFindings = lint.findings.filter(isEnvelopeFinding);
  const conditionFindings = lint.findings.filter((finding) => !isEnvelopeFinding(finding));
  const pageUser = previewHost?.pageUser ?? null;
  const ruleNames = useMemo(() => new Map(rules?.map((r) => [r.id, r.name])), [rules]);
  // The preview reads the version the draft starts from, which can be newer than the list.
  const { start } = builder;
  const previewRule = useMemo<FormattedRule | null>(
    () =>
      rule && start
        ? {
            ...rule,
            groupIds: [...start.groupIds],
            excludedUserIds: start.excludedUserIds ? [...start.excludedUserIds] : undefined,
            excludedGroupIds: start.excludedGroupIds ? [...start.excludedGroupIds] : undefined,
          }
        : rule,
    [rule, start],
  );
  const [prediction, setPrediction] = useState<PreviewSummary | null>(null);
  const { saving, marks } = useBuilderSave({
    rule,
    draftKey,
    drafts,
    builder,
    rules,
    prediction,
    host: saveHost,
    facts,
    focusEditor: mode.focus,
    envelopeNames: envelope.names,
    checkAdminTargets: admin.check,
    adminTargets,
    noteKnown,
    clearHistory: history.clear,
    envelope: lintEnvelope,
  });
  // A held target the org's complete group list lacks; nothing is claimed while it is partial.
  const missing = useMemo(() => {
    const known = lintContext.groups;
    if (!known) return undefined;
    const ids = new Set(known.map((group) => group.id));
    const addedIds = new Set(envelope.added);
    return new Set(envelope.groupIds.filter((id) => !addedIds.has(id) && !ids.has(id)));
  }, [lintContext.groups, envelope.added, envelope.groupIds]);
  const discardChanges = draftChanges({
    startName: builder.start?.name ?? null,
    name: envelope.name,
    expressionChanged: source !== builder.baseline,
    added: envelope.added,
    removed: envelope.removed,
    label: (id) => envelope.nameOf(id) ?? id,
  });

  const discardDraft = builder.hasDraft
    ? () => {
        drafts.discard(draftKey);
        history.clear();
      }
    : undefined;

  return (
    <Rung
      strip={
        <RuleBuilderActionBar
          rule={rule}
          getExpression={() => source}
          canCopy={state !== 'empty'}
          onSave={saving.save}
          onSaveAndActivate={saving.saveAndActivate}
          onCreate={saving.create}
          onCreateAndActivate={saving.createAndActivate}
          onUndo={history.canUndo ? history.undo : undefined}
          onRedo={history.canRedo ? history.redo : undefined}
          onDiscard={discardDraft}
          discardChanges={discardChanges}
          copyLeads={copyLeads(saving.gate)}
          isRunning={saving.run.stage === 'running'}
          sticky={sticky}
        />
      }
    >
      {saving.undo.notice && (
        <AlertMessage message={saving.undo.notice} onDismiss={saving.undo.dismissNotice} />
      )}

      <DraftDriftNotice
        standing={builder.standing}
        source={source}
        names={envelope.names}
        onContinue={() => {
          builder.continueFromCurrent();
          // The notice and its button go away, so focus moves to the condition.
          mode.focus();
        }}
      />

      <RuleEnvelopeSection
        isNew={rule === null}
        name={envelope.name}
        onNameChange={envelope.setName}
        groupIds={envelope.groupIds}
        added={envelope.added}
        removed={envelope.removed}
        missing={missing}
        nameOf={envelope.nameOf}
        onAddTarget={envelope.addTarget}
        onRemoveTarget={envelope.removeTarget}
        searchGroups={searchGroups}
        findings={envelopeFindings}
        adminReport={admin.report}
        excludedUserIds={excludedUserIds}
        resolveUserName={(id) => (pageUser?.userId === id ? pageUser.userName : undefined)}
        facts={facts}
        required={{ name: marks.name.required, targets: marks.targets.required }}
      >
        <ConditionEditor
          marks={marks.condition}
          facts={facts}
          mode={mode}
          builder={editor}
          history={history}
          isActive={isActive}
          suggestions={suggestions}
          lint={{ ...lint, findings: conditionFindings }}
          schema={schema}
          searchGroups={searchGroups}
          ruleNameById={(id) => ruleNames.get(id)}
        />
      </RuleEnvelopeSection>

      {previewHost && (
        <RulePreviewSection
          {...previewHost}
          source={source}
          rule={previewRule}
          isActive={isActive}
          oktaOrigin={oktaOrigin}
          resolveGroupName={builder.resolveGroupName}
          searchGroups={searchGroups}
          onSummaryChange={setPrediction}
          onPopulationChange={setPopulation}
        />
      )}

      <VerbRunner run={saving.run} basket={saving.basket} />
      <AuditLogUndoModal {...saving.undo.modal} />
    </Rung>
  );
};

export default RuleBuilderView;
