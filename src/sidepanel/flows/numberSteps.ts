/**
 * @module sidepanel/flows/numberSteps
 * @description Numbers a flow's steps the way an outline is numbered, `5.B.II`. A card's branches
 * share one run of marks, and a branch in no known order has none.
 */
import type { FlowContent, FlowStepNode } from '../../shared/workflows/types';
import type { NumberedStep } from './flowModel';

const unnumbered = ({ steps }: FlowContent): NumberedStep[] =>
  steps.map((step) => ({ number: null, place: null, step, branches: [] }));

/** A to Z, then AA. */
function letters(n: number): string {
  const rest = Math.floor((n - 1) / 26);
  return (rest > 0 ? letters(rest) : '') + String.fromCharCode(65 + ((n - 1) % 26));
}

const ROMAN: [value: number, mark: string][] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

function roman(n: number): string {
  let left = n;
  return ROMAN.map(([value, mark]) => {
    const times = Math.floor(left / value);
    left -= times * value;
    return mark.repeat(times);
  }).join('');
}

const NESTED_MARKS = [letters, roman, (n: number) => roman(n).toLowerCase()];

const markAt = (depth: number, n: number) =>
  depth === 0 ? String(n) : NESTED_MARKS[(depth - 1) % NESTED_MARKS.length](n);

/** The steps with their numbers. No numbers unless the order holds every step exactly once. */
export function numberSteps(content: FlowContent): NumberedStep[] {
  const nodes = content.order ?? content.unordered;
  if (!nodes) return unnumbered(content);
  const waiting = new Map(content.steps.map((step) => [step.key, step]));
  let sound = true;
  /** `above` holds the marks down to this level, or is `null` where the order is not known. */
  const level = (
    nodes: FlowStepNode[],
    above: string[] | null,
    count = { used: 0 },
  ): NumberedStep[] =>
    nodes.flatMap((node) => {
      const step = waiting.get(node.stepKey);
      if (!step) {
        sound = false;
        return [];
      }
      waiting.delete(node.stepKey);
      const number = above && markAt(above.length, (count.used += 1));
      const marks = above && number !== null ? [...above, number] : null;
      const inside = { used: 0 };
      return {
        number,
        place: marks && marks.join('.'),
        step,
        branches: node.branches.map((branch) => ({
          ...branch,
          steps: level(branch.steps, branch.unordered ? null : marks, inside),
        })),
      };
    });
  const numbered = level(nodes, content.order === null ? null : []);
  return sound && waiting.size === 0 ? numbered : unnumbered(content);
}

/** Every step in reading order, branches included. */
export function flattenSteps(steps: NumberedStep[]): NumberedStep[] {
  return steps.flatMap((step) => [
    step,
    ...step.branches.flatMap((branch) => flattenSteps(branch.steps)),
  ]);
}

/** How many steps are the flow's own, and how many sit inside its cards. */
export function countSteps(steps: NumberedStep[]): { top: number; nested: number } {
  return { top: steps.length, nested: flattenSteps(steps).length - steps.length };
}
