/**
 * @module shared/workflows/flowContent
 * @description Turns one flow, as Workflows answers it, into the steps the panel keeps.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import { HIDDEN_FOLDER_CODE, rawFlowSchema } from '../schemas/workflows';
import { readSteps } from './flowSteps';
import { isMapped, valuesInside } from './fieldValue';
import type { FlowContent, FlowStep } from './types';

/** Marks what each step returns that another one uses. */
function markUsed(steps: FlowStep[]): FlowStep[] {
  const used = new Set(
    steps
      .flatMap(({ fields }) => fields.flatMap(({ value }) => valuesInside(value)))
      .filter(isMapped)
      .map(({ fromStep, output }) => JSON.stringify([fromStep, output])),
  );
  return steps.map((step) => ({
    ...step,
    returns: step.returns.map((each) => ({
      ...each,
      used: used.has(JSON.stringify([step.key, each.key])),
    })),
  }));
}

/** Parse `GET /publisher/flo/<id>`. Throws a `ZodError` when a step is not in the tested shape. */
export function parseFlowContent(flowId: number, data: unknown): FlowContent {
  const { flo } = rawFlowSchema.parse(data);
  const { group } = flo;
  const { steps, order, unordered } = readSteps(flo);
  return {
    flowId,
    ...(group &&
      group.code !== HIDDEN_FOLDER_CODE && {
        folder: {
          id: group.id,
          name: group.name ?? null,
          parentPath: group.path ? group.path.split('.').map(Number) : [],
        },
      }),
    steps: markUsed(steps),
    order,
    ...(order === null && { unordered }),
  };
}
