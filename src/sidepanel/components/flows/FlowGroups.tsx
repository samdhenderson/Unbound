/**
 * @module sidepanel/components/flows/FlowGroups
 * @description The flows a search or a filter left, each folder's under its full path. A match
 * five folders down costs one heading, not five.
 *
 * @see docs/component-primitives.md
 */
import React from 'react';
import type { FlowGroup, FlowListRow } from '../../flows/flowModel';
import FlowLine from './FlowLine';

/** Props for {@link FlowGroups}. */
export interface FlowGroupsProps {
  groups: readonly FlowGroup[];
  /** How many flows to mount. Each heading counts every match in its folder. */
  limit: number;
  onOpenFlow: (row: FlowListRow) => void;
}

/** Folders with matches, in folder order. */
const FlowGroups: React.FC<FlowGroupsProps> = ({ groups, limit, onOpenFlow }) => {
  const starts = groups.map((_, at) =>
    groups.slice(0, at).reduce((sum, { rows }) => sum + rows.length, 0),
  );
  return (
    <div className="space-y-(--sp-rung)">
      {groups.map(({ folderId, name, path, inProject, rows }, at) => {
        if (starts[at] >= limit) return null;
        const parents = path?.slice(0, -1) ?? [];
        const above = inProject ? ['Connector projects', ...parents] : parents;
        return (
          <div key={folderId} className="rounded-md border border-neutral-200 bg-white p-1.5">
            <div className="flex items-baseline gap-3 px-(--sp-row-x) pt-1.5 pb-1">
              <h3
                id={`flow-group-${folderId}`}
                className="min-w-0 flex-1 break-words text-xs text-neutral-600"
              >
                {above.map((parent) => `${parent} › `)}
                <span className="font-semibold text-neutral-900">{name}</span>
                {path === null && <span className="block italic">Parent folder did not load</span>}
              </h3>
              <span className="shrink-0 text-xs tabular-nums text-neutral-600">
                {rows.length.toLocaleString()}
              </span>
            </div>
            <ul aria-labelledby={`flow-group-${folderId}`}>
              {rows.slice(0, limit - starts[at]).map((row) => (
                <FlowLine key={row.flow.id} row={row} onOpen={() => onOpenFlow(row)} />
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
};

export default FlowGroups;
