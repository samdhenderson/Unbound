/**
 * @module guide/chapters/parts/ruleBuilder/NewRuleFrame
 * @description The new-rule frame of the Rules chapter's builder scenes: the rung's strip and
 * cards for a draft seeded the way Home's Build seeds it.
 * @see docs/guide.md
 */
import React, { useMemo } from 'react';
import { Marker } from '../../../shell/Callout';
import RuleEnvelopeSection from '../../../../sidepanel/components/rules/builder/RuleEnvelopeSection';
import RuleBuilderActionBar from '../../../../sidepanel/components/rules/builder/RuleBuilderActionBar';
import { useRuleEnvelope } from '../../../../sidepanel/components/rules/builder/useRuleEnvelope';
import {
  builderCardMarks,
  builderSaveGate,
} from '../../../../sidepanel/components/rules/builder/ruleBuilderSave';
import type { AdminTargetReport } from '../../../../sidepanel/selection/verbs/ruleAdminTargets';
import { createDoc } from '../../../../shared/rules/builder/document';
import { lint } from '../../../../shared/rules/builder/lint';
import {
  FACTS,
  SEED_EXPRESSION,
  SEED_GROUP_ID,
  lintContextFor,
  nameGroup,
  searchDemoGroups,
} from '../ruleBuilderFixtures';
import { ConditionFrame } from './ConditionFrame';
import { ENVELOPE_CODES, useGuideBuilder, type DraftSeed } from './useGuideBuilder';

const noop = () => {};

/** No admin roles read yet: the preflight reads only at a verb's confirm, never per pick. */
const NO_ADMIN_REPORT: AdminTargetReport = new Map();

/** A new rule as Home's Build hands it over: the page's group as the target, and the built condition. */
const NEW_RULE_SEED: DraftSeed = {
  key: 'new:1',
  rule: null,
  baseline: '',
  draft: { source: SEED_EXPRESSION, mode: 'text', envelope: { groupIds: [SEED_GROUP_ID] } },
};

/**
 * The whole rung for a new rule, minus the preview: its strip and its cards. Create is offered exactly when the panel's own gate
 * offers it, so typing a name brings it onto the strip.
 */
export const NewRuleFrame: React.FC = () => {
  const work = useGuideBuilder(NEW_RULE_SEED);
  const { key, drafts, builder } = work;
  const envelope = useRuleEnvelope({
    draftKey: key,
    rule: null,
    drafts,
    staged: builder.envelope,
    start: null,
    baseline: builder.baseline,
    resolveGroupName: nameGroup,
    isActive: true,
  });
  const lintEnvelope = useMemo(
    () => ({ name: envelope.name, groupIds: envelope.groupIds }),
    [envelope.name, envelope.groupIds],
  );
  const ctx = useMemo(() => ({ ...lintContextFor(null), envelope: lintEnvelope }), [lintEnvelope]);
  const envelopeFindings = useMemo(
    () => lint(createDoc(builder.source), ctx).filter((f) => ENVELOPE_CODES.has(f.code)),
    [builder.source, ctx],
  );
  const gate = builderSaveGate({
    rule: null,
    parseState: builder.state,
    changed: builder.hasDraft,
    connected: true,
    envelope: builder.envelope,
    facts: FACTS,
  });
  const marks = builderCardMarks({
    gate,
    isNew: true,
    name: envelope.name,
    groupIds: envelope.groupIds,
    parseState: builder.state,
  });
  return (
    <div className="flex flex-col gap-(--sp-rung)">
      <Marker n={1}>
        <RuleBuilderActionBar
          rule={null}
          getExpression={() => builder.source}
          canCopy={builder.state !== 'empty'}
          onCreate={gate.offered ? noop : undefined}
          onCreateAndActivate={gate.offered && gate.activate ? noop : undefined}
          sticky={false}
        />
      </Marker>
      <Marker n={2}>
        <RuleEnvelopeSection
          isNew
          name={envelope.name}
          onNameChange={envelope.setName}
          groupIds={envelope.groupIds}
          added={envelope.added}
          removed={envelope.removed}
          nameOf={envelope.nameOf}
          onAddTarget={envelope.addTarget}
          onRemoveTarget={envelope.removeTarget}
          searchGroups={searchDemoGroups}
          findings={envelopeFindings}
          adminReport={NO_ADMIN_REPORT}
          excludedUserIds={[]}
          facts={FACTS}
          required={{ name: marks.name.required, targets: marks.targets.required }}
        >
          <Marker n={3}>
            <ConditionFrame work={work} ctx={ctx} marks={marks.condition} />
          </Marker>
        </RuleEnvelopeSection>
      </Marker>
    </div>
  );
};
