/**
 * @module sidepanel/components/flows/FlowBadges
 * @description A flow's state and type as badges, in the filter's words. A standard flow's type
 * goes unsaid.
 */
import React from 'react';
import { Badge } from '../shared';
import type { WorkflowsFlow } from '../../../shared/workflows/types';
import { flowTypeOf } from '../../flows/flowModel';

/** On or Off, then Helper or Connector. */
const FlowBadges: React.FC<{ flow: WorkflowsFlow }> = ({ flow }) => {
  const type = flowTypeOf(flow);
  return (
    <>
      <Badge variant={flow.on ? 'success' : 'neutral'}>{flow.on ? 'On' : 'Off'}</Badge>
      {type !== 'standard' && (
        <Badge variant="neutral">{type === 'helper' ? 'Helper' : 'Connector'}</Badge>
      )}
    </>
  );
};

export default FlowBadges;
