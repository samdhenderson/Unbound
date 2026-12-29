/**
 * @module sidepanel/components/flows/FlowsReadOffer
 * @description {@link FlowsReadPrompt} when a Workflows tab can take the read; otherwise the
 * press that gets one.
 */
import React from 'react';
import { useFlowsStore } from '../../flows/flowsStore';
import { Button } from '../shared';
import WithheldMark from '../rules/builder/preview/WithheldMark';
import FlowsReadPrompt, { type FlowsReadPromptProps } from './FlowsReadPrompt';

const FlowsReadOffer: React.FC<FlowsReadPromptProps> = (props) => {
  const { tab, openWorkflows } = useFlowsStore();
  if (tab.status === 'ready') return <FlowsReadPrompt {...props} />;
  return (
    <div className="flex items-center justify-between gap-3">
      <WithheldMark word="Not read" />
      {tab.status !== 'unsupported' && (
        <Button size="sm" variant="secondary" onClick={openWorkflows}>
          {tab.status === 'signed-out' ? 'Sign in to Workflows' : 'Open Workflows'}
        </Button>
      )}
    </div>
  );
};

export default FlowsReadOffer;
