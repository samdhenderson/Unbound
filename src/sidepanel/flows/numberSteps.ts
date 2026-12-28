/**
 * @module sidepanel/flows/numberSteps
 * @description Numbers a flow's steps in reading order: a step, then each of its branches in full.
 * A branch in no known order has none inside it.
 */
import type { FlowContent, FlowStepNode } from '../../shared/workflows/types';
import type { NumberedStep } from './flowModel';

const unnumbered = ({ steps }: FlowContent): NumberedStep[] =>
  steps.map((step) => ({ number: null, step, branches: [] }));

/** The steps with their numbers. No numbers unless the order holds every step exactly once. */
export function numberSteps(content: FlowContent): NumberedStep[] {
  const nodes = content.order ?? content.unordered;
  if (!nodes) return unnumbered(content);
  const waiting = new Map(content.steps.map((step) => [step.key, step]));
  let next = 1;
  let sound = true;
  const level = (nodes: FlowStepNode[], ordered = true): NumberedStep[] =>
    nodes.flatMap((node) => {
      const step = waiting.get(node.stepKey);
      if (!step) {
        sound = false;
        return [];
      }
      waiting.delete(node.stepKey);
      const number = ordered ? next : null;
      if (ordered) next += 1;
      return {
        number,
        step,
        branches: node.branches.map((branch) => ({
          ...branch,
          steps: level(branch.steps, ordered && !branch.unordered),
        })),
      };
    });
  const numbered = level(nodes, content.order !== null);
  return sound && waiting.size === 0 ? numbered : unnumbered(content);
}

/** Every step in reading order, branches included. */
export function flattenSteps(steps: NumberedStep[]): NumberedStep[] {
  return steps.flatMap((step) => [
    step,
    ...step.branches.flatMap((branch) => flattenSteps(branch.steps)),
  ]);
}
