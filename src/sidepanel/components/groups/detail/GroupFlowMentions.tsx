/**
 * @module sidepanel/components/groups/detail/GroupFlowMentions
 * @description The flows that mention a group, those that hold its id apart from those that hold
 * only its name, each with the steps that do.
 */
import React from 'react';
import { Eyebrow, LinkChip } from '../../shared';
import FlowBadges from '../../flows/FlowBadges';
import FolderPath from '../../flows/FolderPath';
import { placeText } from '../../flows/flowsListClaims';
import type { FlowListRow } from '../../../flows/flowModel';
import { splitMentions } from '../../../flows/groupLookup';

/** Each step once. Under By ID, one that holds only the name says so. */
const stepsOf = ({ places }: FlowListRow, underId: boolean) => [
  ...new Set(
    places.map(
      (place) => `${placeText(place)}${underId && place.by === 'name' ? ', by name' : ''}`,
    ),
  ),
];

const Mentions: React.FC<GroupFlowMentionsProps & { title: 'By ID' | 'By name' }> = ({
  title,
  rows,
  onOpenFlow,
}) =>
  rows.length > 0 && (
    <section className="space-y-1.5 pt-2">
      <Eyebrow as="h3">{title}</Eyebrow>
      <ul aria-label={title} className="space-y-2.5">
        {rows.map((row) => (
          <li key={row.flow.id} className="space-y-1 border-t border-neutral-200 pt-2.5">
            <div className="flex items-start justify-between gap-2">
              <LinkChip icon="flow" name={row.flow.name} onClick={() => onOpenFlow(row.flow.id)} />
              <div className="flex shrink-0 flex-row-reverse items-center gap-1">
                <FlowBadges flow={row.flow} />
              </div>
            </div>
            <p className="wrap-anywhere text-xs text-neutral-600">
              {row.folderPath && 'In '}
              <FolderPath path={row.folderPath} />
            </p>
            <ul className="wrap-anywhere text-sm text-neutral-900">
              {stepsOf(row, title === 'By ID').map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );

/** Props for {@link GroupFlowMentions}. */
export interface GroupFlowMentionsProps {
  rows: readonly FlowListRow[];
  onOpenFlow: (flowId: number) => void;
}

/** Both lists, a flow in only one of them. */
const GroupFlowMentions: React.FC<GroupFlowMentionsProps> = ({ rows, onOpenFlow }) => {
  const { byId, byName } = splitMentions(rows);
  return (
    <>
      <Mentions title="By ID" rows={byId} onOpenFlow={onOpenFlow} />
      <Mentions title="By name" rows={byName} onOpenFlow={onOpenFlow} />
    </>
  );
};

export default GroupFlowMentions;
