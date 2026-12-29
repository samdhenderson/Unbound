/**
 * @module sidepanel/components/flows/StepList
 * @description Steps in running order. A card's branches share one bar under it, each with its
 * name and the condition that decides it. Filtered by a value, only what uses it is left.
 */
import React, { useContext, useId } from 'react';
import type { NumberedStep } from '../../flows/flowModel';
import { Eyebrow } from '../shared';
import FieldValue from './FieldValue';
import StepCard from './StepCard';
import { ValueFilterContext } from './useValueFilter';

type NumberedBranch = NumberedStep['branches'][number];

export const NoOrder: React.FC = () => (
  <p className="mb-2 text-xs text-neutral-600">
    The links between these steps do not settle the order they run in.
  </p>
);

export const NoSteps: React.FC = () => <p className="text-sm text-neutral-600">No steps.</p>;

const Branch: React.FC<{ branch: NumberedBranch; of: NumberedStep }> = ({ branch, of }) => {
  const labelId = useId();
  const kept = useContext(ValueFilterContext)?.kept;
  const { when, test, steps, unordered } = branch;
  const condition = of.step.fields.find(({ key }) => key === test);
  return (
    <div className="space-y-2">
      <div id={labelId} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <Eyebrow>{when}</Eyebrow>
        {condition && <FieldValue value={condition.value} />}
      </div>
      {/* A branch left for its condition alone shows none of its steps, which is not "No steps". */}
      {(!kept || steps.some(({ step }) => kept.has(step.key))) && (
        <>
          {unordered && <NoOrder />}
          {steps.length === 0 ? <NoSteps /> : <StepList steps={steps} labelledBy={labelId} />}
        </>
      )}
    </div>
  );
};

/** An empty Else does nothing, as if there were none. Any other empty branch is worth stating. */
const isWorthShowing = ({ when, steps }: NumberedBranch) => when !== 'Else' || steps.length > 0;

const StepList: React.FC<{ steps: NumberedStep[]; labelledBy?: string }> = ({
  steps,
  labelledBy,
}) => {
  const kept = useContext(ValueFilterContext)?.kept;
  return (
    <ul aria-labelledby={labelledBy} className="space-y-2">
      {steps.map((numbered) => {
        const card = kept?.get(numbered.step.key);
        if (kept && !card) return null;
        // Keyed by place in the card, so a branch keeps its focus as others go. They never move, and
        // an If/ElseIf can hold several of one name.
        const branches = numbered.branches.flatMap((branch, at) =>
          isWorthShowing(branch) && (!card || card.branches.has(at)) ? [{ branch, at }] : [],
        );
        return (
          <li key={numbered.step.key} className="space-y-2">
            <StepCard numbered={numbered} isHeading={card?.show === 'heading'} />
            {branches.length > 0 && (
              <div className="ml-2 space-y-2 border-l-2 border-neutral-300 pl-3">
                {branches.map(({ branch, at }) => (
                  <Branch key={at} branch={branch} of={numbered} />
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
};

export default StepList;
