/**
 * @module guide/chapters/flows/fixtures
 * @description The Flows chapter's fixtures: four flows in their folders, and the two that hold one group's id.
 * @see docs/guide.md
 */
import type { FlowListRow, FlowMatchPlace } from '../../../sidepanel/flows/flowModel';

const row = (
  id: number,
  name: string,
  folderPath: string[],
  uses: string[],
  over: { on?: boolean; helper?: boolean } = {},
): FlowListRow => ({
  flow: {
    id,
    externalId: `flowFAKE${id}`,
    name,
    description: null,
    on: over.on ?? true,
    helper: over.helper ?? false,
    connectorType: null,
    folderId: id,
    cards: [],
    createdAt: null,
    editedAt: null,
  },
  folderPath,
  uses,
  places: [],
});

/** The four flows, sorted by folder. */
export const flows: FlowListRow[] = [
  row(
    1,
    'Nightly group tidy',
    ['IT', 'Schedules', 'Groups'],
    ['For Each', 'List Group Members', 'Remove User from Group'],
    { on: false },
  ),
  row(
    2,
    'Contractor welcome',
    ['People Ops', 'Onboarding', 'Contractors'],
    ['Add User to Group', 'Call Flow', 'User Created'],
  ),
  row(
    3,
    'Sales starter access',
    ['People Ops', 'Onboarding', 'Sales'],
    ['Add User to Group', 'Call Flow', 'Continue If', 'User Created'],
  ),
  row(
    4,
    'Post welcome message',
    ['Shared', 'Helpers', 'Slack'],
    ['Compose', 'Send Message to Channel'],
    { helper: true },
  ),
];

/** The group id searched for in the second scene. */
export const GROUP_ID = '00gFAKE7sales';

const held = (place: string, step: string): FlowMatchPlace => ({
  place,
  step,
  part: 'value',
  field: 'Group ID',
  text: { before: '', hit: GROUP_ID, after: '' },
});

/** The flows whose steps hold {@link GROUP_ID}, each saying where. */
export const holdsGroup: FlowListRow[] = [
  { ...flows[0], places: [held('2', 'List Group Members'), held('3.A', 'Remove User from Group')] },
  { ...flows[2], places: [held('4', 'Add User to Group')] },
];

/** The flows whose name, folder or cards hold the text. */
export const flowsMatching = (query: string): FlowListRow[] => {
  const text = query.trim().toLowerCase();
  return flows.filter(({ flow, folderPath, uses }) =>
    [flow.name, ...(folderPath ?? []), ...uses].some((part) => part.toLowerCase().includes(text)),
  );
};
