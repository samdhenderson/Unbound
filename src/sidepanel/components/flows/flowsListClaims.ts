/**
 * @module sidepanel/components/flows/flowsListClaims
 * @description What the flows list may say about its own reach: how many flows there are, what
 * is missing from the list, and what an empty search result means.
 *
 * @see docs/claims.md
 */
import type { FlowMatchPlace } from '../../flows/flowModel';
import type { FlowsCatalog, FlowsListState } from '../../flows/flowsStore';
import type { FolderNode } from '../../flows/folderTree';
import { folderText } from './flowFilterWords';

/** Every flow Workflows counts, or `null` when it gave no count to check an incomplete list by. */
export function flowTotal(catalog: FlowsCatalog): number | null {
  if (catalog.unlistedFlowIds === null) return catalog.complete ? catalog.flows.size : null;
  return catalog.flows.size + catalog.unlistedFlowIds.length;
}

/** Folders named in the alert. Past this the tree marks them, and the alert only counts. */
const NAMED = 3;

/** How many folders did not load, naming them when they are few. */
export function failedFoldersText(catalog: FlowsCatalog): string {
  const failed = [...catalog.failedFolders.keys()];
  const count = `${failed.length.toLocaleString()} of ${catalog.folders.size.toLocaleString()} folders did not load`;
  if (failed.length > NAMED) return `${count}.`;
  return `${count}: ${failed.map((id) => folderText(catalog, id)).join('; ')}.`;
}

/** A folder's flow count, or what is missing: from this folder, or from one inside it. */
export function folderCountText({ total, failed, own, children }: FolderNode): string {
  if (total !== null) return total.toLocaleString();
  if (!failed) return 'Not all loaded';
  return own === 0 && children.length === 0 ? 'Did not load' : 'Partly loaded';
}

/** An added row Workflows numbers but does not name, which reads as part of where the match is. */
const ITEM = /^Item \d+$/;

/** Whether {@link placeText} already names the field. */
export const isNumberedItem = (field: string | null): boolean => field !== null && ITEM.test(field);

/** Where a match is: `Step 5.B, List Construct, item 2`. No number where none is known. */
export function placeText({ place, step, part, field }: FlowMatchPlace): string {
  return [
    place !== null && `Step ${place}`,
    step,
    part === 'connection' && 'Connection',
    field !== null && isNumberedItem(field) && field.toLowerCase(),
  ]
    .filter(Boolean)
    .join(', ');
}

/** What typed text the panel never holds, said wherever a miss is. */
export const KEPT_BACK = 'Request contents and keys are not searched.';

/** What a step names without typing it. */
export const NOT_TYPED = 'Table names and values chosen while a flow runs are not searched.';

/** Why the list is incomplete when no folder failed, or `null` when it is complete or one did. */
export function listGapText(catalog: FlowsCatalog): string | null {
  if (catalog.complete || catalog.failedFolders.size > 0) return null;
  const { unlistedFlowIds } = catalog;
  if (unlistedFlowIds === null)
    return 'Workflows did not return the count this list is checked by.';
  if (unlistedFlowIds.length === 0) {
    return 'A folder listed a flow that Workflows does not count, so this list is not settled.';
  }
  if (catalog.projectsFailed) {
    return `Integration Builder projects did not load. Workflows counts ${unlistedFlowIds.length.toLocaleString()} more ${unlistedFlowIds.length === 1 ? 'flow' : 'flows'} than this list holds.`;
  }
  return unlistedFlowIds.length === 1
    ? '1 flow is missing from this list. Workflows counts it, and no folder or project listed it.'
    : `${unlistedFlowIds.length.toLocaleString()} flows are missing from this list. Workflows counts them, and no folder or project listed them.`;
}

/** Said wherever a field that was not read keeps an answer from being whole. */
export function unreadFieldsText(flows: number): string | null {
  if (flows === 0) return null;
  return `${flows.toLocaleString()} ${flows === 1 ? 'flow holds' : 'flows hold'} a field the panel does not read.`;
}

/** What a search of the steps rests on. */
export interface SearchEvidence {
  catalog: FlowsCatalog;
  coverage: { failed: number; unread: number[]; offUnread: number[] };
  /** How many read flows hold a field that was not read. */
  unreadFields: number;
}

/** What a search leaves out, matches or none; `null` when nothing is known to be. */
export function notSearchedText({
  catalog,
  coverage,
  unreadFields,
}: SearchEvidence): string | null {
  const stepsRead = coverage.unread.length === 0 && coverage.failed === 0;
  const left = [
    stepsRead && NOT_TYPED,
    catalog.namesOnly
      ? 'Descriptions and connection names are not saved, so they are not searched.'
      : catalog.connectionsFailed && 'Connection names did not load, so they are not searched.',
    stepsRead && unreadFieldsText(unreadFields),
  ].filter(Boolean);
  return left.length > 0 ? left.join(' ') : null;
}

/** The evidence {@link noMatchText} reads. */
export interface NoMatchEvidence extends SearchEvidence {
  list: Extract<FlowsListState, { status: 'ready' }>;
  /** The search, empty when only filters are on. */
  query: string;
  /** Whether every flow's steps are being read now. */
  reading: boolean;
}

/** What an empty result means: a miss is stated only for what was searched. */
export function noMatchText({ list, query, reading, ...evidence }: NoMatchEvidence): {
  title: string;
  description?: string;
} {
  const { catalog, coverage } = evidence;
  if (list.refreshing || (reading && query !== '')) return { title: 'No match so far' };
  const whole = catalog.complete && !list.refreshFailure;
  if (query === '') {
    return { title: whole ? 'No matching flows' : 'No match in the flows that loaded' };
  }
  const title =
    !whole || (coverage.failed > 0 && coverage.unread.length === 0)
      ? 'No match in the flows that loaded'
      : coverage.unread.length > 0
        ? 'No match in the flow list'
        : coverage.offUnread.length > 0 || catalog.namesOnly
          ? 'No match in what was read'
          : 'No matching flows';
  // With steps still unread, the title already says only the list was searched.
  const limits = [coverage.unread.length === 0 && KEPT_BACK, notSearchedText(evidence)];
  return { title, description: limits.filter(Boolean).join(' ') || undefined };
}
