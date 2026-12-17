/**
 * @module sidepanel/components/rules/builder/preview/PreviewStepDown
 * @description The answer's breakdown, folded by default: the arithmetic in one line ("312 − 12
 * − 4"), opening to the step-down from users checked to would-be members.
 *
 * @remarks
 * - Each row states its number or a withheld mark with its reason.
 * - The non-default user type row sits below the sum with no sign: information, never a
 *   subtraction.
 *
 * @see docs/rule-builder.md
 */
import React, { useId, useState } from 'react';
import { DisclosureRow } from '../../../shared';
import type { CountWithheldReason, PreviewOutcome, Shown } from './previewOutcome';
import {
  compactArithmetic,
  COUNT_WITHHELD_TEXT,
  matchSummary,
  notEvaluatedLine,
  WITHHELD_WORD,
} from './previewCopy';
import WithheldMark from './WithheldMark';

/** Props for {@link PreviewStepDown}. */
export interface PreviewStepDownProps {
  /** The finished preview. */
  outcome: PreviewOutcome;
}

/** A count, or its withheld mark. */
export const CountValue: React.FC<{ count: Shown<CountWithheldReason> }> = ({ count }) =>
  count.state === 'known' ? (
    <span className="text-sm font-semibold text-neutral-900 tabular-nums">
      {count.n.toLocaleString()}
    </span>
  ) : (
    <WithheldMark word={WITHHELD_WORD.stated} reason={COUNT_WITHHELD_TEXT[count.reason]} />
  );

/** How a screen reader says each sign. */
const SIGN_WORD = { '−': 'minus', '=': 'equals' } as const;

/** One labelled row of the step-down. */
const StepRow: React.FC<{
  label: string;
  /** The arithmetic sign: drawn as a glyph, spoken as a word. */
  sign?: '−' | '=';
  count: Shown<CountWithheldReason> | { state: 'known'; n: number };
  emphasis?: boolean;
  children?: React.ReactNode;
}> = ({ label, sign, count, emphasis = false, children }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-(--sp-field) py-1">
    <dt className={`text-sm ${emphasis ? 'font-semibold text-neutral-900' : 'text-neutral-700'}`}>
      {sign && (
        <>
          <span aria-hidden="true">{sign} </span>
          <span className="sr-only">{SIGN_WORD[sign]} </span>
        </>
      )}
      {label}
    </dt>
    <dd className="min-w-0 text-right">
      <CountValue count={count} />
    </dd>
    {children && <dd className="basis-full">{children}</dd>}
  </div>
);

/** The breakdown row and its step-down. */
const PreviewStepDown: React.FC<PreviewStepDownProps> = ({ outcome }) => {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const { stepDown: steps, coverage } = outcome;
  const unevaluable = steps.unevaluable;
  return (
    <div>
      <DisclosureRow
        open={open}
        onToggle={() => setOpen((v) => !v)}
        controls={bodyId}
        align="center"
        className="py-1"
      >
        <span className="flex min-w-0 flex-1 items-baseline justify-between gap-(--sp-field)">
          <span className="font-medium text-neutral-700">Breakdown</span>
          <span className="text-xs text-neutral-600 tabular-nums">{compactArithmetic(steps)}</span>
        </span>
      </DisclosureRow>
      <div id={bodyId} className="disclose" data-open={open} inert={!open || undefined}>
        <div>
          <div className="ps-5 pt-1">
            <dl className="divide-y divide-neutral-100">
              <StepRow label="Users checked" count={{ state: 'known', n: coverage.checked }} />
              <StepRow label="Match the condition" count={steps.matches}>
                {unevaluable.state === 'known' && unevaluable.n > 0 && (
                  <ul className="mt-1 space-y-1">
                    {steps.matches.state === 'known' && (
                      <li className="text-xs font-medium text-neutral-700">
                        {matchSummary(steps.matches.n, unevaluable.n)}
                      </li>
                    )}
                    {unevaluable.reasons.map((tally) => (
                      <li key={tally.reason} className="text-xs text-neutral-600">
                        {notEvaluatedLine(tally.n, tally.reason)}
                      </li>
                    ))}
                  </ul>
                )}
              </StepRow>
              <StepRow sign="−" label="Not in status scope" count={steps.notInStatusScope} />
              <StepRow sign="−" label="Excluded by the rule" count={steps.excluded} />
              <StepRow sign="=" label="Would be members" count={steps.wouldBe} emphasis />
              <StepRow label="Matches of a non-default user type" count={steps.customType} />
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PreviewStepDown;
