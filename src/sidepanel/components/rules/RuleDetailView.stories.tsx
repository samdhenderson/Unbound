import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import RuleDetailView from './RuleDetailView';
import { NavigationProvider } from '../../contexts/NavigationContext';
import type { FormattedRule } from '../../../shared/types';
import { useOktaApi, makeUseOktaApiValue } from '../../../../.storybook/mocks/useOktaApi.mock';
import { IMPACT_SUMMARY } from './ruleImpactFixtures';

const GROUP_A = '00gFAKE1a2b3c4d5e6f7';
const GROUP_B = '00gFAKE9z8y7x6w5v4u3';

/** The "Then add to groups" card; the impact card repeats each target as a row. */
const targetsCard = (canvasElement: HTMLElement) =>
  within(
    within(canvasElement)
      .getByRole('heading', { name: 'Then add to groups' })
      .closest('section') as HTMLElement,
  );

/**
 * Group chips are `EntityLink`s, which need a navigation host to be openable — without
 * one every chip degrades to plain text, hiding the affordance these stories exist to show.
 */
const navigationHandlers = { rule: fn(), group: fn(), user: fn(), app: fn(), policy: fn() };

const rule = (over: Partial<FormattedRule> = {}): FormattedRule => ({
  id: '00rFAKE0000000000001',
  name: 'Engineering – Auto-assign by department',
  status: 'ACTIVE',
  condition: 'user.department == "Engineering"',
  conditionExpression: 'user.department == "Engineering"',
  groupIds: [GROUP_A, GROUP_B],
  groupNames: ['Engineering – All', 'Slack – Eng Channel'],
  allGroupNamesMap: { [GROUP_A]: 'Engineering – All', [GROUP_B]: 'Slack – Eng Channel' },
  userAttributes: ['department'],
  created: '2024-01-15T09:00:00.000Z',
  lastUpdated: '2026-06-01T14:30:00.000Z',
  ...over,
});

/** The rule detail rung: one rule's condition, targets with their impact, conflicts and check. */
const meta = {
  title: 'Components/App screens/Rules/RuleDetailView',
  component: RuleDetailView,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          "One rule's condition, targets and who it alone holds there, the rules it conflicts with and a user " +
          'check, as a stack of `DetailSection`s under a `RuleActionBar`. It fetches nothing on ' +
          'arrival: the impact and the check each read only when their button is pressed, and ' +
          'each button quotes its cost.\n\n' +
          'There is no header here: `RulesTab` keeps one `PageHeader` and feeds it ' +
          '`ruleIdentity`, so this view never repeats the rule’s name, status, id or counts. In ' +
          'the explorer that header is absent and these stories start at the strip.',
      },
    },
  },
  decorators: [
    (Story) => (
      <NavigationProvider handlers={navigationHandlers}>
        <div className="p-(--sp-gutter)">
          <Story />
        </div>
      </NavigationProvider>
    ),
  ],
  args: {
    rule: rule(),
    oktaOrigin: 'https://example.okta.com',
    targetTabId: 1,
    onDraftCondition: fn(),
    tierOpen: false,
    onTierOpenChange: fn(),
    isLifecycleLoading: false,
    isConfirmingActivate: false,
    onRequestActivate: fn(),
    onCancelActivate: fn(),
    onConfirmActivate: fn(),
    onRequestDeactivate: fn(),
    onCancelDeactivate: fn(),
    onConfirmDeactivate: fn(),
    onTargetsSaved: fn(),
    onResumeRule: fn(),
    // Nothing scrolls in a story, so the strip renders at its resting geometry.
    sticky: false,
  },
  argTypes: {
    rule: { description: 'The rule being browsed.' },
    oktaOrigin: { description: 'Okta org origin, scoping the rung’s client.' },
    targetTabId: { description: 'The Okta tab serving reads. `null` stands the reads down.' },
    tierOpen: { description: 'Whether the strip’s disclosure tier is open.' },
    sticky: {
      description: 'Pin the strip below the header. `false` in stories — nothing scrolls.',
    },
  },
} satisfies Meta<typeof RuleDetailView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An active rule before any read: Deactivate on the strip, no conflicts card, "Not read". */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Deactivate rule' })).toBeInTheDocument();
    // The impact sits in the targets card's foot, not a card of its own.
    const targets = targetsCard(canvasElement);
    await expect(targets.getByText('Held only by this rule')).toBeInTheDocument();
    await expect(targets.getByText('Not read')).toBeInTheDocument();
    await expect(targets.getByRole('button', { name: 'Preview impact' })).toBeInTheDocument();
    await expect(canvas.queryByRole('heading', { name: 'Conflicts' })).not.toBeInTheDocument();
    // The rules-page link and its card are gone; the header copies the id.
    await expect(canvas.queryByRole('heading', { name: 'In Okta' })).not.toBeInTheDocument();
    await expect(canvas.queryByRole('link', { name: /rules page/ })).not.toBeInTheDocument();
    // One "Then add to groups": the targets card.
    await expect(canvas.getAllByText('Then add to groups')).toHaveLength(1);
  },
};

/** Every target resolved: an openable chip whose copy control names the id, not the group. */
export const NamedTargetGroups: Story = {
  play: async ({ canvasElement }) => {
    const canvas = targetsCard(canvasElement);
    await expect(
      canvas.getByRole('button', { name: 'Open group Engineering – All' }),
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole('button', { name: `Copy group id ${GROUP_A}` }),
    ).toBeInTheDocument();
  },
};

/**
 * The same rule with no names resolved: the gap is stated, the raw id sits in the
 * identifier register rather than where a name belongs, and the group still opens by id.
 */
export const UnresolvedTargetGroups: Story = {
  args: { rule: rule({ groupNames: undefined, allGroupNamesMap: {} }) },
  play: async ({ canvasElement }) => {
    const canvas = targetsCard(canvasElement);
    await expect(canvas.getAllByText('Group name not loaded')).toHaveLength(2);
    // No chip presents the id as a name; the "Group name not loaded" count pins that.
    await expect(
      canvas.getAllByRole('button', { name: /^Group name not loaded — open group 00g/ }),
    ).toHaveLength(2);
  },
};

/**
 * A target group that no longer exists: struck through with a **Deleted** badge, as against
 * `UnresolvedTargetGroups`, where the name simply has not been learned.
 */
export const MissingTargetGroup: Story = {
  args: {
    rule: rule({
      groupNames: ['Engineering – All', GROUP_B],
      allGroupNamesMap: { [GROUP_A]: 'Engineering – All' },
      missingGroupIds: [GROUP_B],
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // One card lists the targets, so the deleted one shows once.
    await expect(canvas.getAllByText('Deleted')).toHaveLength(1);
    await expect(
      canvas.getAllByRole('button', { name: 'Open group Engineering – All' }).length,
    ).toBeGreaterThan(0);
  },
};

/** A condition naming a group by id: the literal is replaced by the chip it resolves to. */
export const ConditionNamesAGroup: Story = {
  args: {
    rule: rule({
      condition: `isMemberOfAnyGroup("${GROUP_A}")`,
      conditionExpression: `isMemberOfAnyGroup("${GROUP_A}")`,
    }),
  },
};

/** A rule that assigns to no groups: stated, and there is no impact to read. */
export const NoTargetGroups: Story = {
  args: { rule: rule({ groupIds: [], groupNames: [] }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('No target groups')).toBeInTheDocument();
    await expect(canvas.queryByText('Held only by this rule')).not.toBeInTheDocument();
  },
};

/** One target: the row carries no count; the foot states it once. */
export const OneTarget: Story = {
  args: {
    rule: rule({ groupIds: [GROUP_A], groupNames: ['Engineering – All'] }),
  },
  beforeEach: () => {
    useOktaApi.mockReturnValue(
      makeUseOktaApiValue({
        captureRuleImpact: fn(async () => ({
          ...IMPACT_SUMMARY,
          distinctMemberCount: 240,
          totalHeldSolely: 31,
          targetGroups: [IMPACT_SUMMARY.targetGroups[0]],
        })),
      }),
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Preview impact' }));
    await expect(await canvas.findByText('of 240 members')).toBeInTheDocument();
    await expect(canvas.getAllByText('31')).toHaveLength(1);
  },
};

/** A conflict with another loaded rule: the rule, the attributes both read, the shared groups. */
export const WithConflicts: Story = {
  args: {
    rule: rule({
      conflicts: [
        {
          rule1: { id: '00rFAKE0000000000001', name: 'Engineering – Auto-assign by department' },
          rule2: { id: '00rFAKE0000000000002', name: 'Contractors – Auto-assign by department' },
          reason: 'Both rules use department and assign to 1 shared group(s)',
          severity: 'low',
          affectedGroups: [GROUP_A],
          sharedAttributes: ['department'],
        },
      ],
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'Conflicts' })).toBeInTheDocument();
    // The other side of the conflict, never this rule itself.
    await expect(
      canvas.getByRole('button', { name: /Contractors – Auto-assign by department/ }),
    ).toBeInTheDocument();
    await expect(canvas.getByText('1 shared group')).toBeInTheDocument();
  },
};

/** The impact read pressed and answered: 38 of 296, with Refresh and its cost. */
export const ImpactDone: Story = {
  beforeEach: () => {
    useOktaApi.mockReturnValue(
      makeUseOktaApiValue({ captureRuleImpact: fn(async () => IMPACT_SUMMARY) }),
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /^Preview impact/ }));
    await expect(await canvas.findByText('38')).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: /^Refresh/ })).toBeInTheDocument();
  },
};

/** The impact read in flight: Cancel in the foot, the progress in its slot. */
export const ImpactRunning: Story = {
  beforeEach: () => {
    useOktaApi.mockReturnValue(
      makeUseOktaApiValue({ captureRuleImpact: fn(() => new Promise<never>(() => {})) }),
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /^Preview impact/ }));
    await expect(await canvas.findByRole('button', { name: /^Cancel/ })).toBeInTheDocument();
  },
};

/** The impact read failed: "Not read" with its reason, and Retry with its cost. */
export const ImpactFailed: Story = {
  beforeEach: () => {
    useOktaApi.mockReturnValue(
      makeUseOktaApiValue({
        captureRuleImpact: fn(async () => {
          throw new Error('Failed to fetch group rules');
        }),
      }),
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /^Preview impact/ }));
    await expect(await canvas.findByRole('button', { name: /^Retry/ })).toBeInTheDocument();
  },
};

/** No rules to compare against: the count is withheld with its reason, never 0. */
export const ImpactWithheld: Story = {
  beforeEach: () => {
    useOktaApi.mockReturnValue(
      makeUseOktaApiValue({
        captureRuleImpact: fn(async () => ({
          ...IMPACT_SUMMARY,
          totalHeldSolely: 0,
          emptyRuleInventory: true,
        })),
      }),
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /^Preview impact/ }));
    await expect(await canvas.findByRole('button', { name: 'Not stated' })).toBeInTheDocument();
  },
};

/**
 * A Broken rule: no lifecycle verb, no Edit groups, no body alert (the header says it), and no
 * impact read: no member counts as held by a rule Okta can't evaluate.
 */
export const BrokenRule: Story = {
  args: { rule: rule({ status: 'INVALID' }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument();
    await expect(
      canvas.queryByRole('button', { name: /Activate rule|Deactivate rule/ }),
    ).toBeNull();
    await expect(canvas.getByRole('button', { name: 'Preview impact' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expect(canvas.getByRole('button', { name: 'Not read' })).toHaveAccessibleDescription(
      'Okta can no longer evaluate this rule.',
    );
    await expect(canvas.queryByRole('button', { name: 'Edit groups' })).not.toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Draft condition' })).toBeInTheDocument();
  },
};

/** An inactive rule: the strip offers activation. */
export const InactiveRule: Story = {
  args: { rule: rule({ status: 'INACTIVE' }) },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole('button', { name: 'Activate rule' }),
    ).toBeInTheDocument();
  },
};

/** No Okta tab: no user check, and the impact read stands down with its reason. */
export const WithoutTab: Story = {
  args: { targetTabId: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole('heading', { name: 'Check user' })).not.toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: /^Preview impact/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  },
};

/** An obviously fake subject — the whole user the two-leg load returns. */
const subjectUser = {
  id: '00uFAKESUBJECT01',
  status: 'ACTIVE',
  profile: {
    login: 'ada@example.com',
    email: 'ada@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    department: 'Engineering',
  },
};

/**
 * A user picked and checked on the page's own card: the picker row over the ledger, one row per
 * target under its membership heading, and the raw well's footer stating the verdict.
 */
export const CheckedUser: Story = {
  beforeEach: () => {
    useOktaApi.mockReturnValue(
      makeUseOktaApiValue({
        makeApiRequest: fn(async () => ({ success: true, data: [subjectUser], headers: {} })),
        loadQualificationSubject: fn(async () => ({
          ok: true,
          user: subjectUser,
          groups: [{ id: GROUP_A, type: 'OKTA_GROUP', profile: { name: 'Engineering – All' } }],
        })),
      }),
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    // No strip verb: the card is on the page.
    await expect(canvas.queryByRole('button', { name: 'Check user' })).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'User Choose a user' }));
    await userEvent.type(body.getByPlaceholderText('Search users...'), 'ada');
    await userEvent.click(await body.findByText('Ada Lovelace'));
    await userEvent.click(await canvas.findByRole('button', { name: 'Check' }));

    await expect(await canvas.findByText('Rule matches this user')).toBeInTheDocument();
    await expect(canvas.getByRole('heading', { name: 'Check user' })).toBeInTheDocument();
    await expect(canvas.getByText('Their membership today')).toBeInTheDocument();
    await expect(canvas.getAllByText('Then add to groups')).toHaveLength(1);
    await expect(canvas.getByText('Member')).toBeInTheDocument();
    await expect(canvas.getByText('Not a member')).toBeInTheDocument();
  },
};

/** The 360px floor: the condition scrolls inside its own box rather than widening the page. */
export const Narrow: Story = {
  args: {
    rule: rule({
      conditionExpression:
        'user.department == "Engineering" AND user.employeeType == "Full-Time" AND user.countryCode == "GB"',
    }),
  },
  parameters: { viewport: { value: 'sidepanelCompact' } },
};
