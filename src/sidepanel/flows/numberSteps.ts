/**
 * @module sidepanel/flows/numberSteps
 * @description Numbers a flow's steps in reading order: a step, then each of its branches in full.
 */
import type { FlowContent, FlowStepNode } from '../../shared/workflows/types';
import type { NumberedStep } from './flowModel';

const unnumbered = ({ steps }: FlowContent): NumberedStep[] =>
  steps.map((step) => ({ number: null, step, branches: [] }));

/** The steps with their numbers. No numbers unless the order holds every step exactly once. */
export function numberSteps(content: FlowContent): NumberedStep[] {
  if (content.order === null) return unnumbered(content);
  const waiting = new Map(content.steps.map((step) => [step.key, step]));
  let next = 1;
  let sound = true;
  const level = (nodes: FlowStepNode[]): NumberedStep[] =>
    nodes.flatMap((node) => {
      const step = waiting.get(node.stepKey);
      if (!step) {
        sound = false;
        return [];
      }
      waiting.delete(node.stepKey);
      const number = next;
      next += 1;
      return {
        number,
        step,
        branches: node.branches.map(({ when, steps }) => ({ when, steps: level(steps) })),
      };
    });
  const numbered = level(content.order);
  return sound && waiting.size === 0 ? numbered : unnumbered(content);
}

/** Every step in reading order, branches included. */
export function flattenSteps(steps: NumberedStep[]): NumberedStep[] {
  return steps.flatMap((step) => [
    step,
    ...step.branches.flatMap((branch) => flattenSteps(branch.steps)),
  ]);
}
