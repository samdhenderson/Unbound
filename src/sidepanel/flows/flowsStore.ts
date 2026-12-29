/**
 * @module sidepanel/flows/flowsStore
 * @description What the Flows screens read and may ask for. One provider owns it, because the
 * Flows section and a group's page share the same reads.
 *
 * @see docs/state-management.md
 */
import { createContext, useContext } from 'react';
import type { ReadFailure } from '../../shared/readFailure';
import type { SavedMentions } from './savedFlowsSchema';
import type {
  FlowContent,
  WorkflowsConnection,
  WorkflowsFlow,
  WorkflowsFolder,
  WorkflowsRead,
  WorkflowsReadKind,
  WorkflowsReadResult,
} from '../../shared/workflows/types';

/** Sends reads to the Workflows tab through the scheduler. */
export interface WorkflowsReader {
  /** One read. Throws the typed errors `readFailureOf` understands. */
  read: <R extends WorkflowsRead>(
    read: R,
    options: { reason: string; planId?: string },
  ) => Promise<WorkflowsReadResult<R['kind']>>;
  /**
   * Many reads as one named, paced, cancellable operation. Results arrive as they land.
   * Aborting `signal` ends the run: what is not yet sent never is.
   */
  readMany: <K extends WorkflowsReadKind>(
    name: string,
    reads: Extract<WorkflowsRead, { kind: K }>[],
    onSettled: (
      read: Extract<WorkflowsRead, { kind: K }>,
      result: { ok: true; data: WorkflowsReadResult<K> } | { ok: false; failure: ReadFailure },
    ) => void,
    signal?: AbortController['signal'],
  ) => Promise<{ cancelled: boolean }>;
}

/** The tab the reads go through. `unsupported` is an org whose Workflows address is untested. */
export type WorkflowsTabState =
  | { status: 'unsupported' }
  | { status: 'none' }
  | { status: 'signed-out'; tabId: number }
  | { status: 'ready'; tabId: number; origin: string };

/** Every folder and flow Workflows listed, without steps. */
export interface FlowsCatalog {
  folders: ReadonlyMap<number, WorkflowsFolder>;
  flows: ReadonlyMap<number, WorkflowsFlow>;
  connections: ReadonlyMap<number, WorkflowsConnection>;
  /** Folders whose flows or subfolders did not load. */
  failedFolders: ReadonlyMap<number, ReadFailure>;
  /** Flow ids Workflows counts for the org that no folder or project listed. `null` when it did not answer. */
  unlistedFlowIds: readonly number[] | null;
  connectionsFailed: boolean;
  /** The Integration Builder projects did not load, so no connector flow is listed. */
  projectsFailed: boolean;
  /** No folder failed and the org-wide ids match. Only then may a miss be stated. */
  complete: boolean;
  readAt: number;
  /** Came back from disk, which holds no descriptions and no connection names. */
  namesOnly?: true;
}

export type FlowsListState =
  /** `restoring` while what was kept from last time is looked up. */
  | { status: 'idle'; restoring?: true }
  | { status: 'loading'; foldersRead: number; foldersKnown: number }
  | {
      status: 'ready';
      catalog: FlowsCatalog;
      refreshing: boolean;
      /** Why the last reload did not replace this list. Absent when it did. */
      refreshFailure?: ReadFailure;
    }
  | { status: 'failed'; failure: ReadFailure };

/** One flow's steps, or why they are missing. Absent from the map means not read. */
export type FlowContentState =
  { status: 'read'; content: FlowContent } | { status: 'failed'; failure: ReadFailure };

export interface FlowsStore {
  tab: WorkflowsTabState;
  list: FlowsListState;
  contents: ReadonlyMap<number, FlowContentState>;
  /**
   * The groups a flow mentioned when it was last read, for flows whose steps are not in hand.
   * They support "mentioned then", never "not mentioned".
   */
  savedMentions: ReadonlyMap<number, SavedMentions>;
  /** Forget this org's flows, in the panel and in Chrome. Resolves `false` when some could not go. */
  clearSaved: () => Promise<boolean>;
  /** The run reading every flow's steps, while one is going. */
  readingAll: { done: number; total: number } | null;
  /** True once the admin arrived from Home to look for a group's flows, with or without a tab. */
  groupLookup: boolean;
  /** Set `groupLookup`. It stays set until the org changes. */
  startGroupLookup: () => void;
  /** Bring the Workflows tab forward, or open one. Only ever from a press. */
  openWorkflows: () => void;
  /** List every folder and flow; again, it rereads and drops steps whose `editedAt` moved. */
  loadList: () => Promise<void>;
  /** Read these flows' steps, skipping any already read. */
  readFlows: (flowIds: readonly number[]) => Promise<void>;
  /**
   * List if needed, then read every flow that is on and not yet read. Failed ones are tried
   * again. `includeOff` reads the flows that are off too.
   */
  readAll: (options?: { includeOff: boolean }) => Promise<void>;
  requestedFlowId: number | null;
  /** Show the Flows section on this flow's page. */
  openFlow: (flowId: number) => void;
  clearRequestedFlow: () => void;
}

/** `undefined` means no provider: the surface shows nothing about flows. */
export const FlowsStoreContext = createContext<FlowsStore | undefined>(undefined);

export const useFlowsStoreIfMounted = (): FlowsStore | undefined => useContext(FlowsStoreContext);

/** @throws If called outside the provider. */
export const useFlowsStore = (): FlowsStore => {
  const store = useContext(FlowsStoreContext);
  if (!store) throw new Error('useFlowsStore must be used within a FlowsProvider');
  return store;
};
