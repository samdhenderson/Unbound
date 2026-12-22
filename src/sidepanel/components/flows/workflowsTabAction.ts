/**
 * @module sidepanel/components/flows/workflowsTabAction
 * @description The press that makes the Workflows tab readable again, worded for why it is not.
 *
 * @see docs/claims.md
 */
import type { WorkflowsTabState } from '../../flows/flowsStore';

/**
 * @param tab - The Workflows tab the reads go through.
 * @param openWorkflows - Brings that tab forward, or opens one.
 * @returns The action, or `null` when the tab is ready or no tab would help.
 */
export function workflowsTabAction(
  tab: WorkflowsTabState,
  openWorkflows: () => void,
): { label: string; onClick: () => void } | null {
  if (tab.status === 'none') return { label: 'Open Workflows', onClick: openWorkflows };
  if (tab.status === 'signed-out') return { label: 'Sign in', onClick: openWorkflows };
  return null;
}
