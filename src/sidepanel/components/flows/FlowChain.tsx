/**
 * @module sidepanel/components/flows/FlowChain
 * @description What a flow calls, or what calls it: one outline, opened a level at a time.
 *
 * @see docs/claims.md
 */
import React, { useId, useMemo, useState } from 'react';
import type { ChainDirection, ChainRow as Row } from '../../flows/flowModel';
import { layOutChain } from '../../flows/chain';
import type { FlowContentState, FlowsCatalog } from '../../flows/flowsStore';
import { Badge, Button, DetailSection, DisclosureRow, TextLink } from '../shared';
import WithheldMark from '../rules/builder/preview/WithheldMark';
import FolderPath from './FolderPath';

const FIRST = 5;
const STEP = 20;

const flowCount = (n: number, onOnly: boolean) =>
  `${n.toLocaleString()} ${n === 1 ? 'flow' : 'flows'}${onOnly ? ` that ${n === 1 ? 'is' : 'are'} on` : ''}`;

/** `Step 3`, `Steps 3 and 5.B`, `Steps 2, 3 and 5.B.II`. */
function stepText(places: string[]): string {
  if (places.length === 1) return `Step ${places[0]}`;
  return `Steps ${places.slice(0, -1).join(', ')} and ${places[places.length - 1]}`;
}

interface RowsProps {
  rows: Row[];
  direction: ChainDirection;
  /** Whether a row's own next level may be counted yet. */
  settled: boolean;
  onOnly: boolean;
  onToggle: (path: string) => void;
  onOpenFlow: (flowId: number) => void;
  id?: string;
}

const ChainRow: React.FC<Omit<RowsProps, 'rows' | 'id'> & { row: Row }> = ({ row, ...rest }) => {
  const regionId = useId();
  const { flow, kind, stepNumbers, nextCount } = row;
  const next =
    rest.settled && nextCount !== null
      ? `${rest.direction === 'calls' ? 'Calls' : 'Called by'} ${flowCount(nextCount, rest.onOnly)}`
      : null;
  return (
    <li>
      <div className="flex flex-wrap items-center gap-(--sp-inline)">
        {flow ? (
          <TextLink onClick={() => rest.onOpenFlow(flow.id)}>{flow.name}</TextLink>
        ) : (
          <span className="text-sm italic text-neutral-600">A flow in no folder that loaded</span>
        )}
        {flow && !flow.on && <Badge variant="neutral">Off</Badge>}
        {kind === 'loop' && <Badge variant="warning">Loop</Badge>}
      </div>
      <p className="mt-0.5 break-words text-xs text-neutral-600">
        {stepNumbers && stepNumbers.length > 0 && stepText(stepNumbers)}
        {stepNumbers && stepNumbers.length > 0 && flow && ' · '}
        {flow && <FolderPath path={row.folderPath} />}
      </p>
      {kind === 'unread' && <WithheldMark word="Not read" />}
      {kind === 'failed' && <WithheldMark word="Did not load" />}
      {next && (kind === 'repeat' || kind === 'deep') && (
        <p className="mt-1 text-xs text-neutral-600">
          {next}
          {kind === 'repeat' && ', shown above'}
        </p>
      )}
      {next && (kind === 'closed' || kind === 'open') && (
        <DisclosureRow
          size="sm"
          align="center"
          className="mt-0.5 py-1 text-neutral-700"
          open={kind === 'open'}
          controls={kind === 'open' ? regionId : undefined}
          onToggle={() => rest.onToggle(row.path)}
        >
          {next}
        </DisclosureRow>
      )}
      {next && kind === 'open' && (
        <div className="mt-1 border-l-2 border-neutral-200 pl-3">
          <ChainRows id={regionId} rows={row.rows} {...rest} />
        </div>
      )}
    </li>
  );
};

const ChainRows: React.FC<RowsProps> = ({ rows, id, ...rest }) => {
  const [shown, setShown] = useState(FIRST);
  return (
    <div id={id} className="space-y-3">
      <ul className="space-y-3">
        {rows.slice(0, shown).map((row) => (
          <ChainRow key={row.path} row={row} {...rest} />
        ))}
      </ul>
      {rows.length > shown && (
        <Button variant="ghost" size="sm" onClick={() => setShown(shown + STEP)}>
          {`Show ${Math.min(STEP, rows.length - shown)} more`}
        </Button>
      )}
    </div>
  );
};

interface FlowChainProps {
  rootId: number;
  direction: ChainDirection;
  catalog: FlowsCatalog;
  contents: ReadonlyMap<number, FlowContentState>;
  /** Every flow that could be a row is read, so the rows can be counted. */
  settled: boolean;
  /** The rows are flows that are on, and the counts say so. */
  onOnly?: boolean;
  /** Set when a row is known to be missing, which leaves the count out. */
  partial?: boolean;
  onOpenFlow: (flowId: number) => void;
  /** One line on what the rows cover. */
  note?: string;
  /** Said when there are no rows. Omit it unless that is settled. */
  none?: string;
  /** What is missing and how to get it, above the rows. */
  notice?: React.ReactNode;
  /** The offer to read more, below the rows. */
  offer?: React.ReactNode;
}

/** One card: Calls, or Called by. */
const FlowChain: React.FC<FlowChainProps> = ({
  rootId,
  direction,
  catalog,
  contents,
  settled,
  onOnly = false,
  partial = false,
  onOpenFlow,
  note,
  none,
  notice,
  offer,
}) => {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const { rows, total } = useMemo(
    () => layOutChain({ rootId, direction, catalog, contents, open }),
    [rootId, direction, catalog, contents, open],
  );
  const toggle = (path: string) =>
    setOpen((was) => {
      const now = new Set(was);
      if (!now.delete(path)) now.add(path);
      return now;
    });
  return (
    <DetailSection title={direction === 'calls' ? 'Calls' : 'Called by'}>
      {settled && !partial && rows.length > 0 && (
        <h3 className="text-xs font-medium text-neutral-600">
          {flowCount(rows.length, onOnly)}
          {total !== null &&
            total > rows.length &&
            ` · ${total.toLocaleString()} in the whole chain`}
        </h3>
      )}
      {note && <p className="mt-0.5 text-xs text-neutral-600">{note}</p>}
      <div className="mt-2 space-y-3">
        {notice}
        {rows.length === 0 && none && <p className="text-sm text-neutral-600">{none}</p>}
        {rows.length > 0 && (
          <ChainRows
            rows={rows}
            direction={direction}
            settled={settled}
            onOnly={onOnly}
            onToggle={toggle}
            onOpenFlow={onOpenFlow}
          />
        )}
        {offer}
      </div>
    </DetailSection>
  );
};

export default FlowChain;
