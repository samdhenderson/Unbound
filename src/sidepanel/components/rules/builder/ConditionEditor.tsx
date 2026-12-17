/**
 * @module sidepanel/components/rules/builder/ConditionEditor
 * @description The builder rung's **Condition** card: the condition as text or as sentence rows
 * ({@link SentenceEditor}), switched by a Visual | Text toggle under the card's header.
 *
 * @remarks
 * - Both editors edit one source text, and text is the source of truth, so switching never loses
 *   or rewrites a byte. The mode is held in the tab's draft store ({@link useConditionMode}).
 * - The lint findings ({@link RuleLintList}) sit beneath either editor. A finding's location, like
 *   kept text's **Edit in Text**, opens the text editor with its span selected. In visual mode a
 *   finding whose span lies in a row shows under that row instead, so the list holds the rest.
 * - The header's trailing slot carries the card's marks ({@link CardMarks}): **Copy only** when
 *   the gate's reason is one (`ruleBuilderSave.SAVE_WITHHELD_HOME`), **Required** while it is
 *   empty, and **N issues** while the lint has problems.
 * - Text mode is the `Textarea`, its completions directly under it, and the lint list. A parse
 *   failure shows once, as the field's error with its line and character; the lint does not list
 *   it again. The error waits while completions are open (the word is unfinished). Under it sit
 *   the parse error's fix where there is one (**Use == to compare**) and **Restore the last
 *   version that parsed**; the Visual tab stands down.
 * - The card's title names it, so the sentence editor's own eyebrow is off.
 * - The Visual tab is `aria-disabled`, not `disabled`, so it stays focusable and its reason ("Fix
 *   the text first. Visual can only show text that parses.") is reachable by keyboard and screen
 *   reader. `Tabs` supports this through `TabItem.unavailableReason`: the tab keeps its place in
 *   the tab order, carries the reason as its description, and selecting it does nothing. The gate
 *   is {@link useConditionMode}'s, so no path other than the tab strip can switch to Visual on text
 *   that does not parse.
 * - Every edit lands in the draft's undo history ({@link useDraftHistoryControls}). Cmd/Ctrl+Z and
 *   Shift+Cmd/Ctrl+Z (or Ctrl+Y) step through it in either mode ({@link useUndoShortcuts}). The
 *   Undo, Redo and Discard verbs live in the rung's action bar, not here.
 *
 * @see docs/ux-guidelines.md
 */
import React, { useId, useMemo, useRef } from 'react';
import { Badge, Button, DetailSection, Tabs, Textarea, TextLink, type TabItem } from '../../shared';
import { fixLabel } from './lintCopy';
import type { OktaUserProfileSchema } from '../../../../shared/schemas/okta';
import { attributesFromSchema } from '../../../../shared/rules/builder/suggest';
import { createDoc } from '../../../../shared/rules/builder/document';
import { userProfileTypes } from '../../../../shared/rules/builder/tree/schema';
import { pluralize } from '../../../../shared/utils/plural';
import type { RuleConditionFacts } from '../../../../shared/rules/ruleConditionFacts';
import type { RuleBuilder } from './useRuleBuilder';
import type { ExpressionSuggestions } from './useExpressionSuggestions';
import type { RuleLint } from './useRuleLint';
import { isNote } from './lintPlacement';
import type { CardMark } from './ruleBuilderSave';
import CardMarks, { CopyOnlyBadge } from './CardMarks';
import type { ConditionMode } from './useConditionMode';
import type { RuleDraftMode } from './useRuleDrafts';
import type { DraftHistoryControls } from './useDraftHistory';
import { useUndoShortcuts } from './useUndoShortcuts';
import SuggestionList from './SuggestionList';
import RuleLintList from './RuleLintList';
import type { GroupHit } from '../RuleTargetPicker';
import SentenceEditor from './sentence/SentenceEditor';
import { anchorFindings } from './sentence/lintAnchors';

/** Props for {@link ConditionEditor}. */
export interface ConditionEditorProps {
  /** The card's marks for a withheld save. */
  marks: CardMark;
  /** The facts a **Copy only** reason is worded by. */
  facts?: RuleConditionFacts;
  /** Name the card as a region. Off where a page shows the card more than once (the guide). */
  landmark?: boolean;
  /** The editor mode and its hand-offs. */
  mode: ConditionMode;
  /** The draft text, its parse, and its group-name resolver. Its setter records an undo entry. */
  builder: RuleBuilder;
  /** The draft's undo history: the shortcuts and visual keystrokes. */
  history: DraftHistoryControls;
  /** Whether the rung is on screen; only then is Cmd/Ctrl+Z with nothing focused the editor's. */
  isActive: boolean;
  /** The text editor's completions and field handle. */
  suggestions: ExpressionSuggestions;
  /** The draft's lint findings and their actions. */
  lint: RuleLint;
  /** The org's profile schema, which names visual mode's attributes and their types. */
  schema: OktaUserProfileSchema | null;
  /**
   * The org's group search (`GET /api/v1/groups?q=`), through the scheduler path.
   * Omitted (no Okta tab, a story, the guide): visual mode adds no membership by picking.
   */
  searchGroups?: (query: string) => Promise<GroupHit[]>;
  /** Names a rule id a finding points at. */
  ruleNameById: (ruleId: string) => string | undefined;
}

const MODE_LABEL: Record<RuleDraftMode, string> = { visual: 'Visual', text: 'Text' };

/** Why the Visual tab stands down while the text does not parse. */
const VISUAL_BLOCKED = 'Fix the text first. Visual can only show text that parses.';

/** The tab strip's tabs, Visual standing down when the text does not parse. */
function modeTabs(visualAvailable: boolean): TabItem[] {
  return (['visual', 'text'] as const).map((key) => ({
    key,
    label: MODE_LABEL[key],
    unavailableReason: key === 'visual' && !visualAvailable ? VISUAL_BLOCKED : undefined,
  }));
}

/** The Condition card, in text or visual mode. */
const ConditionEditor: React.FC<ConditionEditorProps> = ({
  marks,
  landmark = true,
  facts,
  mode,
  builder,
  history,
  isActive,
  suggestions,
  lint,
  schema,
  searchGroups,
  ruleNameById,
}) => {
  const { source, state } = builder;
  const rootRef = useRef<HTMLDivElement>(null);
  useUndoShortcuts(rootRef, history, isActive);
  const doc = useMemo(() => createDoc(source), [source]);
  const attributes = useMemo(() => ({ user: attributesFromSchema(schema) }), [schema]);
  const types = useMemo(() => (schema ? userProfileTypes(schema) : undefined), [schema]);
  const visual = mode.mode === 'visual';
  const { findings, lintedSource, current, applyFix } = lint;
  const sentenceLint = useMemo(
    () => ({ findings, lintedSource, current, onFix: applyFix }),
    [findings, lintedSource, current, applyFix],
  );
  // In visual mode the rows show the findings that lie in them; the list keeps the rest.
  const listed = useMemo(
    () =>
      visual ? anchorFindings(findings, lintedSource, 'groupRule', types).unanchored : findings,
    [visual, findings, lintedSource, types],
  );

  const tabs = useMemo(() => modeTabs(mode.visualAvailable), [mode.visualAvailable]);
  const problems = findings.filter((finding) => !isNote(finding));
  const issues = problems.length;
  const issueTone = problems.some((finding) => finding.severity === 'danger')
    ? 'danger'
    : 'warning';
  const headingId = useId();
  // While completions are open the word is unfinished: its parse error waits.
  const completing = suggestions.list.expanded && suggestions.list.items.length > 0;
  const fix = lint.current ? lint.fieldFix : null;
  const fixText = fix ? fixLabel(fix) : null;

  return (
    <div ref={rootRef}>
      <DetailSection
        title="Condition"
        headingId={landmark ? headingId : undefined}
        actions={
          <CardMarks>
            {marks.copyOnly && <CopyOnlyBadge reason={marks.copyOnly} facts={facts} />}
            {marks.required && <Badge>Required</Badge>}
            {issues > 0 && <Badge variant={issueTone}>{pluralize(issues, 'issue')}</Badge>}
          </CardMarks>
        }
      >
        <Tabs
          tabs={tabs}
          activeKey={mode.mode}
          onChange={(key) => mode.setMode(key as RuleDraftMode)}
          ariaLabel="Condition editor mode"
        />
        <div className="mt-(--sp-field)">
          {visual ? (
            <SentenceEditor
              doc={doc}
              surface="groupRule"
              schema={types}
              attributes={attributes}
              onPatch={builder.setSource}
              onTypePatch={history.type}
              searchGroups={searchGroups}
              resolveGroupName={builder.resolveGroupName}
              onEditAsText={([start, end]) => mode.selectInText(start, end)}
              problem={builder.problem ?? undefined}
              rootRef={mode.visualRef}
              lint={sentenceLint}
              eyebrow={false}
            />
          ) : (
            <>
              <Textarea
                mono
                rows={8}
                ariaLabel="Condition expression"
                value={source}
                {...suggestions.field}
                placeholder='user.department == "Engineering"'
                error={completing ? undefined : (builder.problem ?? undefined)}
              />
              <SuggestionList {...suggestions.list} />
              {state === 'invalid' && !completing && (fix || mode.lastParsed !== null) && (
                <div className="mt-1 flex flex-wrap items-center gap-x-3">
                  {fix && fixText && (
                    <Button variant="link" size="sm" onClick={() => applyFix(fix)}>
                      {fixText}
                    </Button>
                  )}
                  {mode.lastParsed !== null && (
                    <TextLink size="sm" onClick={mode.restoreLastParsed}>
                      Restore the last version that parsed
                    </TextLink>
                  )}
                </div>
              )}
            </>
          )}
          <RuleLintList
            findings={listed}
            source={lint.lintedSource}
            current={lint.current}
            onLocate={lint.locate}
            onFix={lint.applyFix}
            resolveGroupName={builder.resolveGroupName}
            ruleNameById={ruleNameById}
          />
        </div>
      </DetailSection>
    </div>
  );
};

export default ConditionEditor;
