/**
 * @module sidepanel/components/shared/TimestampFacts
 * @description An entity's Okta timestamps in a rung's body: each a label over its date, and
 * how long ago when recency is what an admin reads it for.
 *
 * @remarks
 * - The page header states no timestamps; this is where a rung puts them.
 * - A timestamp Okta did not report is left out, and with none it renders nothing.
 *
 * @see docs/page-shell.md
 */
import React from 'react';
import { formatDateShort, getRelativeTime } from '../../../shared/utils/dateFormat';
import { Fact, FactList } from './FactList';

/** One timestamp. */
export interface TimestampFact {
  label: string;
  /** The ISO timestamp as Okta reported it; absent or unparseable leaves the fact out. */
  date?: string | null;
  /** Add how long ago after the date. */
  recency?: boolean;
}

/** Props for {@link TimestampFacts}. */
export interface TimestampFactsProps {
  facts: TimestampFact[];
}

/** The rung body's timestamp facts. */
const TimestampFacts: React.FC<TimestampFactsProps> = ({ facts }) => {
  // `getRelativeTime` is null for an absent or unparseable date, so it gates every fact.
  const shown = facts.flatMap((fact) => {
    const ago = getRelativeTime(fact.date);
    return fact.date && ago ? [{ ...fact, date: fact.date, ago }] : [];
  });
  if (shown.length === 0) return null;

  return (
    <FactList layout="tiles">
      {shown.map((fact) => (
        <Fact key={fact.label} label={fact.label}>
          {formatDateShort(fact.date)}
          {fact.recency && (
            <span className="text-neutral-600">
              {' '}
              <span aria-hidden="true">·</span> {fact.ago}
            </span>
          )}
        </Fact>
      ))}
    </FactList>
  );
};

export default TimestampFacts;
