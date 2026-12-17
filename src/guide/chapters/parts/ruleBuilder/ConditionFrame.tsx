/**
 * @module guide/chapters/parts/ruleBuilder/ConditionFrame
 * @description The Condition card of the Rules chapter's builder scenes.
 * @see docs/guide.md
 */
import React from 'react';
import ConditionEditor from '../../../../sidepanel/components/rules/builder/ConditionEditor';
import type { LintContext } from '../../../../shared/rules/builder/lint';
import type { CardMark } from '../../../../sidepanel/components/rules/builder/ruleBuilderSave';
import { DEMO_USER_PROFILE_SCHEMA } from '../../../../sidepanel/demo/profileSchema';
import { FACTS, formattedRules } from '../ruleBuilderFixtures';
import { useGuideLint, type GuideBuilder } from './useGuideBuilder';

/** Names a demo rule id a finding points at. */
const ruleNames = new Map(formattedRules.map((rule) => [rule.id, rule.name]));

interface ConditionFrameProps {
  work: GuideBuilder;
  ctx: LintContext;
  /** The card's marks for a withheld save, as the rung computes them. */
  marks: CardMark;
}

/** The Condition card, wired to the guide's draft, marked the way the rung marks it. */
export const ConditionFrame: React.FC<ConditionFrameProps> = ({ work, ctx, marks }) => {
  const lintResult = useGuideLint(work, ctx);
  const { builder, history, suggestions, mode } = work;
  return (
    <ConditionEditor
      marks={marks}
      facts={FACTS}
      landmark={false}
      mode={mode}
      builder={{ ...builder, setSource: history.edit }}
      history={history}
      isActive={false}
      suggestions={suggestions}
      lint={lintResult}
      schema={DEMO_USER_PROFILE_SCHEMA}
      ruleNameById={(id) => ruleNames.get(id)}
    />
  );
};
