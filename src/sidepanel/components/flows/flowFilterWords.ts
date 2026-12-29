/**
 * @module sidepanel/components/flows/flowFilterWords
 * @description The flow filters in words, shared by the pills, the fields and the chips so that
 * each says the same thing.
 *
 * @see docs/component-primitives.md
 */
import { NO_FILTERS, type FlowFilters } from '../../flows/flowModel';
import type { FlowsCatalog } from '../../flows/flowsStore';
import { folderPathOf } from '../../flows/folderPath';

type Option<K extends keyof FlowFilters> = { value: FlowFilters[K]; label: string };

export const STATUS_OPTIONS: Option<'status'>[] = [
  { value: 'all', label: 'All' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

export const TYPE_OPTIONS: Option<'type'>[] = [
  { value: 'all', label: 'All' },
  { value: 'standard', label: 'Standard' },
  { value: 'helper', label: 'Helper' },
  { value: 'connector', label: 'Connector' },
];

/** `Slack`, `Slack or Jira`, `Slack, Jira or 2 more`. */
export function appsText(apps: readonly string[]): string {
  if (apps.length <= 2) return apps.join(' or ');
  return `${apps.slice(0, 2).join(', ')} or ${apps.length - 2} more`;
}

/** A folder's full path, or its name alone when a parent did not load. */
export function folderText(catalog: FlowsCatalog, folderId: number): string {
  const path = folderPathOf(catalog, folderId);
  return path ? path.join(' › ') : (catalog.folders.get(folderId)?.name ?? '');
}

const labelOf = <T>(options: { value: T; label: string }[], value: T) =>
  options.find((option) => option.value === value)?.label ?? '';

/** One chip for each filter in force, with the filters that are left once it goes. */
export function filterChips(
  filters: FlowFilters,
  catalog: FlowsCatalog,
): { label: string; without: FlowFilters }[] {
  const { status, type, apps, folderId } = filters;
  const chips: { label: string; without: FlowFilters }[] = [];
  const add = (label: string, axis: keyof FlowFilters) =>
    chips.push({ label, without: { ...filters, [axis]: NO_FILTERS[axis] } });
  if (folderId !== null) add(`Folder: ${folderText(catalog, folderId)}`, 'folderId');
  if (status !== 'all') add(`Status: ${labelOf(STATUS_OPTIONS, status)}`, 'status');
  if (type !== 'all') add(`Type: ${labelOf(TYPE_OPTIONS, type)}`, 'type');
  if (apps.length > 0) add(`Apps: ${appsText(apps)}`, 'apps');
  return chips;
}
