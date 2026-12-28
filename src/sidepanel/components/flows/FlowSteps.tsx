/**
 * @module sidepanel/components/flows/FlowSteps
 * @description A flow's steps in running order. With no known order it is a plain list that says
 * so. Pressing a value leaves only the steps that use it.
 */
import React, { useMemo } from 'react';
import { useOrgEntityIndexIfMounted } from '../../contexts/OrgEntityIndexContext';
import type { NumberedStep } from '../../flows/flowModel';
import type { FlowsCatalog } from '../../flows/flowsStore';
import { FlowStepsContext, stepsByKey, type FlowStepsScope } from './flowStepsContext';
import { useValueFilter, ValueFilterContext } from './useValueFilter';
import ValueFilterBar from './ValueFilterBar';
import StepList, { NoOrder, NoSteps } from './StepList';

interface FlowStepsProps {
  steps: NumberedStep[];
  /** Whether the order they run in is known. */
  ordered: boolean;
  catalog: FlowsCatalog;
  onOpenFlow: (flowId: number) => void;
}

const FlowSteps: React.FC<FlowStepsProps> = ({ steps, ordered, catalog, onOpenFlow }) => {
  const lookup = useOrgEntityIndexIfMounted()?.lookup;
  const scope = useMemo<FlowStepsScope>(
    () => ({
      catalog,
      onOpenFlow,
      steps: stepsByKey(steps),
      groupName: (groupId) => {
        const found = lookup?.('group', groupId);
        return found?.status === 'hit' ? found.entity.name : undefined;
      },
    }),
    [catalog, lookup, onOpenFlow, steps],
  );
  const filter = useValueFilter(steps);
  if (steps.length === 0) return <NoSteps />;
  return (
    <FlowStepsContext.Provider value={scope}>
      <ValueFilterContext.Provider value={filter}>
        <p id={filter.hintId} hidden>
          Shows only the steps with this value
        </p>
        <ValueFilterBar filter={filter} />
        {!ordered && <NoOrder />}
        <StepList steps={steps} />
      </ValueFilterContext.Provider>
    </FlowStepsContext.Provider>
  );
};

export default FlowSteps;
