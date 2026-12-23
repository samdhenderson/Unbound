/**
 * @module sidepanel/components/flows/FolderPath
 * @description Where a flow lives: its folder names root first, or a stated gap when a parent
 * folder did not load.
 *
 * @see docs/claims.md
 */
import React from 'react';

/** Props for {@link FolderPath}. */
export interface FolderPathProps {
  /** Folder names, root first; `null` when one of them did not load. */
  path: string[] | null;
}

/** Folder names joined the way the path field joins them. */
const FolderPath: React.FC<FolderPathProps> = ({ path }) =>
  path === null ? (
    <span className="italic">Parent folder did not load</span>
  ) : (
    <>{path.join(' › ')}</>
  );

export default FolderPath;
