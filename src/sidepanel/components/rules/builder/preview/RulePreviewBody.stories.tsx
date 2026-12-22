import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import RulePreviewBody from './RulePreviewBody';
import { NavigationProvider } from '../../../../contexts/NavigationContext';
import { stylesLoaded } from '../../../../../test/harness/layout';
import {
  FAILURE_TEXT,
  IDLE_TEXT,
  NOT_CONNECTED_TEXT,
  SEARCH_OVER_CAP_NEXT,
  SEARCH_OVER_CAP_TEXT,
  UNAVAILABLE_TEXT,
} from './previewCopy';
import {
  FAKE_EXPRESSION,
  fakeGroupName,
  fakeImpact,
  fakePreviewQuote,
  fakeScopeGroup,
  fakeScopeQuote,
  fakeSearchGroups,
  noImpact,
  outcomeScopeCancelled,
  outcomeScoped,
  outcomeScopePending,
  outcomeTwoTargets,
  outcomeUnevaluable,
  outcomeLeaversUndetermined,
  outcomeVerified,
  pinnedOffer,
  pinnedVerdict,
  twoTargetImpact,
} from './previewFixtures';

const navigationHandlers = { rule: fn(), group: fn(), user: fn(), app: fn(), policy: fn() };

const done = (outcome: typeof outcomeVerified, over: object = {}) => ({
  view: {
    kind: 'done' as const,
    outcome,
    expression: FAKE_EXPRESSION,
    stale: false,
    // A finished org-wide read re-reads for its quote; a held group offers the org only when asked.
    previewQuote: outcome.coverage.scope === null ? fakePreviewQuote : null,
    ...over,
  },
});

/** The header's read button, found by its label. */
const readButton = (canvas: ReturnType<typeof within>, name: RegExp) =>
  canvas.getByRole('button', { name });

/**
 * Nothing in the card is wider than the card: no horizontal overflow, and the header button
 * on one row at the card's trailing edge.
 */
async function holdsTheCard(canvasElement: HTMLElement) {
  if (!stylesLoaded()) return;
  const card = canvasElement.querySelector('section');
  if (!card) throw new Error('no card');
  await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth);
  const header = card.querySelector('h2');
  const button = card.querySelector('button');
  if (!header || !button) throw new Error('no header');
  const h = header.getBoundingClientRect();
  const b = button.getBoundingClientRect();
  await expect(b.right).toBeLessThanOrEqual(card.getBoundingClientRect().right);
  await expect(b.top).toBeLessThan(h.bottom);
}

/** The builder's preview: "Who this catches" and "On the target groups", state by state. */
const meta = {
  title: 'Components/App screens/Rules/RulePreviewBody',
  component: RulePreviewBody,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The builder rung’s preview as two cards, a pure render of the preview state. ' +
          '**Who this catches** holds fixed slots: the read button in the header (**Preview** ' +
          'before a read, **Re-read** after, **Retry** after a failure, the cost as its second ' +
          'line; **Cancel** while reading; stood down with its reason when nothing can be ' +
          'read), the scope pills, the group band, the answer, one row per target group, and ' +
          'the folded breakdown. **On the target groups** lists what rides on each target ' +
          'group.\n\n' +
          'Every count is stated or withheld in place with its reason on the mark — never ' +
          '`0` for absent, never an estimate.\n\n' +
          '**Related internals:** [Hooks](?path=/docs/internals-hooks--docs)',
      },
    },
  },
  decorators: [
    (Story, context) => (
      <NavigationProvider handlers={navigationHandlers}>
        <div
          className="p-(--sp-gutter)"
          style={{ maxWidth: (context.parameters.frameWidth as number | undefined) ?? 440 }}
        >
          <Story />
        </div>
      </NavigationProvider>
    ),
  ],
  argTypes: {
    view: { description: 'Where the preview stands; one branch of `BuilderPreviewView`.' },
    impact: { description: 'The one-hop impact; its groups are the rule’s targets.' },
    pinned: { description: 'The test user; `null` (no Okta tab) omits the block.' },
    onRun: { description: 'Run the armed preview, or retry a failed one.' },
    searchGroups: { description: 'Live group search for the scope picker; absent omits it.' },
    onPickScope: { description: 'Pick the group to preview within.' },
    onWalkScope: { description: 'Walk the picked group, or re-read the held one.' },
    onClearScope: { description: 'Back to the group picker.' },
    onCancel: { description: 'Stop whatever is running.' },
    onChoosePinned: { description: 'Open the test user’s picker.' },
    onCheckPinned: { description: 'Read the chosen test user.' },
    onRetryPinned: { description: 'Read a failed test user again.' },
  },
  args: {
    view: { kind: 'armed', quote: fakePreviewQuote },
    impact: fakeImpact,
    pinned: null,
    onRun: fn(),
    searchGroups: fakeSearchGroups,
    onPickScope: fn(),
    onWalkScope: fn(),
    onClearScope: fn(),
    onCancel: fn(),
    onChoosePinned: fn(),
    onCheckPinned: fn(),
    onRetryPinned: fn(),
    onReadApps: fn(),
    resolveGroupName: fakeGroupName,
  },
} satisfies Meta<typeof RulePreviewBody>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Stands down with its reason, focusable: the button and the pill it cannot use are reachable by
 * Tab, say why, and press to nothing.
 */
async function standsDown(button: HTMLElement, reason: RegExp | string) {
  await expect(button).not.toBeDisabled();
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await expect(button).toHaveAccessibleDescription(reason);
}

/** No condition that parses: Preview stands down and says why; the answer names the state. */
export const Idle: Story = {
  args: { view: { kind: 'idle' } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const preview = readButton(canvas, /^Preview$/);
    await standsDown(preview, IDLE_TEXT);
    await userEvent.click(preview);
    await expect(args.onRun).not.toHaveBeenCalled();
    await standsDown(canvas.getByRole('button', { name: 'Within a group' }), IDLE_TEXT);
    await expect(canvas.getByText('No condition')).toBeInTheDocument();
  },
};

/** No Okta tab: nothing can be read. */
export const NotConnected: Story = {
  args: { view: { kind: 'withheld', reason: 'not-connected' }, impact: noImpact },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await standsDown(readButton(canvas, /^Preview$/), NOT_CONNECTED_TEXT);
    await expect(canvas.getByText('Not connected')).toBeInTheDocument();
  },
};

/** Ready: Preview carries its cost as its second line. */
export const Armed: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const preview = readButton(canvas, /^Preview/);
    await expect(preview).toHaveAccessibleDescription(/^Takes /);
    await userEvent.click(preview);
    await expect(args.onRun).toHaveBeenCalled();
    await standsDown(
      canvas.getByRole('button', { name: 'Within a group' }),
      UNAVAILABLE_TEXT.searchBounds,
    );
    await holdsTheCard(canvasElement);
  },
};

/** Reading: Cancel in the header, a skeleton in the answer's place, and a bar with its count. */
export const Running: Story = {
  args: {
    view: {
      kind: 'running',
      progress: { kind: 'reads', progress: { legsDone: 1, legsTotal: 3, rowsRead: 600 } },
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Reading: 1 of 3 reads done, 600 rows so far.')).toHaveAttribute(
      'role',
      'status',
    );
    await expect(canvas.getByText('1 / 3')).toBeInTheDocument();
    await standsDown(canvas.getByRole('button', { name: 'Org-wide' }), UNAVAILABLE_TEXT.running);
    await userEvent.click(readButton(canvas, /^Cancel$/));
    await expect(args.onCancel).toHaveBeenCalled();
    await holdsTheCard(canvasElement);
  },
};

/**
 * The preview could not be produced: Retry with its cost in the header, and the failure in the
 * answer's place with its typed reason on the mark.
 */
export const ErrorState: Story = {
  args: { view: { kind: 'failed', reason: 'preview-failed', quote: fakePreviewQuote } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const retries = canvas.getAllByRole('button', { name: /^Retry/ });
    await expect(retries).toHaveLength(1);
    await expect(retries[0]).toHaveAccessibleDescription(/^Takes /);
    await expect(canvas.getByRole('button', { name: /^Not read/ })).toHaveAccessibleDescription(
      FAILURE_TEXT['preview-failed'],
    );
    await userEvent.click(readButton(canvas, /^Retry/));
    await expect(args.onRun).toHaveBeenCalled();
    await holdsTheCard(canvasElement);
  },
};

/** The org's profile schema could not be read: Retry quotes the one schema read. */
export const SchemaUnavailable: Story = {
  args: {
    view: { kind: 'failed', reason: 'schema-unavailable', quote: { requests: 1, writes: 0 } },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(readButton(canvas, /^Retry/)).toHaveAccessibleDescription(/^Takes /);
    await expect(canvas.getByRole('button', { name: /^Not read/ })).toHaveAccessibleDescription(
      FAILURE_TEXT['schema-unavailable'],
    );
  },
};

/** No user search bounds the condition: Org-wide stands down, and the band holds the picker. */
export const ScopePickerIdle: Story = {
  args: { view: { kind: 'needs-scope', reason: 'substring-test', scope: { phase: 'unpicked' } } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText('Preview within a group')).toBeInTheDocument();
    const org = canvas.getByRole('button', { name: 'Org-wide' });
    await expect(org).toHaveAttribute('aria-disabled', 'true');
    await expect(org).toHaveAccessibleDescription(/A user search cannot bound this condition/);
    await standsDown(readButton(canvas, /^Preview$/), UNAVAILABLE_TEXT.pickGroup);
  },
};

/**
 * The search matched more people than a preview reads: no number, the reason on screen, no failure
 * and no Retry, and the group picker open.
 */
export const SearchOverCap: Story = {
  args: { view: { kind: 'needs-scope', reason: 'search-over-cap', scope: { phase: 'unpicked' } } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(`${SEARCH_OVER_CAP_TEXT} ${SEARCH_OVER_CAP_NEXT}`)).toBeVisible();
    await expect(canvas.getByText('Not stated')).toBeInTheDocument();
    await expect(canvas.getByLabelText('Preview within a group')).toBeInTheDocument();
    await expect(canvas.queryByRole('button', { name: /^Retry/ })).toBeNull();
    await standsDown(canvas.getByRole('button', { name: 'Org-wide' }), SEARCH_OVER_CAP_TEXT);
    await holdsTheCard(canvasElement);
  },
};

/** Reading the picked group's member count. */
export const ScopeSizing: Story = {
  args: {
    view: {
      kind: 'needs-scope',
      reason: 'substring-test',
      scope: { phase: 'sizing', group: fakeScopeGroup },
    },
  },
};

/** The member count could not be read: withheld in the band, with its reason. */
export const ScopeSizeFailed: Story = {
  args: {
    view: {
      kind: 'needs-scope',
      reason: 'substring-test',
      scope: { phase: 'size-failed', group: fakeScopeGroup },
    },
  },
};

/** Above the preview's cap: the count, and a Too large badge. */
export const ScopeTooLarge: Story = {
  args: {
    view: {
      kind: 'needs-scope',
      reason: 'substring-test',
      scope: { phase: 'too-large', group: fakeScopeGroup, memberCount: 140_000 },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const mark = canvas.getByRole('button', { name: 'Too large' });
    mark.focus();
    await expect(mark).toHaveFocus();
    await expect(mark).toHaveAccessibleDescription(/more than the/);
    await standsDown(readButton(canvas, /^Preview$/), UNAVAILABLE_TEXT.pickAnother);
  },
};

/** A group is picked and sized: its count in the band, and Preview carries the walk's cost. */
export const ScopeSized: Story = {
  args: {
    view: {
      kind: 'needs-scope',
      reason: 'substring-test',
      scope: {
        phase: 'sized',
        group: fakeScopeGroup,
        memberCount: 1240,
        mode: 'full',
        quote: fakeScopeQuote,
      },
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('1,240 members')).toBeInTheDocument();
    await userEvent.click(readButton(canvas, /^Preview/));
    await expect(args.onWalkScope).toHaveBeenCalled();
    await userEvent.click(canvas.getByRole('button', { name: 'Change group' }));
    await expect(args.onClearScope).toHaveBeenCalled();
  },
};

/** Okta reported no member count: withheld in the band. */
export const ScopeSizedUnreported: Story = {
  args: {
    view: {
      kind: 'needs-scope',
      reason: 'substring-test',
      scope: {
        phase: 'sized',
        group: fakeScopeGroup,
        memberCount: null,
        mode: 'projected',
        quote: fakeScopeQuote,
      },
    },
  },
};

/** Walking the group: Cancel, and progress against its member count. */
export const ScopeWalking: Story = {
  args: {
    view: {
      kind: 'running',
      progress: {
        kind: 'scope',
        groupId: fakeScopeGroup.id,
        groupName: fakeScopeGroup.name,
        read: 600,
        memberCount: 1240,
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText('Reading Sales – EMEA: 600 of 1,240 members read.'),
    ).toHaveAttribute('role', 'status');
    await expect(canvas.getByText('600 / 1,240')).toBeInTheDocument();
    await standsDown(
      canvas.getByRole('button', { name: 'Change group' }),
      UNAVAILABLE_TEXT.running,
    );
  },
};

/**
 * A finished walk: the band names the group and its count once; the answer is the group's;
 * Re-read walks it again for its quote.
 */
export const ScopeFinished: Story = {
  args: done(outcomeScoped),
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const reread = readButton(canvas, /^Re-read/);
    await expect(reread).toHaveAccessibleDescription(/^Takes /);
    await userEvent.click(reread);
    await expect(args.onWalkScope).toHaveBeenCalled();
    await expect(canvas.getByText('1,240 members')).toBeInTheDocument();
    await expect(canvas.getAllByText('296')[0]).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Within a group' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  },
};

/** A held group, and a search can bound the text: Org-wide offers Preview for the org. */
export const ScopeFinishedOrgOffer: Story = {
  args: done(outcomeScoped, { previewQuote: fakePreviewQuote }),
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Org-wide' }));
    await expect(canvas.queryByText('1,240 members')).toBeNull();
    await userEvent.click(readButton(canvas, /^Preview/));
    await expect(args.onRun).toHaveBeenCalled();
    await userEvent.click(canvas.getByRole('button', { name: 'Within a group' }));
    await expect(canvas.getByText('1,240 members')).toBeInTheDocument();
  },
};

/** An edit reads an attribute the held projection did not keep: Re-read, nothing decided. */
export const ScopeStaleAttributes: Story = {
  args: {
    view: {
      kind: 'stale-attributes',
      group: fakeScopeGroup,
      memberCount: 18_400,
      missing: ['costCenter'],
      quote: fakeScopeQuote,
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('button', { name: /^Cannot be determined/ }),
    ).toHaveAccessibleDescription(/costCenter/);
    await userEvent.click(readButton(canvas, /^Re-read/));
    await expect(args.onWalkScope).toHaveBeenCalled();
  },
};

/** The walk was cancelled: how far it got and a Cancelled badge, no total, and Re-read. */
export const ScopeCancelled: Story = {
  args: done(outcomeScopeCancelled),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/4,000 of 18,400 read/)).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Cancelled' })).toHaveAccessibleDescription(
      'The read was cancelled, so no total is stated.',
    );
    await expect(readButton(canvas, /^Re-read/)).toBeEnabled();
  },
};

/**
 * The walk stopped on a failed request: one Failed badge in the band carries why, the answer is
 * withheld in place, and Re-read in the header walks again. No alert.
 */
export const ScopeReadStopped: Story = {
  args: done({
    ...outcomeScopeCancelled,
    coverage: {
      ...outcomeScopeCancelled.coverage,
      scope: {
        group: fakeScopeGroup,
        memberCount: 18_400,
        mode: 'projected',
        stop: 'failed',
      },
    },
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole('alert')).toBeNull();
    await expect(canvas.getByRole('button', { name: 'Failed' })).toHaveAccessibleDescription(
      'A request failed, so no total is stated.',
    );
    await expect(canvas.getAllByRole('button', { name: /^Re-read/ })).toHaveLength(1);
  },
};

/** The group read failed before anything was held: Retry walks the group again. */
export const ScopeReadFailed: Story = {
  args: { view: { kind: 'failed', reason: 'scope-failed', quote: fakeScopeQuote } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(readButton(canvas, /^Retry/));
    await expect(args.onWalkScope).toHaveBeenCalled();
  },
};

/** Status scope pending: matches stated in the breakdown, the answer withheld in place. */
export const DoneScopePending: Story = {
  args: done(outcomeScopePending),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('312 match')).toBeInTheDocument();
    await expect(canvas.queryByText('0')).toBeNull();
  },
};

/** Some users could not be evaluated: the breakdown splits the matches. */
export const DoneWithUnevaluable: Story = {
  args: done(outcomeUnevaluable),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /Breakdown/ }));
    await expect(canvas.getByText('312 match · 37 not evaluated')).toBeInTheDocument();
  },
};

/** Every fact verified: the number, +41 −4, the changed people, and the breakdown. */
export const DoneFactsVerified: Story = {
  args: { ...done(outcomeVerified), pinned: pinnedVerdict('Engineering') },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText('296')[0]).toBeVisible();
    await expect(canvas.getByText('312 − 14 − 2')).toBeInTheDocument();
    const row = canvas.getByRole('button', { name: 'Engineering – All' });
    await expect(row).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(row);
    await expect(row).toHaveAttribute('aria-expanded', 'true');
    await expect(canvas.getByText('20 of 45')).toBeInTheDocument();
    await expect(readButton(canvas, /^Re-read/)).toHaveAccessibleDescription(/^Takes /);
    const why = canvas.getAllByRole('button', { name: /^Why / })[0];
    if (!why) throw new Error('no Why control');
    await userEvent.click(why);
    await expect(why).toHaveAttribute('aria-expanded', 'true');
    await holdsTheCard(canvasElement);
  },
};

/** Members who stop matching, not counted as leaving: a second source is not verified. */
export const DoneLeaversUndetermined: Story = {
  args: done(outcomeLeaversUndetermined),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByRole('button', { name: /^Not predicted/ })[0],
    ).toHaveAccessibleDescription(/^3 members: cannot be determined/);
    await expect(canvas.queryByText('−0')).toBeNull();
  },
};

/** An edit is being re-decided against the held group: the number dims and says so. */
export const DoneStale: Story = {
  args: done(outcomeScoped, { stale: true }),
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('Re-checking the held members against the edited condition.'),
    ).toHaveAttribute('role', 'status');
  },
};

/** A new rule with no target group: no target rows and no second card. */
export const NoTargets: Story = {
  args: { ...done(outcomeVerified), impact: noImpact },
};

/** Two targets at 360px: a long name wraps, and a withheld cell's reason is reachable. */
export const Narrow360: Story = {
  args: { ...done(outcomeTwoTargets), impact: twoTargetImpact },
  parameters: { frameWidth: 360, viewport: { value: 'sidepanelCompact' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const marks = canvas.getAllByRole('button', { name: /^Not predicted/ });
    await expect(marks.length).toBeGreaterThan(0);
    await expect(marks[0]).toHaveAccessibleDescription(/./);
    await holdsTheCard(canvasElement);
  },
};

/** A user is open in the Okta tab: they are the default choice, and Check carries the cost. */
export const WithPinnedUserOffer: Story = {
  args: { pinned: pinnedOffer },
};

/** The full app list on offer: the button carries its cost, in the second card's header. */
export const AppsReadOffer: Story = {
  args: {
    appsRead: {
      kind: 'offer',
      quote: { requests: 0, walks: [{ count: 1, kind: 'app-assignment' }], writes: 0 },
      retry: false,
    },
  },
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole('button', { name: /^Read all apps/ });
    await expect(button).toHaveAccessibleDescription(/^Takes /);
    await userEvent.click(button);
    await expect(args.onReadApps).toHaveBeenCalled();
  },
};
