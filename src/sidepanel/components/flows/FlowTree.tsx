/**
 * @module sidepanel/components/flows/FlowTree
 * @description The folders as Workflows nests them. A folder opens in place onto its subfolders,
 * then its flows.
 *
 * @remarks
 * - Nested lists with disclosure buttons, not `role="tree"`, which would promise arrow keys.
 * - A folder's count is withheld when anything inside it did not load.
 *
 * @see docs/component-primitives.md
 */
import React, { useEffect, useId, useRef } from 'react';
import { Button, DisclosureRow } from '../shared';
import Icon from '../shared/Icon';
import type { FlowListRow } from '../../flows/flowModel';
import { opens, type TreeFolder } from '../../flows/folderTree';
import FlowLine from './FlowLine';
import { folderCountText } from './flowsListClaims';

/** Levels that step in. Past this the names line up, so a deep folder keeps room for its text. */
const INDENTED = 4;

interface TreeActions {
  /** The folder the tree starts at, which needs no way to start there. */
  startsAt: number | null;
  onToggle: (folderId: number) => void;
  /** Show only this folder and what is inside it. */
  onOnly: (folderId: number) => void;
  onOpenFlow: (row: FlowListRow) => void;
}

const Folder: React.FC<TreeActions & { folder: TreeFolder; depth: number }> = ({
  folder: { node, open, folders, flows },
  depth,
  ...actions
}) => {
  const regionId = useId();
  const { id, name } = node;
  const label = <span className="min-w-0 break-words font-semibold text-neutral-900">{name}</span>;
  return (
    <li>
      <div className="relative flex min-h-10 items-center gap-2 px-(--sp-row-x) focus-within:z-10">
        {opens(node) ? (
          <DisclosureRow
            open={open}
            onToggle={() => actions.onToggle(id)}
            controls={open ? regionId : undefined}
            align="center"
            className="min-w-0 flex-1 self-stretch"
          >
            {label}
          </DisclosureRow>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-1 text-sm">
            <span className="w-4 shrink-0" />
            {label}
          </div>
        )}
        {open && id !== actions.startsAt && (
          <Button variant="ghost" size="xs" onClick={() => actions.onOnly(id)}>
            Only this folder<span className="sr-only">, {name}</span>
          </Button>
        )}
        <span
          className={`flex shrink-0 items-center gap-1 text-xs tabular-nums ${node.failed ? 'text-warning-text' : 'text-neutral-600'}`}
        >
          {node.failed && <Icon type="alert" size="sm" />}
          {folderCountText(node)}
        </span>
      </div>
      {open && (
        <ul
          id={regionId}
          className={depth < INDENTED ? 'ml-4 border-l border-neutral-200 pl-1' : undefined}
        >
          {folders.map((child) => (
            <Folder key={child.node.id} folder={child} depth={depth + 1} {...actions} />
          ))}
          {flows.map((row) => (
            <FlowLine key={row.flow.id} row={row} onOpen={() => actions.onOpenFlow(row)} />
          ))}
        </ul>
      )}
    </li>
  );
};

/** Props for {@link FlowTree}. */
export interface FlowTreeProps extends TreeActions {
  /** Folders under one heading each. A section with none is left out. */
  sections: readonly { title: string | null; folders: readonly TreeFolder[] }[];
}

/** The folder tree. */
const FlowTree: React.FC<FlowTreeProps> = ({ sections, onOnly, ...actions }) => {
  const treeRef = useRef<HTMLDivElement>(null);
  const narrowing = useRef(false);
  // "Only this folder" goes once pressed. Focus moves to the folder, now the first row.
  useEffect(() => {
    if (!narrowing.current) return;
    narrowing.current = false;
    treeRef.current?.querySelector('button')?.focus();
  }, [actions.startsAt]);
  const only = (folderId: number) => {
    narrowing.current = true;
    onOnly(folderId);
  };
  return (
    <div ref={treeRef} className="space-y-(--sp-rung)">
      {sections.map(
        ({ title, folders }) =>
          folders.length > 0 && (
            <section key={title ?? ''}>
              {title && <h3 className="mb-2 text-xs font-medium text-neutral-600">{title}</h3>}
              <ul className="rounded-md border border-neutral-200 bg-white p-1.5">
                {folders.map((folder) => (
                  <Folder
                    key={folder.node.id}
                    folder={folder}
                    depth={0}
                    onOnly={only}
                    {...actions}
                  />
                ))}
              </ul>
            </section>
          ),
      )}
    </div>
  );
};

export default FlowTree;
