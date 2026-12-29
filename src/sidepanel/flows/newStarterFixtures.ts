/**
 * @module sidepanel/flows/newStarterFixtures
 * @description Two made-up flows that hold every kind of card and value: "New starter access" and
 * the helper it runs, "Assign one app". Every id is a placeholder.
 */
import {
  ERROR_OUTPUT,
  type FlowContent,
  type FlowField,
  type FlowFieldValue,
  type FlowReturn,
  type FlowStep,
  type FlowStepNode,
} from '../../shared/workflows/types';

export const NEW_STARTER_ID = 21;
export const ASSIGN_APP_ID = 22;

export const NEW_STARTER_GROUPS = {
  finance: '00gFAKE1aaaaaaaaaaaa',
  /** Not in the org index. */
  unknown: '00gFAKE2aaaaaaaaaaaa',
  agency: '00gFAKE3aaaaaaaaaaaa',
  lisbon: '00gFAKE4aaaaaaaaaaaa',
  porto: '00gFAKE5aaaaaaaaaaaa',
  dayOne: '00gFAKE6aaaaaaaaaaaa',
};

export const NEW_STARTER_GROUP_NAMES: ReadonlyMap<string, string> = new Map([
  [NEW_STARTER_GROUPS.finance, 'Finance Team'],
  [NEW_STARTER_GROUPS.agency, 'Agency Access'],
  [NEW_STARTER_GROUPS.lisbon, 'Lisbon Office'],
  [NEW_STARTER_GROUPS.porto, 'Porto Office'],
  [NEW_STARTER_GROUPS.dayOne, 'Day One Access'],
]);

const text = (value: string): FlowFieldValue => ({ kind: 'text', text: value });
const from = (fromStep: string, name: string, path?: string): FlowFieldValue => ({
  kind: 'mapped',
  fromStep,
  output: name,
  name,
  ...(path && { path }),
});
const field = (label: string, value: FlowFieldValue, key = label): FlowField => ({
  key,
  label,
  value,
});
/** A field whose name someone typed. */
const named = (rowName: string, value: FlowFieldValue, key = rowName): FlowField => ({
  key,
  label: rowName || 'Field',
  rowName,
  value,
});
const condition = (left: FlowFieldValue, right: FlowFieldValue, key = 'condition'): FlowField =>
  field('Condition', { kind: 'condition', left, word: 'is equal to', right }, key);
const returned = (used: string[], unused: string[] = []): FlowReturn[] => [
  ...used.map((name) => ({ key: name, name, used: true })),
  ...unused.map((name) => ({ key: name, name, used: false })),
];
const card = (
  key: string,
  name: string,
  rest: Partial<Pick<FlowStep, 'app' | 'fields' | 'returns' | 'layout'>> = {},
): FlowStep => ({ key, name, app: null, connectionId: null, fields: [], returns: [], ...rest });
const addToGroup = (key: string, groupId: string) =>
  card(key, 'Add User to Group', {
    app: 'Okta',
    fields: [field('User', from('created', 'ID')), field('Group', text(groupId))],
  });
const leaf = (stepKey: string): FlowStepNode => ({ stepKey, branches: [] });

export const NEW_STARTER: FlowContent = {
  flowId: NEW_STARTER_ID,
  steps: [
    card('created', 'User Created', { app: 'Okta', returns: returned(['ID'], ['Login']) }),
    card('read', 'Read User', {
      app: 'Okta',
      fields: [field('User', from('created', 'ID'))],
      returns: returned(
        ['Home Group ID', 'User Type', 'Office', 'First Name'],
        ['Last Name', 'Manager', 'Mobile Phone'],
      ),
    }),
    card('lookup', 'Lookup', {
      layout: 'lookup',
      fields: [
        field('Value', from('read', 'Home Group ID'), 'key'),
        field('Otherwise', text('unknown'), 'else'),
        named(NEW_STARTER_GROUPS.finance, text('finance'), 'row'),
        named(NEW_STARTER_GROUPS.unknown, { kind: 'blank' }, 'row#2'),
        named('N/A', text('visitor'), 'row#3'),
      ],
      returns: returned(['Result']),
    }),
    card('assign', 'Assign', {
      fields: [
        named('office', text('Lisbon')),
        named('team', from('lookup', 'Result')),
        named('desk', { kind: 'blank' }),
      ],
      returns: returned([], ['office', 'team', 'desk']),
    }),
    card('type', 'If/Else', {
      fields: [condition(from('read', 'User Type'), text('contractor'))],
    }),
    addToGroup('agency', NEW_STARTER_GROUPS.agency),
    card('office', 'If/ElseIf', {
      fields: [
        condition(from('read', 'Office'), text('Lisbon')),
        condition(from('read', 'Office'), text('Porto'), 'condition#2'),
      ],
    }),
    addToGroup('lisbon', NEW_STARTER_GROUPS.lisbon),
    addToGroup('porto', NEW_STARTER_GROUPS.porto),
    addToGroup('dayOne', NEW_STARTER_GROUPS.dayOne),
    card('search', 'Search Rows', {
      app: 'Tables',
      fields: [
        field('Table', { kind: 'table' }),
        field('Where', {
          kind: 'filter',
          tests: [
            {
              left: text('team'),
              word: 'is equal to',
              right: from('lookup', 'Result'),
              join: null,
            },
            { left: text('active'), word: 'is equal to', right: text('true'), join: 'AND' },
          ],
        }),
      ],
      returns: returned(['Rows']),
    }),
    card('each', 'For Each', {
      fields: [
        field('List', from('search', 'Rows')),
        field('Runs', { kind: 'flow', flowId: ASSIGN_APP_ID }),
        field('app', { kind: 'item', path: 'app_id' }),
      ],
    }),
    card('construct', 'Object Construct', {
      layout: 'object',
      fields: [
        named('profile.team', from('lookup', 'Result')),
        named('profile.role', text('member')),
        named('profile.manager', from('read', 'User', 'manager.email')),
      ],
    }),
    card('compose', 'Compose', {
      fields: [
        field('Text', {
          kind: 'slots',
          parts: [text('Hello '), from('read', 'First Name'), text(',\nyour apps are ready.')],
        }),
      ],
    }),
    card('request', 'Custom API Action', {
      app: 'Okta',
      layout: 'request',
      fields: [
        field('Method', { kind: 'text', text: 'post', choice: 'POST' }),
        field('Body', { kind: 'withheld' }),
        field('Options', { kind: 'unrecognised' }),
        field('Notes', { kind: 'blank' }),
      ],
    }),
  ],
  order: [
    leaf('created'),
    leaf('read'),
    leaf('lookup'),
    leaf('assign'),
    {
      stepKey: 'type',
      branches: [
        { when: 'Then', steps: [leaf('agency')] },
        {
          when: 'Else',
          steps: [
            {
              stepKey: 'office',
              branches: [
                { when: 'If', test: 'condition', steps: [leaf('lisbon')] },
                { when: 'Else if', test: 'condition#2', steps: [leaf('porto')] },
                { when: 'Else', steps: [leaf('dayOne')] },
              ],
            },
          ],
        },
      ],
    },
    leaf('search'),
    leaf('each'),
    leaf('construct'),
    leaf('compose'),
    leaf('request'),
  ],
};

export const ASSIGN_APP: FlowContent = {
  flowId: ASSIGN_APP_ID,
  steps: [
    card('start', 'Helper Flow', {
      layout: 'takes',
      fields: [named('team', { kind: 'blank' }), named('app', { kind: 'blank' })],
      returns: returned(['team', 'app']),
    }),
    card('guard', 'If Error'),
    card('assign', 'Assign User to Application', {
      app: 'Okta',
      fields: [field('App', from('start', 'app'))],
      returns: returned(['Status']),
    }),
    card('problem', 'Assign', {
      fields: [
        named('problem', {
          kind: 'mapped',
          fromStep: 'guard',
          output: ERROR_OUTPUT,
          name: 'Error',
          path: 'message',
        }),
      ],
    }),
    card('continue', 'Continue If', {
      fields: [
        condition(from('assign', 'Status'), text('ACTIVE')),
        field('Else stop', text('User is not active')),
      ],
    }),
    card('return', 'Return', {
      fields: [named('status', text('ready')), named('team', from('start', 'team'))],
    }),
  ],
  order: [
    leaf('start'),
    {
      stepKey: 'guard',
      branches: [
        { when: 'Try', steps: [leaf('assign')] },
        { when: 'If error', steps: [leaf('problem')] },
      ],
    },
    leaf('continue'),
    leaf('return'),
  ],
};
