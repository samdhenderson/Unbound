/**
 * @module sidepanel/components/flows/FlowValuePill
 * @description A value one step hands to another: the place it comes from, then its name. Pressing it
 * leaves the steps that use it.
 */
import React from 'react';
import type { FlowMatchPassed } from '../../flows/flowModel';
import { passedValue } from '../../flows/valueFilter';
import { ValueToggle } from '../shared';
import { useFlowSteps } from './flowStepsContext';
import { useValueToggle } from './useValueFilter';

export interface FlowValuePillProps {
  /** The key of the step that returns it. */
  fromStep: string;
  /** Which of that step's returns it is. */
  output?: string;
  name?: string;
  /** The part of the value that is used, `profile.email`. */
  path?: string;
  /** Shown on the step that returns it, so its place is left out. */
  returned?: boolean;
}

const Source: React.FC<{ place: string | null; step?: string }> = ({ place, step }) => {
  const classes = 'rounded-xl bg-neutral-100 px-1.5 font-normal text-neutral-700';
  if (place === null) return <span className={classes}>{step ?? 'Another step'}</span>;
  return (
    <span className={`shrink-0 font-mono ${classes}`}>
      <span className="sr-only">Step </span>
      {place}
    </span>
  );
};

const Name: React.FC<{ name?: string; path?: string }> = ({ name, path }) => (
  <>
    <span className="min-w-0 wrap-anywhere">{name ?? 'Value'}</span>
    {path && <span className="min-w-0 font-mono font-normal wrap-anywhere">{path}</span>}
  </>
);

/** The same pill in a search result, where there is nothing to filter. */
export const PassedPill: React.FC<{ value: FlowMatchPassed }> = ({ value }) => (
  <ValueToggle look="pill" className="pl-1 pr-2.5">
    <Source place={value.place} />
    <Name name={value.name} path={value.path} />
  </ValueToggle>
);

const FlowValuePill: React.FC<FlowValuePillProps> = ({
  fromStep,
  output,
  name,
  path,
  returned,
}) => {
  const source = useFlowSteps().steps.get(fromStep);
  const toggle = useValueToggle(passedValue({ fromStep, output, name, path }));
  return (
    <ValueToggle look="pill" {...toggle} className={`pr-2.5 ${returned ? 'pl-2.5' : 'pl-1'}`}>
      {!returned && <Source place={source?.place ?? null} step={source?.step.name} />}
      <Name name={name} path={path} />
    </ValueToggle>
  );
};

export default FlowValuePill;
