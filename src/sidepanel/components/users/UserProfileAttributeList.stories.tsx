import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import UserProfileAttributeList from './UserProfileAttributeList';
import type { ProfileRuleReads } from './profileRuleReads';
import type { AttributeDescriptor } from './profileAttributes';
import type { AttributeEditCell } from '../../hooks/useProfileEdit';
import type { OktaUser } from '../../../shared/types';
import type { OktaUserSchemaProperty } from '../../../shared/schemas/okta';
import {
  attributeEditability,
  profileMastering,
  type AttributeEditability,
  type ProfileMastering,
} from './profileEditability';
import { readModeLocks } from './profileReadLocks';

const attribute = (
  name: string,
  label: string,
  kind: AttributeDescriptor['kind'],
  value: string,
  mono = false,
): AttributeDescriptor => ({
  key: kind === 'system' ? name : `profile.${name}`,
  name,
  label,
  kind,
  value,
  raw: value,
  isEmpty: value === '',
  ...(mono ? { mono: true } : {}),
});

/** One category block's worth of attributes: system, base and custom, with an empty one. */
const attributes: AttributeDescriptor[] = [
  attribute('id', 'User ID', 'system', '00uFAKE00000000000001', true),
  attribute('login', 'Login', 'base', 'user@example.com'),
  attribute('firstName', 'First Name', 'base', 'Ada'),
  attribute('lastName', 'Last Name', 'base', 'Lovelace'),
  attribute('department', 'Department', 'base', 'Platform Engineering'),
  attribute('costCenter', 'Cost Center', 'base', ''),
  attribute('employeeType', 'Employee Type', 'custom', 'FULL_TIME'),
];

/** A street address, a long login and a long identifier — all must wrap, in every layout. */
const longValues: AttributeDescriptor[] = [
  attribute(
    'streetAddress',
    'Street Address',
    'base',
    'Flat 12, Whitfield House, 145 Great Portland Street, Fitzrovia, London, W1W 6QQ, United Kingdom',
  ),
  attribute('login', 'Login', 'base', 'ada.lovelace.platform.engineering.contractor@example.com'),
  attribute(
    'externalIdentifier',
    'External Identifier',
    'custom',
    'urn:example:hr:worker:0000000000000000000000000000000000000042',
    true,
  ),
];

/**
 * The cells `useProfileEdit` hands down in edit mode: `department` is a text field,
 * `employeeType` a schema `select`, `costCenter` carries a validation message, and `id`
 * is locked — a locked cell has no `onChange`, which is `ProfileEditCell`'s mode switch,
 * so it renders as its plain read-only value.
 */
const editCells: Readonly<Record<string, AttributeEditCell>> = {
  id: {
    name: 'id',
    editability: {
      editable: false,
      reason: 'system',
      explanation: 'This is a system field, not a profile attribute, so it cannot be edited here.',
    },
    dirty: false,
  },
  department: {
    name: 'department',
    editability: { editable: true, control: 'text', required: false },
    draft: 'Identity Platform',
    dirty: true,
    onChange: fn(),
  },
  employeeType: {
    name: 'employeeType',
    editability: {
      editable: true,
      control: 'select',
      required: false,
      options: [
        { value: 'FULL_TIME', label: 'Full time' },
        { value: 'CONTRACTOR', label: 'Contractor' },
      ],
    },
    dirty: false,
    onChange: fn(),
  },
  costCenter: {
    name: 'costCenter',
    editability: { editable: true, control: 'text', required: true },
    draft: '',
    dirty: true,
    invalid: 'Okta requires a value for this attribute.',
    onChange: fn(),
  },
};

/** Attribute name → the group rules that read it. */
const ruleReads: ProfileRuleReads = {
  department: ['Platform engineers'],
  employeeType: ['Full-time staff', 'Badge holders', 'Payroll sync'],
};

/** One category block of profile attributes, in the admin's chosen layout. */
const meta = {
  title: 'Components/App screens/Users/UserProfileAttributeList',
  component: UserProfileAttributeList,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The label/value half of `UserProfilePane`: one category block, in whichever of the three layouts the admin chose — `rows`, `compact`, or `auto-fit` `grid` cards.\n\n' +
          'Nothing here truncates: every layout wraps and the value takes whatever height it needs, because the long values are the ones an admin most often opened the profile to read. Rendered as a `<dl>`, so each label is programmatically tied to its value, and an empty attribute renders `—` with a `No value` tooltip rather than a blank line.',
      },
    },
  },
  decorators: [
    (Story: () => React.ReactElement) => (
      <div className="bg-white p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    attributes,
    layout: 'rows',
    showApiNames: false,
    showRuleChips: true,
    ruleReads,
  },
  argTypes: {
    attributes: {
      description: "One category block's attributes, already filtered and in display order.",
    },
    layout: {
      description: 'Which of the three presentations to render.',
      control: 'inline-radio',
      options: ['rows', 'compact', 'grid'],
    },
    showApiNames: {
      description: 'Show the Okta attribute name (`department`, in mono) instead of its label.',
    },
    showRuleChips: { description: 'Whether the "read by rules" chips render at all.' },
    ruleReads: {
      description:
        'Attribute name → the rules that read it; an absent name gets no chip, and an absent ' +
        'map — no rule was consulted at all — gets no chip anywhere.',
    },
    cells: {
      description: 'Attribute name → its edit cell while editing; absent is the read-only path.',
    },
    locks: {
      description:
        'Attribute name → the ownership lock named in read mode, from `readModeLocks`. A cell ' +
        'wins over it.',
    },
  },
} satisfies Meta<typeof UserProfileAttributeList>;

export default meta;
type Story = StoryObj<typeof meta>;

// ---------------------------------------------------------------------------
// The three layouts
// ---------------------------------------------------------------------------

/** `rows` — a wide label column beside the value. The default, and the readable one. */
export const RowsLayout: Story = {
  args: { layout: 'rows' },
};

/** `compact` — the same shape with a narrower label column and a tighter gap. */
export const CompactLayout: Story = {
  args: { layout: 'compact' },
};

/** `grid` — `auto-fit` cards, label above value, two per line at the panel floor. */
export const GridLayout: Story = {
  args: { layout: 'grid' },
};

// ---------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------

/** `costCenter` has no value: an em dash with a `No value` tooltip, not a blank to interpret. */
export const EmptyValue: Story = {
  args: { attributes: [attributes[4], attributes[5]] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTitle('No value')).toBeInTheDocument();
  },
};

/** Long, unbroken values in `rows`: they wrap over as many lines as they need. */
export const LongValues: Story = {
  args: { attributes: longValues, layout: 'rows' },
};

/** The same long values in `grid`, where the card grows rather than clipping. */
export const LongValuesInGrid: Story = {
  args: { attributes: longValues, layout: 'grid' },
};

// ---------------------------------------------------------------------------
// Marks and names
// ---------------------------------------------------------------------------

/** `showApiNames` off: the human label from the org's schema. */
export const HumanLabels: Story = {
  args: { showApiNames: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Department')).toBeInTheDocument();
  },
};

/** `showApiNames` on: the Okta name, in mono — what a rule expression references. */
export const ApiNames: Story = {
  args: { showApiNames: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('department')).toBeInTheDocument();
  },
};

/** The rules chip never says "rules" for one: `department` is read by a single rule, `employeeType` by three. */
export const WithRuleChips: Story = {
  args: { showRuleChips: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('1 rule')).toBeInTheDocument();
    await expect(canvas.getByText('3 rules')).toBeInTheDocument();
  },
};

/**
 * No rule was consulted at all: `ruleReads` is absent rather than empty, and no row
 * carries a mark. Visually identical to "no rule reads any of these", and kept a
 * different value on purpose — a chip is a positive claim, so the list may only
 * draw one from an answer somebody obtained.
 */
export const RuleReadsNotLoaded: Story = {
  args: { ruleReads: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText('1 rule')).toBeNull();
    await expect(canvas.queryByText('3 rules')).toBeNull();
    // The values are all still there; only the rule claim is withheld.
    await expect(canvas.getByText('Platform Engineering')).toBeInTheDocument();
  },
};

/** The same block with the chips turned off — the admin's own display toggle. */
export const WithoutRuleChips: Story = {
  args: { showRuleChips: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText('1 rule')).toBeNull();
  },
};

/** The 360px floor in `rows`: the label column holds its width and the value wraps beside it. */
export const Compact: Story = {
  args: {
    // `login` appears in both fixtures; the long one is the interesting one here.
    attributes: [...attributes.filter((item) => item.name !== 'login'), ...longValues],
    layout: 'rows',
  },
  parameters: { viewport: { value: 'sidepanelCompact' } },
};

// ---------------------------------------------------------------------------
// Edit mode
// ---------------------------------------------------------------------------

/**
 * Edit mode: only the attributes with a cell swap their `<dd>` for a control, and a
 * locked one grows none at all.
 */
export const Editing: Story = {
  args: { cells: editCells },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // An editable attribute becomes a control named for its label.
    await expect(canvas.getByRole('textbox', { name: 'Department' })).toHaveValue(
      'Identity Platform',
    );
    await expect(canvas.getByRole('combobox', { name: 'Employee Type' })).toBeInTheDocument();

    // A drafted value that fails validation says so beside its own control.
    await expect(canvas.getByText('Okta requires a value for this attribute.')).toBeInTheDocument();

    // A locked attribute grows no control — it stays the value it already was.
    await expect(canvas.queryByRole('textbox', { name: 'User ID' })).not.toBeInTheDocument();
    await expect(canvas.getByText('00uFAKE00000000000001')).toBeInTheDocument();

    // An attribute with no cell is untouched by edit mode.
    await expect(canvas.getByText('user@example.com')).toBeInTheDocument();
  },
};

/** The same cells in `grid`, where each control fills its card. */
export const EditingInGrid: Story = {
  args: { cells: editCells, layout: 'grid' },
};

/** Edit mode at the 360px floor: the controls take the full value column. */
export const EditingNarrow: Story = {
  args: { cells: editCells },
  parameters: { viewport: { value: 'sidepanelCompact' } },
};

/**
 * Edit cells wired to real draft state, so typing into a control changes the value it
 * shows and clears the validation message the moment the required field is filled.
 */
const LiveEditingHarness = (args: React.ComponentProps<typeof UserProfileAttributeList>) => {
  const [drafts, setDrafts] = React.useState<Record<string, string>>({
    department: 'Identity Platform',
    costCenter: '',
  });

  const cell = (
    name: string,
    editability: AttributeEditCell['editability'],
    original: string,
  ): AttributeEditCell => ({
    name,
    editability,
    draft: drafts[name],
    dirty: drafts[name] !== original,
    invalid:
      name === 'costCenter' && drafts.costCenter === ''
        ? 'Okta requires a value for this attribute.'
        : undefined,
    onChange: (next: string) => setDrafts((previous) => ({ ...previous, [name]: next })),
  });

  return (
    <UserProfileAttributeList
      {...args}
      cells={{
        department: cell(
          'department',
          { editable: true, control: 'text', required: false },
          'Platform Engineering',
        ),
        costCenter: cell('costCenter', { editable: true, control: 'text', required: true }, ''),
      }}
    />
  );
};

/** Type into a required field: the value follows the keystrokes and the error clears. */
export const EditingLive: Story = {
  render: (args) => <LiveEditingHarness {...args} />,
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText('Okta requires a value for this attribute.')).toBeInTheDocument();

    const costCenter = canvas.getByRole('textbox', { name: 'Cost Center' });
    await userEvent.type(costCenter, 'CC-100');
    await expect(costCenter).toHaveValue('CC-100');
    await expect(canvas.queryByText('Okta requires a value for this attribute.')).toBeNull();
  },
};

// ---------------------------------------------------------------------------
// Locked in read mode
// ---------------------------------------------------------------------------

/** A schema property: writable and Okta-owned unless the override says otherwise. */
const schemaProperty = (over: Partial<OktaUserSchemaProperty> = {}): OktaUserSchemaProperty => ({
  type: 'string',
  mutability: 'READ_WRITE',
  ...over,
});

/** A profile attribute the org's schema describes. */
const described = (
  name: string,
  label: string,
  value: string,
  property: OktaUserSchemaProperty,
): AttributeDescriptor => ({ ...attribute(name, label, 'base', value), property });

/**
 * A block with every kind of lock in it: `department` and `title` follow the org's profile
 * source, `id` is a system field and `created` is read-only. Only an outside owner earns a chip.
 */
const lockAttributes: AttributeDescriptor[] = [
  attribute('id', 'User ID', 'system', '00uFAKE00000000000001', true),
  described('login', 'Login', 'user@example.com', schemaProperty()),
  described('department', 'Department', 'Platform Engineering', {
    ...schemaProperty(),
    master: { type: 'PROFILE_MASTER' },
  }),
  described('title', 'Title', 'Staff Engineer', {
    ...schemaProperty(),
    master: { type: 'PROFILE_MASTER' },
  }),
  described('created', 'Created', '2026-01-01', schemaProperty({ mutability: 'READ_ONLY' })),
];

const lockUser = (provider?: { type: string; name?: string }): OktaUser =>
  ({
    id: '00uFAKE00000000000001',
    status: 'ACTIVE',
    profile: { login: 'user@example.com' },
    ...(provider ? { credentials: { provider } } : {}),
  }) as OktaUser;

const OKTA_USER = lockUser({ type: 'OKTA' });

/** The read-mode chips the Users tab would hand down, through the real gate. */
const locksFor = (
  user: OktaUser,
  mastering: ProfileMastering,
  items: readonly AttributeDescriptor[] = lockAttributes,
) =>
  readModeLocks(
    new Map<string, AttributeEditability>(
      items.map((item) => [item.name, attributeEditability(item, user, mastering)]),
    ),
  );

const sourceApp = (id: string, label: string) => ({ id, label, isProfileSource: true });

/** Any lock chip at all. */
const ANY_LOCK = /^Locked · /;

/** One profile source reaches this user: each field it owns names it, and nothing else does. */
export const LockedBySource: Story = {
  args: {
    attributes: lockAttributes,
    locks: locksFor(OKTA_USER, profileMastering([sourceApp('0oaFAKE1', 'Workday')], true)),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText('Locked · Workday')).toHaveLength(2);
    // The value still renders as it does today.
    await expect(canvas.getByText('Platform Engineering')).toBeInTheDocument();
    // System and read-only locks are not about an owner, so they carry no chip.
    await expect(canvas.getAllByText(ANY_LOCK)).toHaveLength(2);
  },
};

/** Two sources: Okta's priority order between them is not exposed, so the chip names both. */
export const LockedByTwoSources: Story = {
  args: {
    attributes: lockAttributes,
    locks: locksFor(
      OKTA_USER,
      profileMastering([sourceApp('0oaFAKE1', 'Workday'), sourceApp('0oaFAKE2', 'BambooHR')], true),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText('Locked · Workday or BambooHR')).toHaveLength(2);
  },
};

/** The apps read is still in flight: nothing is claimed yet, in either direction. */
export const SourcesLoading: Story = {
  args: { attributes: lockAttributes, locks: locksFor(OKTA_USER, {}) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText(ANY_LOCK)).toBeNull();
    await expect(canvas.getByText('Platform Engineering')).toBeInTheDocument();
  },
};

/**
 * The apps read settled without a complete list: no row carries a chip, because the pane
 * states the gap once as a `Profile source` fact.
 */
export const SourcesNotLoaded: Story = {
  args: {
    attributes: lockAttributes,
    locks: locksFor(OKTA_USER, profileMastering([sourceApp('0oaFAKE1', 'Workday')], false)),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText(ANY_LOCK)).toBeNull();
  },
};

/** An Okta-owned user: no profile source and an Okta password, so no row carries a chip. */
export const OktaOwned: Story = {
  args: { attributes: lockAttributes, locks: locksFor(OKTA_USER, profileMastering([], true)) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText(ANY_LOCK)).toBeNull();
  },
};

const masterTypeOnly: AttributeDescriptor[] = [
  described('division', 'Division', 'EMEA', { ...schemaProperty(), master: { type: 'OVERRIDE' } }),
  described('region', 'Region', 'West', { ...schemaProperty(), master: { type: 'SOME_NEW_MODE' } }),
];

/** `OVERRIDE` and unknown master types name no owner, so they carry no chip in read mode. */
export const LockedByMasterTypeOnly: Story = {
  args: {
    attributes: masterTypeOnly,
    locks: locksFor(OKTA_USER, profileMastering([], true), masterTypeOnly),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText(ANY_LOCK)).toBeNull();
    await expect(canvas.getByText('EMEA')).toBeInTheDocument();
  },
};

/** A directory user: the sign-in name says it is locked to the directory the row names. */
export const DirectorySignIn: Story = {
  args: {
    attributes: lockAttributes,
    locks: locksFor(
      lockUser({ type: 'ACTIVE_DIRECTORY', name: 'corp.example.com' }),
      profileMastering([], true),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Locked · corp.example.com')).toBeInTheDocument();
    await expect(canvas.getAllByText(ANY_LOCK)).toHaveLength(1);
  },
};

/** A federated user: an identity provider, never its printed name. */
export const IdentityProviderSignIn: Story = {
  args: {
    attributes: lockAttributes,
    locks: locksFor(
      lockUser({ type: 'FEDERATION', name: 'FEDERATION' }),
      profileMastering([], true),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Locked · an identity provider')).toBeInTheDocument();
  },
};

/** An imported hash is checked by Okta, so the sign-in name carries no chip. */
export const ImportedSignIn: Story = {
  args: {
    attributes: lockAttributes,
    locks: locksFor(lockUser({ type: 'IMPORT' }), profileMastering([], true)),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText(ANY_LOCK)).toBeNull();
  },
};

/** Okta reported no password provider: the pane has no such row, so the sign-in name has no chip. */
export const NoPasswordProvider: Story = {
  args: { attributes: lockAttributes, locks: locksFor(lockUser(), profileMastering([], true)) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText(ANY_LOCK)).toBeNull();
  },
};

/** A long source name at the 360px floor wraps beneath the value instead of pushing it off. */
export const LockedNarrow: Story = {
  args: {
    attributes: lockAttributes,
    locks: locksFor(
      OKTA_USER,
      profileMastering(
        [sourceApp('0oaFAKE1', 'Workday Human Capital Management (EMEA Production)')],
        true,
      ),
    ),
  },
  parameters: { viewport: { value: 'sidepanelCompact' } },
};

/** Edit mode: a cell wins, so the read-mode chip gives way to the cell's own lock. */
export const LockedWhileEditing: Story = {
  args: {
    attributes: lockAttributes,
    locks: locksFor(OKTA_USER, profileMastering([sourceApp('0oaFAKE1', 'Workday')], true)),
    cells: {
      department: {
        name: 'department',
        editability: {
          editable: false,
          reason: 'externally-mastered',
          explanation: 'Locked · Workday',
          source: 'Workday',
          basis: 'profile-source',
        },
        dirty: false,
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // One from the edit cell's explanation, one chip on `title`, which has no cell.
    await expect(canvas.getAllByText('Locked · Workday')).toHaveLength(2);
  },
};
