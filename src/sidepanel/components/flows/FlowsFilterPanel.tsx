/**
 * @module sidepanel/components/flows/FlowsFilterPanel
 * @description The flows list's filter card: status, type, apps and folder, which combine. Apps
 * and folders open a picker, so the card keeps its height however many there are.
 *
 * @remarks
 * - A pill at zero stands down only when that zero is settled. Until then it counts the flows
 *   that loaded, not the org.
 *
 * @see docs/component-primitives.md
 */
import React, { useId, useRef } from 'react';
import { Button, FilterPill, PickerField } from '../shared';
import type { FlowFilters } from '../../flows/flowModel';
import type { FlowFilterCounts } from '../../flows/listRows';
import { STATUS_OPTIONS, TYPE_OPTIONS, appsText } from './flowFilterWords';

/** Props for {@link FlowsFilterPanel}. */
export interface FlowsFilterPanelProps {
  /** DOM id of the card: the toggle's `aria-controls`. */
  id: string;
  filters: FlowFilters;
  onChange: (filters: FlowFilters) => void;
  /** How many flows each pill leaves; `null` while a search is still finding them. */
  counts: Pick<FlowFilterCounts, 'status' | 'type'> | null;
  /** Whether a zero is a fact, with every flow listed and searched. */
  settled: boolean;
  /** What the counts leave out, in one sentence. */
  note?: string;
  /** The chosen folder's path. */
  folder?: string;
  onPickApps: () => void;
  onPickFolder: () => void;
  /** Reset every filter; absent when none is on. */
  onClear?: () => void;
  /** Close the card (Escape). */
  onClose: () => void;
}

const Axis: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => {
  const labelId = useId();
  return (
    <div className="flex items-baseline gap-(--sp-inline)" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="w-12 shrink-0 text-xs font-medium text-neutral-600">
        {label}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap gap-(--sp-inline)">{children}</div>
    </div>
  );
};

/** The filter card under the search row. */
const FlowsFilterPanel: React.FC<FlowsFilterPanelProps> = ({
  id,
  filters,
  onChange,
  counts,
  settled,
  note,
  folder,
  onPickApps,
  onPickFolder,
  onClear,
  onClose,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const words = (label: string, count: number | undefined) =>
    count === undefined ? label : `${label} (${count.toLocaleString()})`;
  const standsDown = (count: number | undefined, active: boolean) =>
    settled && count === 0 && !active;

  return (
    <div
      id={id}
      ref={cardRef}
      className="animate-rise-in mt-(--sp-field) space-y-(--sp-field) border-t border-neutral-100 pt-(--sp-field)"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onClose();
      }}
    >
      <Axis label="Status">
        {STATUS_OPTIONS.map(({ value, label }) => (
          <FilterPill
            key={value}
            active={filters.status === value}
            onClick={() => onChange({ ...filters, status: value })}
            disabled={standsDown(counts?.status[value], filters.status === value)}
          >
            {words(label, counts?.status[value])}
          </FilterPill>
        ))}
      </Axis>
      <Axis label="Type">
        {TYPE_OPTIONS.map(({ value, label }) => (
          <FilterPill
            key={value}
            active={filters.type === value}
            onClick={() => onChange({ ...filters, type: value })}
            disabled={standsDown(counts?.type[value], filters.type === value)}
          >
            {words(label, counts?.type[value])}
          </FilterPill>
        ))}
      </Axis>
      <Axis label="Apps">
        <div className="min-w-0 flex-1">
          <PickerField
            label="Apps"
            value={filters.apps.length > 0 ? appsText(filters.apps) : undefined}
            title={filters.apps.join(', ') || undefined}
            placeholder="Any app"
            onClick={onPickApps}
          />
        </div>
      </Axis>
      <Axis label="Folder">
        <div className="min-w-0 flex-1">
          <PickerField
            label="Folder"
            value={folder}
            title={folder}
            placeholder="Any folder"
            onClick={onPickFolder}
          />
        </div>
      </Axis>
      {(note || onClear) && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-neutral-600">{note}</p>
          {onClear && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                // This button goes with the filters. Focus stays in the card, where Escape closes it.
                cardRef.current?.querySelector('button')?.focus();
                onClear();
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default FlowsFilterPanel;
