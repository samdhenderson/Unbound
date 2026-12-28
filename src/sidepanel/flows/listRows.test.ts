/** @module sidepanel/flows/listRows.test */
import { describe, expect, it } from 'vitest';
import type { FlowField, FlowFieldValue, WorkflowsFlow } from '../../shared/workflows/types';
import {
  FLOW_IDS,
  GROUP_IDS,
  LARKSPUR_CATALOG,
  LARKSPUR_CONTENTS,
  makeCatalog,
  readContents,
} from './flowFixtures';
import {
  NO_FILTERS as ANY,
  type FlowFilters,
  type FlowMatchPlace,
  type FlowSort,
} from './flowModel';
import type { FlowContentState, FlowsCatalog } from './flowsStore';
import { folderPathOf } from './folderPath';
import { flowsMentioning, splitMentions } from './groupLookup';
import { filterCounts, filterFlows, findFlows, groupByFolder } from './listRows';
import { readCoverage } from './readCoverage';

const NOTHING_READ: ReadonlyMap<number, FlowContentState> = new Map();

const flow = (id: number, over: Partial<WorkflowsFlow> = {}): WorkflowsFlow => ({
  id,
  externalId: `flowFAKE${id}`,
  name: `Flow ${id}`,
  description: null,
  on: true,
  helper: false,
  connectorType: null,
  folderId: 1,
  cards: [],
  createdAt: null,
  editedAt: null,
  ...over,
});
const folder = (id: number, name: string, parentPath: number[] = []) => ({
  id,
  externalId: `folderFAKE${id}`,
  name,
  parentPath,
  hasSubfolders: false,
  inProject: false,
});
const holding = (flowId: number, value: FlowFieldValue) => ({
  flowId,
  steps: [
    {
      key: 'a',
      name: 'Card',
      app: null,
      connectionId: null,
      returns: [],
      fields: [{ key: 'f', label: 'Value', value }],
    },
  ],
  order: null,
});

/** Where a match is and the text it marked. */
const at = ({ place, step, field, text }: FlowMatchPlace) => ({
  place,
  step,
  field,
  hit: text?.hit ?? null,
});

const search = (
  query: string,
  contents = LARKSPUR_CONTENTS,
  catalog: FlowsCatalog = LARKSPUR_CATALOG,
) =>
  findFlows(catalog, contents, query, 'name').map(({ row }) => ({
    id: row.flow.id,
    places: row.places.map(at),
  }));
const ids = (sort: FlowSort, filters: Partial<FlowFilters> = {}, catalog = LARKSPUR_CATALOG) =>
  filterFlows(findFlows(catalog, NOTHING_READ, '', sort), { ...ANY, ...filters }).map(
    (row) => row.flow.id,
  );

describe('folderPathOf', () => {
  it('names every folder, root first', () => {
    const folderId = LARKSPUR_CATALOG.flows.get(FLOW_IDS.salesStarter)?.folderId ?? 0;
    expect(folderPathOf(LARKSPUR_CATALOG, folderId)).toEqual([
      'People Ops',
      'Onboarding',
      'Sales',
      'EMEA',
    ]);
  });

  it('withholds the path when the folder or a parent did not load', () => {
    const catalog = makeCatalog([], [folder(2, 'Sales', [1])]);
    expect(folderPathOf(catalog, 2)).toBeNull();
    expect(folderPathOf(catalog, 9)).toBeNull();
  });
});

describe('findFlows search', () => {
  it.each([
    ['name', 'NIGHTLY group', [FLOW_IDS.groupTidy]],
    ['description', 'first GROUPS', [FLOW_IDS.salesStarter]],
    ['folder', 'conversions', [FLOW_IDS.conversion]],
  ])('matches a %s in any case, with no places', (_what, query, expected) => {
    expect(search(query, NOTHING_READ)).toEqual(expected.map((id) => ({ id, places: [] })));
  });

  it('names the card for a card match, before any steps are read', () => {
    expect(search('create issue', NOTHING_READ)).toEqual([
      {
        id: FLOW_IDS.conversion,
        places: [{ place: null, step: 'Create Issue', field: null, hit: null }],
      },
      {
        id: FLOW_IDS.ticket,
        places: [{ place: null, step: 'Create Issue', field: null, hit: null }],
      },
    ]);
  });

  it('numbers a card match once the steps are read, and names it once', () => {
    expect(search('create issue')).toEqual([
      {
        id: FLOW_IDS.conversion,
        places: [{ place: '5.G', step: 'Create Issue', field: null, hit: null }],
      },
      {
        id: FLOW_IDS.ticket,
        places: [{ place: '2', step: 'Create Issue', field: null, hit: null }],
      },
    ]);
  });

  it('finds typed text only in flows that were read, with its step, field and text', () => {
    expect(search('welcome ABOARD', NOTHING_READ)).toEqual([]);
    expect(search('welcome ABOARD')).toEqual([
      {
        id: FLOW_IDS.conversion,
        places: [{ place: '8', step: 'Send Email', field: 'Subject', hit: 'Welcome aboard' }],
      },
    ]);
  });

  it('finds a group id in every step that holds it', () => {
    expect(search(GROUP_IDS.fieldSales)).toEqual([
      {
        id: FLOW_IDS.groupTidy,
        places: [
          { place: '2', step: 'List Group Members', field: 'Group ID', hit: GROUP_IDS.fieldSales },
          {
            place: '4',
            step: 'Remove User from Group',
            field: 'Group ID',
            hit: GROUP_IDS.fieldSales,
          },
        ],
      },
      {
        id: FLOW_IDS.salesStarter,
        places: [
          { place: '4', step: 'Add User to Group', field: 'Group ID', hit: GROUP_IDS.fieldSales },
        ],
      },
      {
        id: FLOW_IDS.welcomeCopy,
        places: [
          { place: '2', step: 'Add User to Group', field: 'Group ID', hit: GROUP_IDS.fieldSales },
        ],
      },
    ]);
  });

  it('treats a whole Okta id as case-sensitive', () => {
    expect(search(GROUP_IDS.fieldSales.replace('field', 'Field'))).toEqual([]);
  });

  it('finds a connection by name', () => {
    expect(search('people ops slack').map((row) => row.id)).toEqual([
      FLOW_IDS.reminder,
      FLOW_IDS.conversion,
      FLOW_IDS.postWelcome,
    ]);
    const [, conversion] = findFlows(
      LARKSPUR_CATALOG,
      LARKSPUR_CONTENTS,
      'people ops slack',
      'name',
    );
    expect(conversion.row.places).toEqual([
      {
        place: '5.F',
        step: 'Send Message to Channel',
        part: 'connection',
        field: null,
        text: null,
      },
    ]);
  });

  it.each<FlowFieldValue>([
    { kind: 'mapped', fromStep: 'needle' },
    { kind: 'table' },
    { kind: 'unrecognised' },
    { kind: 'blank' },
    { kind: 'withheld' },
  ])('never matches a $kind field', (value) => {
    const catalog = makeCatalog([flow(1)]);
    const contents = readContents([holding(1, value)]);
    for (const query of ['needle', value.kind]) {
      expect(search(query, contents, catalog)).toEqual([]);
    }
  });

  it('ignores space around the query and lists everything for a blank one', () => {
    expect(search('  nightly  ')).toHaveLength(1);
    expect(search('   ')).toHaveLength(LARKSPUR_CATALOG.flows.size);
  });
});

describe('findFlows in lists and pairs', () => {
  it('finds any value in one, showing only that value', () => {
    const catalog = makeCatalog([flow(1), flow(2)]);
    const contents = readContents([
      holding(1, { kind: 'texts', texts: ['4417', 'Night shift'] }),
      holding(2, { kind: 'texts', texts: ['4418'] }),
    ]);
    const [match, ...rest] = findFlows(catalog, contents, 'night', 'name');
    expect(match.row.flow.id).toBe(1);
    expect(match.row.places.map(at)).toEqual([
      { place: null, step: 'Card', field: 'Value', hit: 'Night' },
    ]);
    expect(JSON.stringify(match.row.places)).not.toContain('4417');
    expect(rest).toEqual([]);
  });
});

describe('findFlows in rows with a typed name', () => {
  const catalog = makeCatalog([flow(1)]);
  const [step] = holding(1, { kind: 'blank' }).steps;
  const fields: FlowField[] = [
    {
      key: 'row',
      label: 'Row 1',
      rowName: GROUP_IDS.vpn,
      value: { kind: 'text', text: 'finance-tag' },
    },
    { key: 'row#2', label: 'Row 2', rowName: GROUP_IDS.payroll, value: { kind: 'blank' } },
  ];
  const contents = readContents([
    { flowId: 1, steps: [{ ...step, name: 'Lookup', layout: 'lookup', fields }], order: null },
  ]);

  const whole = (hit: string) => ({ before: '', hit, after: '' });
  const beside = (before: string) => ({ before, hit: '', after: '' });

  it.each([
    [GROUP_IDS.vpn, 'Row 1', 'name', whole(GROUP_IDS.vpn), beside('finance-tag')],
    ['finance-tag', 'Row 1', 'value', beside(GROUP_IDS.vpn), whole('finance-tag')],
    [GROUP_IDS.payroll, 'Row 2', 'name', whole(GROUP_IDS.payroll), 'Blank'],
  ])('finds %s on either side, with both sides of its row', (query, row, part, when, returns) => {
    const [match] = findFlows(catalog, contents, query, 'name');
    expect(match.row.places).toEqual([
      {
        place: null,
        step: 'Lookup',
        part,
        field: row,
        text: whole(query),
        within: { kind: 'lookup', when, returns },
      },
    ]);
  });

  it('counts the typed name as a mention of a group', () => {
    const [match] = flowsMentioning(catalog, contents, { id: GROUP_IDS.payroll, name: '' });
    expect(match.places.map(at)).toEqual([
      { place: null, step: 'Lookup', field: 'Row 2', hit: GROUP_IDS.payroll },
    ]);
  });
});

describe('findFlows in values set inside others', () => {
  const text = (value: string): FlowFieldValue => ({ kind: 'text', text: value });
  const placesFor = (value: FlowFieldValue, query: string) => {
    const found = findFlows(
      makeCatalog([flow(1)]),
      readContents([holding(1, value)]),
      query,
      'name',
    );
    return found[0]?.row.places ?? [];
  };

  it('shows both sides of a condition', () => {
    const [match] = placesFor(
      {
        kind: 'condition',
        left: { kind: 'mapped', fromStep: 'gone', name: 'Home Group ID' },
        word: 'is equal to',
        right: text(GROUP_IDS.vpn),
      },
      GROUP_IDS.vpn,
    );
    expect(match.within).toEqual({
      kind: 'condition',
      left: { kind: 'passed', place: null, name: 'Home Group ID' },
      word: 'is equal to',
      right: { before: '', hit: GROUP_IDS.vpn, after: '' },
    });
  });

  it.each<[string, FlowFieldValue]>([
    ['text with slots', { kind: 'slots', parts: [{ kind: 'item' }, text(' is in Finance')] }],
    [
      'a filter',
      {
        kind: 'filter',
        tests: [{ left: text('team'), word: 'is equal to', right: text('Finance'), join: null }],
      },
    ],
  ])('finds typed text in %s', (_what, value) => {
    expect(placesFor(value, 'finance').map(({ text: found }) => found?.hit)).toEqual(['Finance']);
  });
});

describe('findFlows uses', () => {
  it('lists each card once, A to Z, without the start card of a helper', () => {
    const found = findFlows(LARKSPUR_CATALOG, NOTHING_READ, 'add starter', 'name');
    expect(found[0].row.uses).toEqual(['Add User to Group', 'Call Flow', 'Reduce', 'Return']);
  });
});

describe('filterFlows', () => {
  it('keeps flows that pass every filter', () => {
    expect(ids('name', { status: 'off' })).toEqual([FLOW_IDS.groupTidy, FLOW_IDS.welcomeCopy]);
    expect(ids('name', { status: 'on', type: 'helper', apps: ['Jira'] })).toEqual([
      FLOW_IDS.ticket,
    ]);
  });

  it('keeps flows that use any of the chosen apps', () => {
    const either = ids('name', { apps: ['Jira', 'Gmail'] });
    expect(new Set(either)).toEqual(
      new Set([...ids('name', { apps: ['Jira'] }), ...ids('name', { apps: ['Gmail'] })]),
    );
    expect(either.length).toBeGreaterThan(ids('name', { apps: ['Jira'] }).length);
  });

  it('gives each flow one type, a connector’s helper being a helper', () => {
    const catalog = makeCatalog([
      flow(1),
      flow(2, { helper: true }),
      flow(3, { connectorType: 'Action' }),
      flow(4, { connectorType: 'Helper', helper: true }),
    ]);
    expect(ids('name', { type: 'standard' }, catalog)).toEqual([1]);
    expect(ids('name', { type: 'helper' }, catalog)).toEqual([2, 4]);
    expect(ids('name', { type: 'connector' }, catalog)).toEqual([3]);
  });

  it('keeps flows in a folder and everything under it', () => {
    const catalog = makeCatalog(
      [flow(1, { folderId: 10 }), flow(2, { folderId: 12 }), flow(3, { folderId: 11 })],
      [folder(10, 'IT'), folder(11, 'Sales'), folder(12, 'Badges', [10])],
    );
    expect(ids('name', { folderId: 10 }, catalog)).toEqual([1, 2]);
    expect(ids('name', { folderId: 12 }, catalog)).toEqual([2]);
  });
});

describe('filterCounts', () => {
  const countsFor = (filters: Partial<FlowFilters>, query = '') =>
    filterCounts(LARKSPUR_CATALOG, findFlows(LARKSPUR_CATALOG, NOTHING_READ, query, 'name'), {
      ...ANY,
      ...filters,
    });

  it('counts what each filter holds, a flow once for each app', () => {
    const { folders, ...counts } = countsFor({});
    expect(counts).toEqual({
      status: { all: 16, on: 14, off: 2 },
      type: { all: 16, standard: 7, helper: 9, connector: 0 },
      apps: [
        { app: 'Okta', count: 8 },
        { app: 'Slack', count: 3 },
        { app: 'Tables', count: 3 },
        { app: 'Gmail', count: 2 },
        { app: 'Jira', count: 2 },
      ],
    });
    const top = [...LARKSPUR_CATALOG.folders.values()].filter((f) => f.parentPath.length === 0);
    expect(top.reduce((sum, { id }) => sum + (folders.get(id) ?? 0), 0)).toBe(16);
  });

  it('answers for each choice as if it were made, the other filters kept', () => {
    const filters = { status: 'on', apps: ['Slack'] } as const;
    const counts = countsFor(filters);
    expect(counts.status.off).toBe(ids('name', { ...filters, status: 'off' }).length);
    expect(counts.status.all).toBe(ids('name', { ...filters, status: 'all' }).length);
    expect(counts.type.helper).toBe(ids('name', { ...filters, type: 'helper' }).length);
    expect(counts.apps.find(({ app }) => app === 'Okta')?.count).toBe(
      ids('name', { ...filters, apps: ['Okta'] }).length,
    );
  });

  it('follows the search, and still lists an app it leaves at zero', () => {
    const counts = countsFor({}, 'nightly');
    expect(counts.status.all).toBe(1);
    expect(counts.apps).toContainEqual({ app: 'Gmail', count: 0 });
  });
});

describe('findFlows sort', () => {
  const catalog = makeCatalog(
    [
      flow(1, { name: 'b', folderId: 11, editedAt: '2026-01-01T00:00:00Z' }),
      flow(2, { name: 'a', folderId: 99, editedAt: null }),
      flow(3, { name: 'C', folderId: 12, editedAt: '2026-03-01T00:00:00Z' }),
      flow(4, { name: 'A', folderId: 12, editedAt: 'not a date' }),
      flow(5, { name: 'z', folderId: 10, editedAt: '2026-02-01T00:00:00Z' }),
    ],
    [folder(10, 'IT'), folder(11, 'Sales'), folder(12, 'Badges', [10])],
  );

  it('groups by folder, a parent before its subfolder, unknown folders last', () => {
    const rows = findFlows(catalog, NOTHING_READ, '', 'name').map(({ row }) => row);
    const groups = groupByFolder(catalog, rows);
    expect(groups.map((group) => group.rows.map((row) => row.flow.id))).toEqual([
      [5],
      [4, 3],
      [1],
      [2],
    ]);
    expect(groups.map(({ path }) => path)).toEqual([['IT'], ['IT', 'Badges'], ['Sales'], null]);
  });

  it('groups connector projects after every folder', () => {
    const mixed = makeCatalog(
      [flow(1, { folderId: 20 }), flow(2, { folderId: 21 })],
      [{ ...folder(20, 'Badge system'), inProject: true }, folder(21, 'Zebra')],
    );
    const rows = findFlows(mixed, NOTHING_READ, '', 'name').map(({ row }) => row);
    expect(groupByFolder(mixed, rows).map(({ folderId }) => folderId)).toEqual([21, 20]);
  });

  it('sorts by name whatever the folder', () => {
    expect(ids('name', {}, catalog)).toEqual([2, 4, 1, 3, 5]);
  });

  it('sorts by edited, newest first, unknown last', () => {
    expect(ids('edited', {}, catalog)).toEqual([3, 5, 1, 2, 4]);
  });
});

describe('readCoverage', () => {
  it('keeps failed and off flows apart from unread and ignores a flow no folder listed', () => {
    const contents = new Map<number, FlowContentState>([
      ...readContents([holding(1, { kind: 'blank' }), holding(77, { kind: 'blank' })]),
      [2, { status: 'failed', failure: { code: 'transport' } }],
    ]);
    const flows = [flow(1), flow(2), flow(3), flow(4, { on: false })];
    expect(readCoverage(makeCatalog(flows), contents)).toEqual({
      total: 3,
      read: 1,
      failed: 1,
      unread: [3],
      offUnread: [4],
    });
  });
});

describe('flowsMentioning', () => {
  /** A group whose name nothing can hold, so only its id counts. */
  const byId = (id: string) => ({ id, name: '' });

  it('finds a name: any case as the whole value, exact case as a word in longer text', () => {
    const catalog = makeCatalog([1, 2, 3, 4, 5].map((id) => flow(id)));
    const contents = readContents([
      holding(1, { kind: 'text', text: 'it' }),
      holding(2, { kind: 'text', text: 'Add to IT, then stop' }),
      holding(3, { kind: 'text', text: 'Do it now' }),
      holding(4, { kind: 'text', text: 'ITSM' }),
      holding(5, { kind: 'texts', texts: ['4417', 'IT'] }),
    ]);
    const found = flowsMentioning(catalog, contents, { id: GROUP_IDS.vpn, name: 'IT' });
    expect(found.map((row) => row.flow.id)).toEqual([1, 2, 5]);
  });

  it('puts a flow that holds the id and the name under the id only', () => {
    const catalog = makeCatalog([flow(1), flow(2), flow(3)]);
    const [step] = holding(1, { kind: 'text', text: 'Finance' }).steps;
    const both = [step, { ...step, key: 'b', name: 'Other' }];
    both[1].fields = [{ key: 'f', label: 'Value', value: { kind: 'text', text: GROUP_IDS.vpn } }];
    const contents = readContents([
      { flowId: 1, steps: both, order: null },
      holding(2, { kind: 'text', text: 'finance' }),
      holding(3, { kind: 'text', text: GROUP_IDS.vpn }),
    ]);
    const rows = flowsMentioning(catalog, contents, { id: GROUP_IDS.vpn, name: 'Finance' });
    const { byId: holdId, byName } = splitMentions(rows);
    expect(holdId.map((row) => row.flow.id)).toEqual([1, 3]);
    expect(byName.map((row) => row.flow.id)).toEqual([2]);
    expect(holdId[0].places.map(({ step: name, by }) => [name, by])).toEqual([
      ['Card', 'name'],
      ['Other', 'id'],
    ]);
  });

  it('finds an id inside a branch', () => {
    const rows = flowsMentioning(LARKSPUR_CATALOG, LARKSPUR_CONTENTS, byId(GROUP_IDS.emeaStaff));
    expect(rows.map((row) => [row.flow.id, row.places.map(at)])).toEqual([
      [
        FLOW_IDS.conversion,
        [{ place: '5.B', step: 'Add User to Group', field: 'Group ID', hit: GROUP_IDS.emeaStaff }],
      ],
    ]);
  });

  it('finds an id among others, never as part of a longer one', () => {
    const catalog = makeCatalog([flow(1), flow(2), flow(3)]);
    const contents = readContents([
      holding(1, { kind: 'text', text: `["${GROUP_IDS.vpn}","${GROUP_IDS.payroll}"]` }),
      holding(2, { kind: 'text', text: `${GROUP_IDS.payroll}9` }),
      holding(3, { kind: 'text', text: `${GROUP_IDS.payroll}9 ${GROUP_IDS.payroll}` }),
    ]);
    const found = flowsMentioning(catalog, contents, byId(GROUP_IDS.payroll));
    expect(found.map((row) => row.flow.id)).toEqual([1, 3]);
  });

  it('finds nothing for an id no flow holds, or an empty one', () => {
    expect(flowsMentioning(LARKSPUR_CATALOG, LARKSPUR_CONTENTS, byId(GROUP_IDS.payroll))).toEqual(
      [],
    );
    expect(flowsMentioning(LARKSPUR_CATALOG, LARKSPUR_CONTENTS, byId(''))).toEqual([]);
  });
});
