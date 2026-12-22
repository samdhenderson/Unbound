/**
 * @module sidepanel/components/flows/FlowsFilterPanel
 * @description The flows list's filter card: on or off, helper flows, and one app, which
 * combine, with a quiet Clear while any is on.
 *
 * @remarks
 * - A pill at zero stands down only when every folder loaded. Until then a zero counts the
 *   flows that loaded, not the org.
 *
 * @see docs/component-primitives.md
 */
import React, { useId, useState } from 'react';
import { Button, FilterPill } from '../shared';
import type { FlowFilters } from '../../flows/flowModel';

/** App pills shown before the rest are asked for. */
const APPS_SHOWN = 8;

const STATUSES: { value: FlowFilters['status']; label: string; count: 'all' | 'on' | 'off' }[] = [
  { value: 'all', label: 'All', count: 'all' },
  { value: 'on', label: 'On', count: 'on' },
  { value: 'off', label: 'Off', count: 'off' },
];

/** Props for {@link FlowsFilterPanel}. */
export interface FlowsFilterPanelProps {
  /** DOM id of the card: the toggle's `aria-controls`. */
  id: string;
  filters: FlowFilters;
  onChange: (filters: FlowFilters) => void;
  counts: {
    all: number;
    on: number;
    off: number;
    helpers: number;
    apps: { app: string; count: number }[];
  };
  /** Whether the counts cover every flow, so a zero is a fact. */
  complete: boolean;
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
      <div className="flex min-w-0 flex-wrap gap-(--sp-inline)">{children}</div>
    </div>
  );
};

/** The filter card under the search row. */
const FlowsFilterPanel: React.FC<FlowsFilterPanelProps> = ({
  id,
  filters,
  onChange,
  counts,
  complete,
  onClear,
  onClose,
}) => {
  const [allApps, setAllApps] = useState(false);
  const { status, helpersOnly, app } = filters;
  const apps =
    allApps || counts.apps.length <= APPS_SHOWN
      ? counts.apps
      : counts.apps.filter((entry, index) => index < APPS_SHOWN || entry.app === app);
  const standsDown = (count: number, active: boolean) => complete && count === 0 && !active;

  return (
    <div
      id={id}
      className="animate-rise-in mt-(--sp-field) flex items-start gap-(--sp-inline) border-t border-neutral-100 pt-(--sp-field)"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onClose();
      }}
    >
      <div className="min-w-0 flex-1 space-y-(--sp-field)">
        <Axis label="Status">
          {STATUSES.map((option) => (
            <FilterPill
              key={option.value}
              active={status === option.value}
              onClick={() => onChange({ ...filters, status: option.value })}
              disabled={standsDown(counts[option.count], status === option.value)}
            >
              {`${option.label} (${counts[option.count].toLocaleString()})`}
            </FilterPill>
          ))}
        </Axis>
        <Axis label="Type">
          <FilterPill
            active={helpersOnly}
            onClick={() => onChange({ ...filters, helpersOnly: !helpersOnly })}
            disabled={standsDown(counts.helpers, helpersOnly)}
          >
            {`Helper (${counts.helpers.toLocaleString()})`}
          </FilterPill>
        </Axis>
        {counts.apps.length > 0 && (
          <Axis label="App">
            {apps.map((entry) => (
              <FilterPill
                key={entry.app}
                active={app === entry.app}
                onClick={() => onChange({ ...filters, app: app === entry.app ? null : entry.app })}
              >
                {`${entry.app} (${entry.count.toLocaleString()})`}
              </FilterPill>
            ))}
            {apps.length < counts.apps.length && (
              <Button variant="ghost" size="xs" onClick={() => setAllApps(true)}>
                {`Show all ${counts.apps.length} apps`}
              </Button>
            )}
          </Axis>
        )}
      </div>
      {onClear && (
        <Button variant="ghost" size="xs" onClick={onClear}>
          Clear
        </Button>
      )}
    </div>
  );
};

export default FlowsFilterPanel;
