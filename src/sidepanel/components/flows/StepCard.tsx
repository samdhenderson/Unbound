/**
 * @module sidepanel/components/flows/StepCard
 * @description One step: its mark, card name and app, then its fields and what it returns. Left
 * only to hold a match, it is a heading.
 */
import React from 'react';
import type { NumberedStep } from '../../flows/flowModel';
import { Badge, ListRow } from '../shared';
import LookupTable from './LookupTable';
import ObjectFields from './ObjectFields';
import ReturnsRow from './ReturnsRow';
import StepFields from './StepFields';
import { isRequestKeptBack, listedFields } from './listedFields';

interface StepCardProps {
  numbered: NumberedStep;
  /** Show its name without its fields. */
  isHeading?: boolean;
}

const StepCard: React.FC<StepCardProps> = ({ numbered, isHeading = false }) => {
  const { number, step } = numbered;
  return (
    <ListRow density="row" className={isHeading ? 'bg-neutral-50!' : undefined}>
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          {number !== null && (
            <Badge variant="neutral" className="shrink-0 font-mono">
              {number}
            </Badge>
          )}
          <h3 className="min-w-0 flex-1 text-sm font-semibold text-neutral-900 wrap-anywhere">
            {step.name}
          </h3>
          {step.app && (
            <Badge variant="neutral" className="shrink-0">
              {step.app}
            </Badge>
          )}
        </div>
        {!isHeading && (
          <>
            <StepFields fields={listedFields(numbered)} />
            {step.layout === 'lookup' && <LookupTable fields={step.fields} />}
            {step.layout === 'object' && <ObjectFields fields={step.fields} />}
            {isRequestKeptBack(step) && (
              <p className="text-xs text-neutral-600">Request contents not shown or searched.</p>
            )}
            <ReturnsRow step={step} />
          </>
        )}
      </div>
    </ListRow>
  );
};

export default StepCard;
