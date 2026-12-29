/**
 * @module sidepanel/components/flows/FlowLink
 * @description A flow a card names, as a chip that opens it.
 */
import React from 'react';
import { LinkChip } from '../shared';
import { useFlowSteps } from './flowStepsContext';

const FlowLink: React.FC<{ flowId: number }> = ({ flowId }) => {
  const { catalog, onOpenFlow } = useFlowSteps();
  const flow = catalog.flows.get(flowId);
  if (!flow)
    return <span className="italic text-neutral-600">A flow in no folder that loaded</span>;
  return <LinkChip icon="flow" name={flow.name} onClick={() => onOpenFlow(flow.id)} />;
};

export default FlowLink;
