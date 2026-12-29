/**
 * @module sidepanel/components/flows/SavedFlowsLine
 * @description How old the flows on screen are, with the presses that reload them and that forget
 * what Chrome keeps of them.
 */
import React from 'react';
import { timeAgo } from '../../../shared/ruleUtils';
import { Button } from '../shared';

/** Props for {@link SavedFlowsLine}. */
export interface SavedFlowsLineProps {
  /** When the list was read, in epoch milliseconds. */
  readAt: number;
  refreshing: boolean;
  /** Reload the list, or without a Workflows tab to read through, get one. */
  action?: { label: string; icon?: 'refresh'; onClick: () => void };
  onClear: () => void;
}

const SavedFlowsLine: React.FC<SavedFlowsLineProps> = ({ readAt, refreshing, action, onClear }) => (
  <div className="flex flex-wrap items-center justify-between gap-(--sp-inline)">
    <p role="status" className="text-xs text-neutral-600">
      {refreshing ? 'Refreshing…' : `Loaded ${timeAgo(new Date(readAt).toISOString())}`}
    </p>
    <div className="flex gap-(--sp-inline)">
      {action && (
        // Not `loading`, which would disable the button and drop its focus.
        <Button
          size="sm"
          variant="ghost"
          icon={action.icon}
          unavailableReason={refreshing ? 'Already refreshing' : undefined}
          onClick={action.onClick}
        >
          {action.label}
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={onClear}>
        Clear saved flows
      </Button>
    </div>
  </div>
);

export default SavedFlowsLine;
