/**
 * @module sidepanel/components/flows/FlowAppsPicker
 * @description Picks the apps to filter flows by. Ticks are held here until the footer button
 * applies them.
 *
 * @see docs/component-primitives.md
 */
import React, { useRef, useState } from 'react';
import { Button, Checkbox, Input, Modal } from '../shared';
import Icon from '../shared/Icon';
import type { FlowFilterCounts } from '../../flows/listRows';

/** Props for {@link FlowAppsPicker}. */
export interface FlowAppsPickerProps {
  isOpen: boolean;
  onClose: () => void;
  /** The apps the list is filtered by now. */
  chosen: readonly string[];
  /** Every app a listed flow uses, in order. */
  apps: FlowFilterCounts['apps'];
  /** How many flows these apps would leave; `null` while a search is still finding them. */
  countWith: (apps: readonly string[]) => number | null;
  onApply: (apps: readonly string[]) => void;
}

/** The app picker. */
const FlowAppsPicker: React.FC<FlowAppsPickerProps> = ({
  isOpen,
  onClose,
  chosen,
  apps,
  countWith,
  onApply,
}) => {
  const [ticked, setTicked] = useState(chosen);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setTicked(chosen);
      setQuery('');
    }
  }

  const wanted = query.trim().toLowerCase();
  const shown = apps.filter(({ app }) => app.toLowerCase().includes(wanted));
  // By what was chosen on open, so a row never moves under the pointer that ticks it.
  const ordered = [
    ...shown.filter(({ app }) => chosen.includes(app)),
    ...shown.filter(({ app }) => !chosen.includes(app)),
  ];
  const left = countWith(ticked);
  const settled = left !== null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Apps"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="sm"
            disabled={ticked.length === 0}
            onClick={() => {
              // Clear stands down once pressed, and focus must stay in the dialog.
              setTicked([]);
              searchRef.current?.focus();
            }}
          >
            Clear
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              onApply(ticked);
              onClose();
            }}
          >
            {settled
              ? `Show ${left.toLocaleString()} ${left === 1 ? 'flow' : 'flows'}`
              : 'Show flows'}
          </Button>
        </div>
      }
    >
      <Input
        type="search"
        inputRef={searchRef}
        value={query}
        onChange={setQuery}
        placeholder="Search apps"
        icon={<Icon type="search" size="sm" />}
      />
      <p className="mt-2 text-xs text-neutral-600">Shows flows that use any app you tick.</p>
      {ordered.length === 0 && (
        <p className="mt-3 text-sm text-neutral-600">No app matches this search.</p>
      )}
      <ul className="mt-2">
        {ordered.map(({ app, count }) => (
          <li key={app} className="flex min-h-10 items-center justify-between gap-3">
            <Checkbox
              className="min-w-0 flex-1 self-stretch"
              checked={ticked.includes(app)}
              onChange={(on) =>
                setTicked(on ? [...ticked, app] : ticked.filter((other) => other !== app))
              }
              label={app}
            />
            {settled && (
              <span className="shrink-0 text-xs tabular-nums text-neutral-600">
                {count.toLocaleString()}
              </span>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
};

export default FlowAppsPicker;
