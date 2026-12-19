import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import RuleLintList from './RuleLintList';
import { NavigationProvider } from '../../../contexts/NavigationContext';
import type { Finding } from '../../../../shared/rules/builder/lint';

const GROUP_A = '00gFAKE0000000000001';
const GROUP_B = '00gFAKE0000000000002';
const GROUP_C = '00gFAKE0000000000003';
const RULE_UP = '00rFAKE0000000000011';
const RULE_DOWN = '00rFAKE0000000000012';

const SOURCE =
  'user.departmnt == "Engineering"\n  AND isMemberOfGroupNameStartsWith("Eng")\n  AND Time.now() == "x"';

const groupNames: Record<string, string> = {
  [GROUP_A]: 'Engineering – All',
  [GROUP_B]: 'Engineering – Contractors',
  [GROUP_C]: 'Engineering – Leads',
};
const ruleNames: Record<string, string> = {
  [RULE_UP]: 'Leads from title',
  [RULE_DOWN]: 'Engineering laptops',
};

const unknownAttribute: Finding = {
  code: 'unknown-attribute',
  severity: 'warning',
  span: [0, 14],
  data: { attribute: 'departmnt', suggestion: 'department' },
  fix: { code: 'replace-attribute', patches: [{ start: 5, end: 14, text: 'department' }] },
};

const countedReference: Finding = {
  code: 'name-based-group-reference',
  severity: 'warning',
  span: [38, 74],
  data: {
    function: 'isMemberOfGroupNameStartsWith',
    match: { counted: true, groupIds: [GROUP_A, GROUP_B, GROUP_C] },
  },
  fix: {
    code: 'pin-to-group-ids',
    patches: [
      {
        start: 38,
        end: 74,
        text: `isMemberOfAnyGroup("${GROUP_A}", "${GROUP_B}", "${GROUP_C}")`,
      },
    ],
  },
};

const uncountedReference: Finding = {
  code: 'name-based-group-reference',
  severity: 'warning',
  span: [38, 74],
  data: {
    function: 'isMemberOfGroupNameStartsWith',
    match: { counted: false, reason: 'no-group-list' },
  },
};

const refused: Finding = {
  code: 'refused-function',
  severity: 'danger',
  span: [81, 91],
  data: { function: 'Time.now', reason: 'okta-rejects-in-group-rule' },
  fix: { code: 'remove-clause', patches: [{ start: 74, end: 98, text: '' }] },
};

const unevaluable: Finding = {
  code: 'unevaluable-here',
  severity: 'info',
  span: [0, 31],
  data: { reasonCode: 'unknown-fn' },
};

const cascadeUpstream: Finding = {
  code: 'cascade-upstream',
  severity: 'info',
  span: [0, 31],
  data: { groupId: GROUP_C, ruleIds: [RULE_UP] },
};

const cascadeDownstream: Finding = {
  code: 'cascade-downstream',
  severity: 'info',
  span: null,
  data: { groupId: GROUP_A, ruleIds: [RULE_DOWN] },
};

const tooLong: Finding = {
  code: 'too-long',
  severity: 'danger',
  span: null,
  data: { length: 5210, parseCap: 4096 },
};

const CASE_SOURCE = 'user.department == "Engineering" or user.title == "Directr"';

const caseVariants: Finding = {
  code: 'case-variants',
  severity: 'warning',
  span: [0, 32],
  data: {
    attribute: 'department',
    literal: 'Engineering',
    exact: 412,
    variants: [
      { value: 'engineering', count: 37 },
      { value: 'ENGINEERING', count: 4 },
    ],
    scope: { kind: 'group', users: 1204, groupName: 'Engineering – All' },
  },
  fix: {
    code: 'ignore-case',
    patches: [{ start: 0, end: 32, text: 'String.toLowerCase(user.department) == "engineering"' }],
  },
};

const zeroMatches: Finding = {
  code: 'zero-matches',
  severity: 'warning',
  span: [36, 60],
  data: { scope: { kind: 'group', users: 1204, groupName: 'Engineering – All' } },
};

const SPEL_SOURCE =
  'user.department === "Sales" OR user.level > 3 == true AND Arrays.contains(user.costCenter, "CC-9") OR user.email matches "example";';

/** The span of the first `text` in {@link SPEL_SOURCE}. */
const spanOf = (text: string): [number, number] => {
  const start = SPEL_SOURCE.indexOf(text);
  return [start, start + text.length];
};

const spelFindings: Finding[] = [
  {
    code: 'strict-equality',
    severity: 'danger',
    span: spanOf('==='),
    fix: { code: 'use-spel-equality', patches: [{ start: 16, end: 19, text: '==' }] },
  },
  {
    code: 'chained-comparison',
    severity: 'danger',
    span: spanOf('user.level > 3 == true'),
    fix: {
      code: 'parenthesise-comparison',
      patches: [
        { start: spanOf('user.level')[0], end: spanOf('user.level')[0], text: '(' },
        { start: spanOf(' == true')[0], end: spanOf(' == true')[0], text: ')' },
      ],
    },
  },
  {
    code: 'semicolon',
    severity: 'danger',
    span: spanOf(';'),
    fix: {
      code: 'drop-semicolon',
      patches: [{ start: spanOf(';')[0], end: SPEL_SOURCE.length, text: '' }],
    },
  },
  {
    code: 'mixed-connectives',
    severity: 'info',
    span: spanOf('user.level > 3 == true AND Arrays.contains(user.costCenter, "CC-9")'),
    fix: { code: 'parenthesise-and', patches: [{ start: 31, end: 31, text: '(' }] },
  },
  {
    code: 'csv-attribute',
    severity: 'info',
    span: spanOf('user.costCenter'),
    data: { function: 'Arrays.contains', attribute: 'costCenter' },
  },
  {
    code: 'refused-at-save',
    severity: 'danger',
    span: spanOf('user.email matches "example"'),
    data: { reasonCode: 'matches-operator' },
  },
];

/** Rule chips are `EntityLink`s, which need a navigation host to be openable. */
const navigationHandlers = { rule: fn(), group: fn(), user: fn(), app: fn(), policy: fn() };

/** The condition builder's lint findings: problems shown, notes behind a disclosure, each with its location and fix. */
const meta = {
  title: 'Components/App screens/Rules/Builder/RuleLintList',
  component: RuleLintList,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The builder’s findings beneath the condition editor: its problems, shown, then its ' +
          'notes (advice) behind an **N notes** disclosure. Which list a finding joins is its ' +
          'code’s (`LINT_PLACEMENT`). Each row states the finding plainly, shows its location as ' +
          '`line:column` (a button that selects the span in the editor), names any other rule ' +
          'it is about as an openable chip, and carries its fix as one button.\n\n' +
          'The region is static. One polite status line says how many issues and notes there ' +
          'are (“3 issues, 1 note”, the issue count matching the card’s badge), and ' +
          'says nothing at zero — a lint whose input has not loaded is silent, so no findings ' +
          'is never asserted as a clean draft. While the reader is still typing, locations and ' +
          'fixes wait until the findings match the text again.',
      },
    },
  },
  decorators: [
    (Story) => (
      <NavigationProvider handlers={navigationHandlers}>
        <div className="w-[360px]">
          <Story />
        </div>
      </NavigationProvider>
    ),
  ],
  args: {
    findings: [refused, unknownAttribute, countedReference, cascadeDownstream],
    source: SOURCE,
    current: true,
    onLocate: fn(),
    onFix: fn(),
    resolveGroupName: (id: string) => groupNames[id],
    ruleNameById: (id: string) => ruleNames[id],
  },
  argTypes: {
    findings: { description: 'The findings to show, in the lint’s order.' },
    source: { description: 'The text the findings were computed from; their spans point into it.' },
    current: {
      description:
        'Whether `source` is still the editor’s text. While it is not, locations and fixes wait.',
    },
    onLocate: { description: 'Select a finding’s span in the editor.' },
    onFix: { description: 'Apply a finding’s fix.' },
    resolveGroupName: { description: 'Names a group id a sentence mentions.' },
    ruleNameById: {
      description: 'Names a rule id a finding points at; an unnamed id is shown as an id.',
    },
  },
} satisfies Meta<typeof RuleLintList>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * One finding of each severity: a refused function (danger), an unknown attribute and a
 * counted name reference (warnings), shown as problems, and a downstream cascade, a note
 * behind **1 note**. The status line counts both; the location button and fix call back
 * with the finding.
 */
export const EverySeverity: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('status')).toHaveTextContent('3 issues, 1 note');
    await expect(
      within(canvas.getByRole('list', { name: 'Problems' })).getAllByRole('listitem'),
    ).toHaveLength(3);
    const notes = canvas.getByRole('button', { name: '1 note' });
    await expect(notes).toHaveAttribute('aria-expanded', 'false');
    await expect(canvas.queryByRole('button', { name: /^Open rule/ })).toBeNull();
    await userEvent.click(notes);
    await expect(
      within(canvas.getByRole('list', { name: 'Notes' })).getAllByRole('listitem'),
    ).toHaveLength(1);

    await userEvent.click(canvas.getByRole('button', { name: 'Use user.department' }));
    await expect(args.onFix).toHaveBeenCalledWith(unknownAttribute);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Select line 1, column 1 in the editor' }),
    );
    await expect(args.onLocate).toHaveBeenCalledWith(unknownAttribute);
  },
};

/** With the org’s complete group list, a name reference states its count and pins to exactly those groups. */
export const CountedNameReference: Story = {
  args: { findings: [countedReference] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/It matches 3 groups today\./)).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Pin to these 3 groups' })).toBeEnabled();
  },
};

/** Without the complete group list, no count is printed and no pin is offered: the reason is. */
export const UncountedNameReference: Story = {
  args: { findings: [uncountedReference] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText(/does not hold the org’s complete group list/),
    ).toBeInTheDocument();
    await expect(canvas.queryByRole('button', { name: /Pin to/ })).not.toBeInTheDocument();
  },
};

/** One-hop cascades in both directions, notes each naming the other rule as a chip that opens it. */
export const Cascades: Story = {
  args: { findings: [cascadeUpstream, cascadeDownstream] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '2 notes' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Open rule Leads from title' }));
    await expect(navigationHandlers.rule).toHaveBeenCalledWith(RULE_UP);
    await expect(
      canvas.getByRole('button', { name: 'Open rule Engineering laptops' }),
    ).toBeInTheDocument();
  },
};

/** Past the panel’s parse cap: the sentence names the panel’s limit and makes no claim about Okta’s. */
export const TooLong: Story = {
  args: { findings: [tooLong], source: '' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText(
        'This panel reads conditions up to 4,096 characters. This one is 5,210, so the panel does not read it.',
      ),
    ).toBeInTheDocument();
    await expect(canvas.queryByRole('button')).not.toBeInTheDocument();
  },
};

/** A clause the preview cannot answer: a note naming why, never a verdict on the clause. */
export const UnevaluableClause: Story = {
  args: { findings: [unevaluable] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '1 note' }));
    await expect(
      canvas.getByText(
        /^The preview cannot answer for this clause\. Calls a function this panel does not evaluate\.$/,
      ),
    ).toBeInTheDocument();
  },
};

/** Mid-typing: the findings are for older text, so their locations and fixes wait. */
export const WhileTyping: Story = {
  args: { findings: [unknownAttribute], current: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Use user.department' })).toBeDisabled();
  },
};

/**
 * Once the preview holds users (here, a finished walk of a picked group): a case-sensitive `==`
 * with the value held in other cases, counted exactly and fixed by folding case,
 * and a clause no member of that group matches. Both sentences name the group read.
 */
export const FromPreviewData: Story = {
  args: { findings: [caseVariants, zeroMatches], source: CASE_SOURCE },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText(/“engineering” \(37 users\), “ENGINEERING” \(4 users\)/),
    ).toBeInTheDocument();
    await expect(
      canvas.getByText(
        'No member of Engineering – All matches this clause. The preview read all 1,204 members of it.',
      ),
    ).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Ignore case' }));
    await expect(args.onFix).toHaveBeenCalledWith(caseVariants);
  },
};

/**
 * What Okta refuses at save is a problem, with its fix where it has one (Use ==, Remove the ;);
 * so is `matches`, which Okta refuses in a group rule. The readings that change no verdict
 * (AND mixed with OR, text in an Arrays slot) wait behind the notes.
 */
export const SpelSyntaxAndReadings: Story = {
  args: { findings: spelFindings, source: SPEL_SOURCE },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText(
        'Okta refuses === when the rule is saved, and SpEL has no !== either. Write == or !=.',
      ),
    ).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Use ==' }));
    await expect(args.onFix).toHaveBeenCalledWith(spelFindings[0]);
    await expect(canvas.getByRole('button', { name: 'Remove the ;' })).toBeInTheDocument();
    await expect(canvas.getAllByRole('button', { name: 'Add parentheses' })).toHaveLength(1);
    await expect(
      canvas.getByText('Uses matches. Okta refuses it in a group rule when the rule is saved.'),
    ).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: '2 notes' }));
    await expect(canvas.getAllByRole('button', { name: 'Add parentheses' })).toHaveLength(2);
    await expect(
      canvas.getByText(
        'AND and OR are mixed without parentheses. The preview groups AND first, as SpEL does.',
      ),
    ).toBeInTheDocument();
    await expect(canvas.getByText(/^user\.costCenter is text, not a list\./)).toBeInTheDocument();
  },
};
