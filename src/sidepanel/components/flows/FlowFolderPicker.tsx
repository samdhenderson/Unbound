/**
 * @module sidepanel/components/flows/FlowFolderPicker
 * @description Picks the one folder to filter flows by, found by its name or its path. A press
 * applies it.
 *
 * @see docs/component-primitives.md
 */
import React, { useMemo, useRef, useState } from 'react';
import { Button, Input, ListRow, Modal } from '../shared';
import Icon from '../shared/Icon';
import type { FlowsCatalog } from '../../flows/flowsStore';
import { folderTreeOf, type FolderNode } from '../../flows/folderTree';
import { folderPathOf } from '../../flows/folderPath';
import { folderCountText } from './flowsListClaims';
import { useRowWindow } from './useRowWindow';

/** Props for {@link FlowFolderPicker}. */
export interface FlowFolderPickerProps {
  isOpen: boolean;
  onClose: () => void;
  catalog: FlowsCatalog;
  chosen: number | null;
  /** Flows in each folder, subfolders included; `null` while a search is still finding them. */
  counts: ReadonlyMap<number, number> | null;
  onChoose: (folderId: number | null) => void;
}

interface FolderOption {
  id: number;
  name: string;
  /** Where it is: its parents, or that it is a connector project. */
  place: string | null;
  searchText: string;
  /** What stands in for a count when some flows under it did not load. */
  missing: string | null;
}

function optionsOf(catalog: FlowsCatalog): FolderOption[] {
  const tree = folderTreeOf(catalog);
  const options: FolderOption[] = [];
  const add = (nodes: readonly FolderNode[]) => {
    for (const node of nodes) {
      const { id, name, total, children } = node;
      const path = folderPathOf(catalog, id);
      const parents = path?.slice(0, -1).join(' › ');
      const topProject = parents === '' && catalog.folders.get(id)?.inProject;
      options.push({
        id,
        name,
        place:
          path === null
            ? 'Parent folder did not load'
            : topProject
              ? 'Connector project'
              : parents || null,
        searchText: (path ?? [name]).join(' › ').toLowerCase(),
        missing: total === null ? folderCountText(node) : null,
      });
      add(children);
    }
  };
  add([...tree.folders, ...tree.projects, ...tree.unplaced]);
  return options;
}

/** The folder picker. */
const FlowFolderPicker: React.FC<FlowFolderPickerProps> = ({
  isOpen,
  onClose,
  catalog,
  chosen,
  counts,
  onChoose,
}) => {
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setQuery('');
  }
  const options = useMemo(() => optionsOf(catalog), [catalog]);
  const wanted = query.trim().toLowerCase();
  const shown = options.filter(({ searchText }) => searchText.includes(wanted));
  const { visible, next, loadMore, sentinelRef } = useRowWindow(shown.length, wanted);
  const choose = (folderId: number | null) => {
    onChoose(folderId);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Folder">
      <Input
        type="search"
        inputRef={searchRef}
        value={query}
        onChange={setQuery}
        placeholder="Search folders"
        icon={<Icon type="search" size="sm" />}
      />
      <div className="mt-2 flex min-h-6 items-center justify-between gap-3">
        <p className="text-xs text-neutral-600">Includes every folder inside the one you choose.</p>
        {chosen !== null && (
          <Button variant="ghost" size="xs" onClick={() => choose(null)}>
            Any folder
          </Button>
        )}
      </div>
      {shown.length === 0 && (
        <p className="mt-3 text-sm text-neutral-600">No folder matches this search.</p>
      )}
      <div className="mt-2">
        {shown.slice(0, visible).map(({ id, name, place, missing }) => (
          <ListRow
            key={id}
            as="button"
            frame="flush"
            density="row"
            state={id === chosen ? 'selected' : 'default'}
            ariaCurrent={id === chosen}
            onClick={() => choose(id)}
          >
            <span className="flex items-center gap-3">
              <span className="min-w-0 flex-1 break-words">
                <span className="block text-sm text-neutral-900">{name}</span>
                {place && <span className="block text-xs text-neutral-600">{place}</span>}
              </span>
              {counts && (
                <span className="shrink-0 text-xs tabular-nums text-neutral-600">
                  {missing ?? (counts.get(id) ?? 0).toLocaleString()}
                </span>
              )}
            </span>
          </ListRow>
        ))}
        {next > 0 && (
          <>
            <div ref={sentinelRef} aria-hidden="true" className="h-px" />
            <div className="flex justify-end pt-(--sp-rung)">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  // The last page takes this button with it, and focus must stay in the dialog.
                  if (visible + next >= shown.length) searchRef.current?.focus();
                  loadMore();
                }}
              >
                {`Load more (+${next})`}
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};

export default FlowFolderPicker;
