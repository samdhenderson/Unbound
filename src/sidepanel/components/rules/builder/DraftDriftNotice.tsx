/**
 * @module sidepanel/components/rules/builder/DraftDriftNotice
 * @description The builder's notice that a draft cannot be saved over the rule Okta holds now,
 * what changed, and the step that continues from that version. See docs/rule-builder.md.
 */
import React from 'react';
import { AlertMessage } from '../../shared';
import { conditionDriftLines } from '../../../selection/verbs/ruleConditionOutcome';
import type { DraftStanding } from './useRuleBuilder';

/** What continuing does, said before it is pressed. */
const CONTINUE_EFFECT =
  'Continuing keeps your edits, applies them to the version Okta holds now, and writes nothing until you save.';

/** The same, when the draft and Okta both changed the condition: the draft's text wins. */
const CONTINUE_REPLACES =
  'Continuing keeps your condition text and writes nothing until you save. Saving then replaces the condition now in Okta.';

/** Props for {@link DraftDriftNotice}. */
export interface DraftDriftNoticeProps {
  /** How the draft stands against the rule. `current` renders nothing. */
  standing: DraftStanding;
  /** The draft's condition text. */
  source: string;
  /** Display names for the group ids a change can mention. */
  names: Readonly<Record<string, string>>;
  /** Move the draft onto the version Okta holds. */
  onContinue: () => void;
}

/** The drift notice; nothing while the draft still stands on what Okta holds. */
const DraftDriftNotice: React.FC<DraftDriftNoticeProps> = ({
  standing,
  source,
  names,
  onContinue,
}) => {
  if (standing.kind === 'current') return null;
  const changed = standing.kind === 'changed';
  const lines = changed
    ? conditionDriftLines(standing.current, standing.start, names, standing.drift.exclusions)
    : [];
  const replaces =
    changed && standing.drift.expressionChanged && source !== (standing.start.expression ?? '');
  return (
    <AlertMessage
      live="status"
      message={{
        type: 'warning',
        text: changed
          ? 'This rule changed in Okta after this draft began, so the draft is not saved over it.'
          : 'This draft does not record which version of the rule it started from, so it is not saved.',
        detail: [...lines, replaces ? CONTINUE_REPLACES : CONTINUE_EFFECT].join('\n'),
      }}
      action={{ label: 'Continue from the current version', onClick: onContinue }}
    />
  );
};

export default DraftDriftNotice;
