/**
 * @module sidepanel/components/rules/builder/sentence/StatusLine
 * @description The sentence editor's status line, for assistive tech. It says what the last
 * edit did, such as "Moved “title is VP” up.".
 *
 * @remarks
 * - A polite live region, so a screen reader announces each edit. Visually hidden: the edit
 *   itself is what a sighted reader sees.
 * - Empty until an edit lands. A refused edit is said under its row instead.
 *
 * @see docs/rule-builder.md
 */
import React from 'react';

/** Props for {@link StatusLine}. */
interface StatusLineProps {
  /** What the last edit did, or `null`. */
  text: string | null;
}

/** Renders the last edit's status sentence. */
const StatusLine: React.FC<StatusLineProps> = ({ text }) => (
  <p role="status" aria-live="polite" className="sr-only">
    {text}
  </p>
);

export default StatusLine;
