/**
 * @module sidepanel/components/flows/FlowsFilterControls
 * @description The flows list's search row and filter card, for the strip, with the two pickers
 * the card opens.
 *
 * @remarks
 * - The pickers sit outside the card, so Escape in one closes it and leaves the card open.
 *
 * @see docs/component-primitives.md
 */
import React, { useCallback, useId, useState } from 'react';
import { FilterToggle, Input } from '../shared';
import Icon from '../shared/Icon';
import type { FlowsCatalog } from '../../flows/flowsStore';
import FlowAppsPicker from './FlowAppsPicker';
import FlowFolderPicker from './FlowFolderPicker';
import FlowsFilterPanel from './FlowsFilterPanel';
import { folderText } from './flowFilterWords';
import type { FlowsListView } from './useFlowsListState';

/** Props for {@link FlowsFilterControls}. */
export interface FlowsFilterControlsProps {
  catalog: FlowsCatalog;
  view: FlowsListView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The toggle and the field take focus when a chip or an empty state's button goes. */
  toggleRef: React.RefObject<React.ComponentRef<'button'> | null>;
  searchRef: React.RefObject<HTMLInputElement | null>;
  /** A search is still finding flows, so no count is stated. */
  counting: boolean;
  /** Whether a zero is a fact, with every flow listed and searched. */
  settled: boolean;
}

/** Search, filter toggle and filter card. */
const FlowsFilterControls: React.FC<FlowsFilterControlsProps> = ({
  catalog,
  view,
  open,
  onOpenChange,
  toggleRef,
  searchRef,
  counting,
  settled,
}) => {
  const { filters, setFilters, activeFilters, countWithApps } = view;
  const [picker, setPicker] = useState<'apps' | 'folder' | null>(null);
  const cardId = useId();
  const close = useCallback(() => {
    onOpenChange(false);
    toggleRef.current?.focus();
  }, [onOpenChange, toggleRef]);
  const closePicker = useCallback(() => setPicker(null), []);
  const counts = counting ? null : view.counts;

  return (
    <>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <Input
            type="search"
            inputRef={searchRef}
            value={view.query}
            onChange={view.setQuery}
            placeholder="Search flows"
            size="lg"
            icon={<Icon type="search" size="md" />}
          />
        </div>
        <FilterToggle
          open={open}
          activeCount={activeFilters}
          onToggle={() => onOpenChange(!open)}
          size="lg"
          controls={cardId}
          buttonRef={toggleRef}
        />
      </div>
      {open && (
        <FlowsFilterPanel
          id={cardId}
          filters={filters}
          onChange={setFilters}
          counts={counts}
          settled={settled}
          note={
            catalog.complete || counting
              ? undefined
              : `Counts cover the ${catalog.flows.size.toLocaleString()} flows that loaded.`
          }
          folder={filters.folderId === null ? undefined : folderText(catalog, filters.folderId)}
          onPickApps={() => setPicker('apps')}
          onPickFolder={() => setPicker('folder')}
          onClear={activeFilters > 0 ? view.clearFilters : undefined}
          onClose={close}
        />
      )}
      <FlowAppsPicker
        isOpen={picker === 'apps'}
        onClose={closePicker}
        chosen={filters.apps}
        apps={view.counts?.apps ?? []}
        countWith={(apps) => (counting ? null : countWithApps(apps))}
        onApply={(apps) => setFilters({ ...filters, apps })}
      />
      <FlowFolderPicker
        isOpen={picker === 'folder'}
        onClose={closePicker}
        catalog={catalog}
        chosen={filters.folderId}
        counts={counts?.folders ?? null}
        onChoose={view.chooseFolder}
      />
    </>
  );
};

export default FlowsFilterControls;
