/**
 * @module sidepanel/components/rules/builder/useBuilderSave
 * @description The builder rung's save wiring: the verb run ({@link useRuleConditionRun}) and
 * each card's marks for a withheld save (`ruleBuilderSave.builderCardMarks`).
 *
 * @remarks
 * - A saved text becomes the new baseline and clears the draft's undo history, so a save is a
 *   clean break the admin cannot step back across.
 *
 * @see docs/rule-builder.md
 */
import { useMemo } from 'react';
import {
  useRuleConditionRun,
  type RuleConditionRun,
  type UseRuleConditionRunOptions,
} from './useRuleConditionRun';
import { builderCardMarks, type BuilderCard, type CardMark } from './ruleBuilderSave';

/** Options for {@link useBuilderSave}. */
export interface UseBuilderSaveOptions extends Omit<UseRuleConditionRunOptions, 'onSaved'> {
  /** Record the saved text as the rule's new baseline. */
  noteSaved: (expression: string) => void;
  /** Clear the draft's undo history, after a save. */
  clearHistory: () => void;
  /** The draft's name and targets as they stand, for the **Required** marks. */
  envelope: { readonly name: string; readonly groupIds: readonly string[] };
}

/** What {@link useBuilderSave} hands the rung. */
export interface BuilderSave {
  /** The verb run: gate, verbs, basket, undo. */
  saving: RuleConditionRun;
  /** Each card's marks for a withheld save. */
  marks: Readonly<Record<BuilderCard, CardMark>>;
}

/**
 * Wire Save and Create for the rung.
 *
 * @param options - See {@link UseBuilderSaveOptions}.
 * @returns The run and each card's marks.
 */
export function useBuilderSave({
  noteSaved,
  clearHistory,
  envelope,
  ...options
}: UseBuilderSaveOptions): BuilderSave {
  const saving = useRuleConditionRun({
    ...options,
    onSaved: (expression) => {
      noteSaved(expression);
      clearHistory();
    },
  });
  const { gate } = saving;
  const parseState = options.builder.state;
  const isNew = options.rule === null;
  const { name, groupIds } = envelope;
  const marks = useMemo(
    () => builderCardMarks({ gate, isNew, name, groupIds, parseState }),
    [gate, isNew, name, groupIds, parseState],
  );
  return { saving, marks };
}
