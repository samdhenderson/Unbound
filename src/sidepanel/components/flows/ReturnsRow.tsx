/**
 * @module sidepanel/components/flows/ReturnsRow
 * @description The values a step hands on. The ones later steps use show; the rest wait behind a
 * count.
 */
import React, { useId, useState } from 'react';
import type { FlowStep } from '../../../shared/workflows/types';
import { Button } from '../shared';
import FlowValuePill from './FlowValuePill';
import { useFlowSteps } from './flowStepsContext';
import { FIELD_GRID, FIELD_LABEL } from './stepFieldClasses';

const ReturnsRow: React.FC<{ step: FlowStep }> = ({ step: { key, name, returns, layout } }) => {
  const [open, setOpen] = useState(false);
  const restId = useId();
  const source = useFlowSteps().steps.get(key);
  if (returns.length === 0) return null;
  const used = returns.filter((each) => each.used);
  const rest = returns.filter((each) => !each.used);
  const takes = layout === 'takes';
  const values = rest.length === 1 ? 'value' : 'values';
  const allRest = takes ? `Takes ${rest.length} ${values}` : `${rest.length} returned ${values}`;
  const pills = (list: typeof returns) =>
    list.map((each) => (
      <FlowValuePill key={each.key} fromStep={key} output={each.key} name={each.name} returned />
    ));
  const more = rest.length > 0 && (
    <Button
      variant="ghost"
      size="xs"
      icon={open ? 'chevron-down' : 'chevron-right'}
      expanded={open}
      controls={open ? restId : undefined}
      onClick={() => setOpen((was) => !was)}
    >
      {used.length > 0 ? `+${rest.length} more` : allRest}{' '}
      <span className="sr-only">
        {used.length > 0 && `${values} `}
        {takes ? 'in' : 'from'} {source?.place ? `step ${source.place}` : name}
      </span>
    </Button>
  );
  const opened = open && (
    <div id={restId} className="flex w-full flex-wrap gap-1.5">
      {pills(rest)}
    </div>
  );
  if (used.length === 0) {
    return (
      <div className="space-y-1.5 border-t border-neutral-200 pt-2">
        {more}
        {opened}
      </div>
    );
  }
  return (
    <dl className={`border-t border-neutral-200 pt-2 ${FIELD_GRID}`}>
      <dt className={`font-semibold ${FIELD_LABEL}`}>{takes ? 'Takes' : 'Returns'}</dt>
      <dd className="flex min-w-0 flex-wrap items-center gap-1.5">
        {pills(used)}
        {more}
        {opened}
      </dd>
    </dl>
  );
};

export default ReturnsRow;
