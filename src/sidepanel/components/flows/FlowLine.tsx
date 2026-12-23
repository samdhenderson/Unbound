/**
 * @module sidepanel/components/flows/FlowLine
 * @description One flow under its folder's name: its own name, type and state on one line, and
 * where the search matched. The whole row opens the flow.
 *
 * @see docs/component-primitives.md
 */
import React, { useId } from 'react';
import { ListRow, StretchedButton } from '../shared';
import Icon from '../shared/Icon';
import type { FlowListRow } from '../../flows/flowModel';
import FlowBadges from './FlowBadges';
import { placesText } from './flowsListClaims';

/** Props for {@link FlowLine}. */
export interface FlowLineProps {
  row: FlowListRow;
  /** Open the flow's page. */
  onOpen: () => void;
}

/** One flow in a folder. */
const FlowLine: React.FC<FlowLineProps> = ({ row: { flow, places }, onOpen }) => {
  const nameId = useId();
  return (
    <ListRow
      as="li"
      frame="flush"
      density="row"
      className="flex items-center gap-3 rounded-md after:hidden hover:bg-neutral-50"
      testId={`flow-${flow.id}`}
    >
      <StretchedButton label="Open flow" describedBy={nameId} onClick={onOpen} />
      <div className="min-w-0 flex-1">
        <p id={nameId} className="break-words text-sm text-neutral-900">
          {flow.name}
        </p>
        {places.length > 0 && (
          <p className="mt-0.5 break-words text-xs text-neutral-600">{placesText(places)}</p>
        )}
      </div>
      <div className="flex shrink-0 flex-row-reverse items-center gap-1">
        <FlowBadges flow={flow} />
      </div>
      <Icon type="chevron-right" size="sm" className="shrink-0 text-neutral-400" />
    </ListRow>
  );
};

export default FlowLine;
