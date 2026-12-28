/**
 * @module sidepanel/components/flows/ValueFilterBar
 * @description Says which value the steps are filtered by, and shows them all again. It stays on
 * the page while empty, so a screen reader announces it when it fills.
 */
import React from 'react';
import { Button } from '../shared';
import { useFlowSteps } from './flowStepsContext';
import type { ValueFilter } from './useValueFilter';

const Picked: React.FC<{ value: NonNullable<ValueFilter['picked']> }> = ({ value }) => {
  const { steps } = useFlowSteps();
  if (value.kind === 'typed') {
    return (
      <strong className="min-w-0 truncate font-semibold" title={value.text}>
        {value.text}
      </strong>
    );
  }
  const source = steps.get(value.fromStep);
  const from = source?.place ? `step ${source.place}` : (source?.step.name ?? 'another step');
  const name = [value.name ?? 'Value', value.path].filter(Boolean).join(' ');
  return <strong className="min-w-0 font-semibold wrap-anywhere">{`${name} from ${from}`}</strong>;
};

const ValueFilterBar: React.FC<{ filter: ValueFilter }> = ({
  filter: { picked, showAll, barRef },
}) => (
  <div
    ref={barRef}
    tabIndex={-1}
    className={
      picked
        ? 'mb-2 flex items-center gap-3 rounded-md border border-primary-highlight bg-primary-light px-3 py-2'
        : undefined
    }
  >
    <div
      role="status"
      className={picked ? 'flex min-w-0 flex-1 gap-1 text-sm text-neutral-900' : undefined}
    >
      {picked && (
        <>
          <span className="shrink-0">Only steps with </span>
          <Picked value={picked} />
        </>
      )}
    </div>
    {picked && (
      <Button variant="link" size="xs" className="shrink-0" onClick={showAll}>
        Show all steps
      </Button>
    )}
  </div>
);

export default ValueFilterBar;
