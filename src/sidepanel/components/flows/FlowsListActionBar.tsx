/**
 * @module sidepanel/components/flows/FlowsListActionBar
 * @description The flows list's action strip: the search and its filters, and no verbs, because
 * the panel only reads flows.
 *
 * @see docs/action-bars.md
 */
import React from 'react';
import { ActionBar } from '../shared';

/** Props for {@link FlowsListActionBar}. */
export interface FlowsListActionBarProps {
  /** The search row, and the filter card it opens. */
  search: React.ReactNode;
}

/** The flows list's strip. */
const FlowsListActionBar: React.FC<FlowsListActionBarProps> = ({ search }) => (
  <ActionBar
    ariaLabel="Actions for the flows list"
    actions={[]}
    subRow={search}
    testId="flows-list-action-bar"
  />
);

export default FlowsListActionBar;
