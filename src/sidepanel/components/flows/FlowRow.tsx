/**
 * @module sidepanel/components/flows/FlowRow
 * @description One flow as a list row: its name and state, its folder, and the cards it uses or
 * where the search matched. The whole row opens the flow.
 *
 * @remarks
 * - A match names the step and field, never the text around it, which can hold a secret.
 * - The cards read "Uses", A to Z, so the line never reads as a running order.
 *
 * @see docs/component-primitives.md
 */
import React, { useId } from 'react';
import { Badge, ListRow, StretchedButton } from '../shared';
import Icon from '../shared/Icon';
import type { FlowListRow, FlowMatchPlace } from '../../flows/flowModel';
import FolderPath from './FolderPath';

/** Props for {@link FlowRow}. */
export interface FlowRowProps {
  row: FlowListRow;
  /** Open the flow's page. */
  onOpen: () => void;
}

const placeText = ({ step, field }: FlowMatchPlace) =>
  field === null ? step : `${step}, ${field}`;

/** One flow in a list. */
const FlowRow: React.FC<FlowRowProps> = ({ row, onOpen }) => {
  const nameId = useId();
  const { flow, folderPath, uses, places } = row;
  const usesText = `Uses ${uses.join(', ')}`;
  return (
    <ListRow
      className="relative flex items-center justify-between gap-4"
      testId={`flow-${flow.id}`}
    >
      <StretchedButton label="Open flow" describedBy={nameId} onClick={onOpen} />
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-(--sp-inline)">
          <h3 id={nameId} className="min-w-0 break-words text-sm font-semibold text-neutral-900">
            {flow.name}
          </h3>
          <Badge variant={flow.on ? 'success' : 'neutral'}>{flow.on ? 'On' : 'Off'}</Badge>
          {flow.helper && <Badge variant="neutral">Helper</Badge>}
          {flow.connectorType && !flow.helper && (
            <Badge variant="neutral">{flow.connectorType}</Badge>
          )}
        </div>
        <p className="break-words text-xs text-neutral-600">
          <FolderPath path={folderPath} />
        </p>
        {places.length > 0 ? (
          <p className="mt-0.5 break-words text-xs text-neutral-600">
            In {places.map(placeText).join(' · ')}
          </p>
        ) : (
          uses.length > 0 && (
            <p className="mt-0.5 truncate text-xs text-neutral-600" title={usesText}>
              {usesText}
            </p>
          )
        )}
      </div>
      <Icon type="chevron-right" size="sm" className="shrink-0 text-neutral-400" />
    </ListRow>
  );
};

export default FlowRow;
