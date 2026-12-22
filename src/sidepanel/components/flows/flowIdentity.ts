/**
 * @module sidepanel/components/flows/flowIdentity
 * @description Turns a flow into the header's identity descriptor, beside `policyIdentity` and
 * `ruleIdentity`.
 *
 * @see docs/page-shell.md
 */
import type { WorkflowsFlow } from '../../../shared/workflows/types';
import type { FlowContentState } from '../../flows/flowsStore';
import { summaryCount, type EntityIdentityDescriptor } from '../shared/identityDescriptor';

/**
 * Build the header's descriptor for a flow. The step count is left out until the steps are read.
 *
 * @param flow - The flow as its folder lists it.
 * @param content - Its steps, or why they are missing; `undefined` when not read.
 */
export function flowIdentity(
  flow: WorkflowsFlow,
  content: FlowContentState | undefined,
): EntityIdentityDescriptor {
  return {
    key: String(flow.id),
    name: flow.name,
    id: flow.externalId,
    summary: {
      lead: {
        mark: { tone: flow.on ? 'success' : 'warning', text: flow.on ? 'On' : 'Off' },
        traits: flow.helper
          ? ['Helper flow']
          : flow.connectorType
            ? [`${flow.connectorType} flow`]
            : [],
      },
      counts:
        content?.status === 'read' ? [summaryCount(content.content.steps.length, 'step')] : [],
    },
  };
}
