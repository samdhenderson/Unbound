/**
 * @module sidepanel/components/flows/flowStepsContext
 * @description What every part of a step card needs to name what a value points at.
 */
import { createContext, useContext } from 'react';
import type { FlowsCatalog } from '../../flows/flowsStore';
import type { NumberedStep } from '../../flows/flowModel';
import { flattenSteps } from '../../flows/numberSteps';

export interface FlowStepsScope {
  catalog: FlowsCatalog;
  onOpenFlow: (flowId: number) => void;
  /** Every step of the flow, by its key. */
  steps: ReadonlyMap<string, NumberedStep>;
  /** A group's name when the org index holds it. */
  groupName: (groupId: string) => string | undefined;
}

export const FlowStepsContext = createContext<FlowStepsScope | null>(null);

export function useFlowSteps(): FlowStepsScope {
  const scope = useContext(FlowStepsContext);
  if (!scope) throw new Error('useFlowSteps must be used within a FlowStepsContext');
  return scope;
}

export const stepsByKey = (steps: NumberedStep[]): ReadonlyMap<string, NumberedStep> =>
  new Map(flattenSteps(steps).map((each) => [each.step.key, each]));
