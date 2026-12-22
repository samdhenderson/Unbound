/**
 * @module sidepanel/components/rules/builder/preview/WithheldMark
 * @description A withheld value in the preview: a short word in the number's place. With a
 * reason it is the shared `ReasonMark`, reachable by keyboard; without one, plain text.
 *
 * @see docs/claims.md
 */
import React from 'react';
import { ReasonMark } from '../../../shared';

/** Props for {@link WithheldMark}. */
export interface WithheldMarkProps {
  /** The short word on screen ("Not stated"). */
  word: string;
  /** Why there is no value; absent for a mark that needs none ("Not run"). */
  reason?: string;
  /** `lg` stands in for the answer's large number. */
  size?: 'sm' | 'lg';
  /** `danger` for a read that failed. */
  tone?: 'withheld' | 'danger';
}

const SIZE = { sm: 'text-xs', lg: 'text-lg leading-8' } as const;

/** The non-answer register, with its reason when it has one. */
const WithheldMark: React.FC<WithheldMarkProps> = ({
  word,
  reason,
  size = 'sm',
  tone = 'withheld',
}) =>
  reason === undefined ? (
    <span className={`inline-flex min-h-6 items-center italic text-neutral-600 ${SIZE[size]}`}>
      {word}
    </span>
  ) : (
    <ReasonMark reason={reason} size={size} tone={tone}>
      {word}
    </ReasonMark>
  );

export default WithheldMark;
