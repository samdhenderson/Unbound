/**
 * @module sidepanel/components/flows/FlowMatches
 * @description Where a search matched inside a flow: the step, then the text with the match
 * marked. A Lookup shows its row, and a condition both of its sides.
 *
 * @see docs/component-primitives.md
 */
import React, { useState } from 'react';
import { Button } from '../shared';
import type { FlowMatchPlace, FlowMatchSide } from '../../flows/flowModel';
import { PassedPill } from './FlowValuePill';
import { isNumberedItem, placeText } from './flowsListClaims';

/** Matches shown before the rest are asked for. */
const FIRST = 3;

const Side: React.FC<{ side: FlowMatchSide }> = ({ side }) => {
  if (typeof side === 'string') return <span className="text-neutral-600">{side}</span>;
  if ('kind' in side) return <PassedPill value={side} />;
  return (
    <span>
      {side.before}
      {side.hit && (
        <mark className="rounded-sm bg-warning-light text-neutral-900 ring-1 ring-warning">
          {side.hit}
        </mark>
      )}
      {side.after}
    </span>
  );
};

const HEADER =
  'border-b border-neutral-200 bg-neutral-50 px-2 py-1 text-left font-semibold text-neutral-600';

const Match: React.FC<{ match: FlowMatchPlace }> = ({ match: { field, text, part, within } }) => {
  if (!text) return null;
  if (within?.kind === 'lookup') {
    return (
      <div className="overflow-hidden rounded-md border border-neutral-200">
        <table className="w-full table-fixed">
          <thead>
            <tr>
              <th scope="col" className={`w-3/5 ${HEADER}`}>
                When value is
              </th>
              <th scope="col" className={HEADER}>
                Returns
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="align-top">
              <td className="px-2 py-1.5">
                <Side side={within.when} />
              </td>
              <td className="px-2 py-1.5">
                <Side side={within.returns} />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }
  if (within?.kind === 'condition') {
    return (
      <p>
        <Side side={within.left} /> <span className="text-neutral-600">{within.word}</span>
        {within.right !== null && (
          <>
            {' '}
            <Side side={within.right} />
          </>
        )}
      </p>
    );
  }
  // A match in the field's own name marks the name, so the label would say it twice.
  const label = part === 'value' && !isNumberedItem(field) ? field : null;
  return (
    <p>
      {label && <span className="mr-2 text-neutral-600">{label}</span>}
      <Side side={text} />
    </p>
  );
};

/** Props for {@link FlowMatches}. */
export interface FlowMatchesProps {
  places: readonly FlowMatchPlace[];
  /** The flow's name, which tells one row's button from the next one's. */
  flowName: string;
}

/** A flow's matches, the first three until asked for more. Sits beside the row's open button. */
const FlowMatches: React.FC<FlowMatchesProps> = ({ places, flowName }) => {
  const [open, setOpen] = useState(false);
  if (places.length === 0) return null;
  const more = places.length - FIRST;
  return (
    <div className="mt-2 text-xs text-neutral-900">
      <ul className="space-y-2">
        {(open ? places : places.slice(0, FIRST)).map((match, at) => (
          <li
            key={at}
            className={`space-y-1 wrap-anywhere ${match.text || at === 0 ? 'border-t border-neutral-200 pt-2' : ''}`}
          >
            <p className="text-neutral-600">
              {match.place === null && 'In '}
              {placeText(match)}
            </p>
            <Match match={match} />
          </li>
        ))}
      </ul>
      {more > 0 && (
        // Above the row's own button, which covers the row.
        <div className="relative z-10 mt-1 w-fit">
          <Button variant="link" size="xs" expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Show fewer' : `+${more.toLocaleString()} more`}{' '}
            <span className="sr-only">matches in {flowName}</span>
          </Button>
        </div>
      )}
    </div>
  );
};

export default FlowMatches;
