/**
 * @module sidepanel/components/flows/OffFlowsOffer
 * @description Says how many flows were left out of a read because they are off, beside the
 * button that reads them.
 *
 * @see docs/claims.md
 */
import React from 'react';
import { useFlowsStore } from '../../flows/flowsStore';
import { Button } from '../shared';

/** Props for {@link OffFlowsOffer}. */
export interface OffFlowsOfferProps {
  /** Flows that are off and not read. */
  count: number;
}

const OffFlowsOffer: React.FC<OffFlowsOfferProps> = ({ count }) => {
  const { tab, readAll } = useFlowsStore();
  if (count === 0) return null;
  const one = count === 1;
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm text-neutral-600">
        {`${count.toLocaleString()} ${one ? 'flow that is off was' : 'flows that are off were'} not read.`}
      </p>
      {tab.status === 'ready' && (
        <Button
          size="sm"
          variant="secondary"
          sublabel={`${count.toLocaleString()} ${one ? 'request' : 'requests'}`}
          onClick={() => void readAll({ includeOff: true })}
        >
          Read off flows
        </Button>
      )}
    </div>
  );
};

export default OffFlowsOffer;
