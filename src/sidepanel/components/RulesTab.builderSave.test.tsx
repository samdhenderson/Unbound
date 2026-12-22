/**
 * RulesTab's condition builder, saving: when **Save** is offered on an existing rule,
 * what the rung says while it is not, and what a landed save leaves behind.
 *
 * Each case mounts `RuleConditionFactsProvider` with `putAcceptsExpressionChange` pending or
 * verified, so neither rests on what the checked-in fact holds. Okta is
 * mocked at the facades: the org-rules source, `useOktaApi`, and the rule-edit
 * executor the verb host binds (`hooks/ruleEditRun`), whose own suite covers the
 * pause/save/resume sequence.
 */

import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RulesTab from './RulesTab';
import { ProgressProvider } from '../contexts/ProgressContext';
import { withAddressBar } from '../../test/harness/addressBar';
import { loadOrgRules } from '../hooks/fetchGroupRulesRequest';
import { executeRuleEdit } from '../hooks/ruleEditRun';
import RuleConditionFactsProvider from './rules/builder/RuleConditionFactsContext';
import {
  RULE_CONDITION_FACTS,
  conditionSaveNotice,
  type RuleConditionFacts,
} from '../../shared/rules/ruleConditionFacts';
import type { FormattedRule, OktaGroupRule } from '../../shared/types';

const CONDITION = 'user.department=="Eng"';
const EDITED = `${CONDITION} AND user.title=="Lead"`;

const rawRule: OktaGroupRule = {
  id: 'r1',
  name: 'Engineering Rule',
  status: 'ACTIVE',
  type: 'group_rule',
  created: '2020-01-01T00:00:00.000Z',
  lastUpdated: '2024-01-01T00:00:00.000Z',
  conditions: { expression: { value: CONDITION, type: 'urn:okta:expression:1.0' } },
  actions: { assignUserToGroups: { groupIds: ['g1'] } },
};

vi.mock('./RuleCard', () => ({
  default: (props: { rule: FormattedRule; onOpenRule?: (rule: FormattedRule) => void }) => (
    <button onClick={() => props.onOpenRule?.(props.rule)}>open {props.rule.id}</button>
  ),
}));

// The facade. The edit's preflight re-reads the rule, so that one read answers with
// the rule as loaded; everything else answers as an unconnected tab would.
vi.mock('../hooks/useOktaApi', () => {
  const ops = new Map<PropertyKey, ReturnType<typeof vi.fn>>();
  const api = new Proxy(
    {},
    {
      get: (_target, key) => {
        if (key === 'isLoading') return false;
        if (key === 'then') return undefined;
        if (!ops.has(key)) {
          ops.set(
            key,
            key === 'getRawGroupRule'
              ? vi.fn(async () => rawRule)
              : vi.fn().mockResolvedValue({ success: false, error: 'not connected' }),
          );
        }
        return ops.get(key);
      },
    },
  );
  return { useOktaApi: () => api };
});

vi.mock('../hooks/ruleEditRun', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../hooks/ruleEditRun')>()),
  executeRuleEdit: vi.fn(),
}));

vi.mock('../hooks/fetchGroupRulesRequest', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../hooks/fetchGroupRulesRequest')>();
  return {
    ...actual,
    loadOrgRules: vi.fn(),
    loadCachedGroupIndex: vi.fn().mockResolvedValue(null),
  };
});

vi.mock('../../shared/tabState/tabStateManager', () => ({
  TabStateManager: {
    loadTabState: vi.fn().mockResolvedValue(null),
    markTabVisited: vi.fn(),
    updateScrollPosition: vi.fn(),
  },
  saveRulesTabState: vi.fn().mockResolvedValue(undefined),
}));

globalThis.chrome = {
  runtime: {
    sendMessage: vi.fn().mockResolvedValue({ success: true, data: [], headers: {} }),
    getURL: (p: string) => p,
    onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
  },
  tabs: { sendMessage: vi.fn().mockResolvedValue({ success: true }) },
  storage: {
    local: {
      get: vi.fn((_k: unknown, cb?: (r: unknown) => void) => {
        if (cb) cb({});
        return Promise.resolve({});
      }),
      set: vi.fn().mockResolvedValue(undefined),
      remove: vi.fn(),
    },
  },
} as unknown as typeof chrome;

const engineering: FormattedRule = {
  id: 'r1',
  name: 'Engineering Rule',
  status: 'ACTIVE',
  condition: 'department == "Eng"',
  conditionExpression: CONDITION,
  groupIds: ['g1'],
  groupNames: ['Engineering'],
  userAttributes: ['department'],
  created: '2020-01-01T00:00:00.000Z',
  lastUpdated: '2024-01-01T00:00:00.000Z',
  conflicts: [],
};

/** The facts with an in-place condition change verified as accepted. */
const VERIFIED: RuleConditionFacts = {
  ...RULE_CONDITION_FACTS,
  putAcceptsExpressionChange: {
    ...RULE_CONDITION_FACTS.putAcceptsExpressionChange,
    state: { status: 'verified', value: true, verifiedOn: '2026-10-01' },
  },
};

/** The facts with that check not yet run. */
const PUT_PENDING: RuleConditionFacts = {
  ...RULE_CONDITION_FACTS,
  putAcceptsExpressionChange: {
    ...RULE_CONDITION_FACTS.putAcceptsExpressionChange,
    state: { status: 'pending' },
  },
};

function renderTab(facts?: RuleConditionFacts) {
  const tab = withAddressBar('rules', <RulesTab targetTabId={1} />);
  return render(
    <ProgressProvider>
      {facts ? <RuleConditionFactsProvider facts={facts}>{tab}</RuleConditionFactsProvider> : tab}
    </ProgressProvider>,
  );
}

const editor = () => screen.getByRole('textbox', { name: 'Condition expression' });

/**
 * Wait for the builder rung to arrive. It is loaded on first use, so the first open
 * in a file pays a cold dynamic `import()` that outlasts Testing Library's 1s default.
 */
const builderReady = () =>
  screen.findByRole('textbox', { name: 'Condition expression' }, { timeout: 10_000 });
const strip = () => screen.getByTestId('rule-builder-action-bar');

// The builder rung is loaded on first use. Warm its module graph here, where a static
// import used to pay for it at collection, so no case's own budget carries the cold
// transform.
beforeAll(() => import('./rules/RuleBuilderRung'), 30_000);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadOrgRules).mockResolvedValue({
    rules: [engineering],
    rawRules: [],
    conflicts: [],
    source: 'snapshot',
    obtainedAt: Date.now(),
  } as Awaited<ReturnType<typeof loadOrgRules>>);
  vi.mocked(executeRuleEdit).mockResolvedValue({
    kind: 'ran',
    steps: [
      { step: 'pause', status: 'done' },
      { step: 'save', status: 'done' },
      { step: 'resume', status: 'done' },
    ],
    definition: 'saved',
    ruleStatus: 'as-before',
    before: { groupIds: ['g1'], name: 'Engineering Rule', expression: CONDITION },
    after: { groupIds: ['g1'], name: 'Engineering Rule', expression: EDITED },
    stored: {
      groupIds: ['g1'],
      name: 'Engineering Rule',
      expression: EDITED,
      excludedUserIds: [],
      excludedGroupIds: [],
      lastUpdated: '2024-01-02T00:00:00.000Z',
    },
    expressionChanged: true,
    entry: null,
    actor: { kind: 'unavailable', reason: 'failed' },
  });
});

// A case drives the whole builder rung (parse, lint, preview) through user events, which
// runs past Vitest's 5s default on a loaded machine; the budget is for that, not a wait.
describe('RulesTab condition builder — saving', { timeout: 20_000 }, () => {
  it('omits Save while Okta accepting a condition change is unverified, and says why once', async () => {
    renderTab(PUT_PENDING);
    await userEvent.click(await screen.findByRole('button', { name: 'open r1' }));
    // The entry promises a draft, not a save.
    await userEvent.click(screen.getByRole('button', { name: 'Draft condition' }));
    await builderReady();
    await userEvent.type(editor(), ' AND user.title=="Lead"');

    expect(within(strip()).queryByRole('button', { name: 'Save' })).toBeNull();
    expect(within(strip()).getByRole('button', { name: 'Copy expression' })).toBeEnabled();
    expect(
      screen.getAllByText(conditionSaveNotice(PUT_PENDING) ?? '', { exact: false }),
    ).toHaveLength(1);
  });

  it('marks Copy only only while the condition differs from what Okta holds', async () => {
    const user = userEvent.setup();
    renderTab(PUT_PENDING);
    await user.click(await screen.findByRole('button', { name: 'open r1' }));
    await user.click(screen.getByRole('button', { name: 'Draft condition' }));
    await builderReady();
    const copyOnly = () => screen.queryByRole('button', { name: 'Copy only' });
    const name = () => screen.getByRole('textbox', { name: 'Name' });

    // Untouched: nothing to mark.
    expect(copyOnly()).toBeNull();
    expect(within(strip()).queryByRole('button', { name: 'Save' })).toBeNull();

    // A name-only edit does not rest on the condition PUT: Save is offered and leads.
    await user.type(name(), ' 2');
    expect(copyOnly()).toBeNull();
    expect(within(strip()).getAllByRole('button')[0]).toHaveAccessibleName('Save');

    // A condition edit does: Copy only, and Copy expression leads.
    await user.type(editor(), ' AND user.title=="Lead"');
    expect(copyOnly()).not.toBeNull();
    expect(within(strip()).queryByRole('button', { name: 'Save' })).toBeNull();
    expect(within(strip()).getAllByRole('button')[0]).toHaveAccessibleName('Copy expression');

    // Reverting both drops the mark again.
    await user.clear(editor());
    await user.type(editor(), CONDITION);
    await user.clear(name());
    await user.type(name(), 'Engineering Rule');
    expect(copyOnly()).toBeNull();
    expect(within(strip()).queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('with the fact verified, saves through the confirm and drops the draft', async () => {
    renderTab(VERIFIED);
    await userEvent.click(await screen.findByRole('button', { name: 'open r1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Edit condition' }));
    await builderReady();

    // Nothing typed yet: the text is what Okta holds, so there is nothing to save. Copy is the
    // strip's first verb, and the condition is not marked Copy only.
    expect(within(strip()).queryByRole('button', { name: 'Save' })).toBeNull();
    expect(within(strip()).getAllByRole('button')[0]).toHaveAccessibleName('Copy expression');
    expect(screen.queryByRole('button', { name: 'Copy only' })).toBeNull();

    await userEvent.type(editor(), ' AND user.title=="Lead"');
    await userEvent.click(within(strip()).getByRole('button', { name: 'Save' }));

    // The confirm states the cost and the pause before anything is written.
    const confirm = await screen.findByRole('dialog');
    expect(within(confirm).getByText('The condition is replaced.')).toBeInTheDocument();
    expect(executeRuleEdit).not.toHaveBeenCalled();
    await userEvent.click(within(confirm).getByRole('button', { name: 'Save rule' }));

    expect(await screen.findByRole('heading', { name: 'What happened' })).toBeInTheDocument();
    expect(executeRuleEdit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        ruleId: 'r1',
        next: expect.objectContaining({ expression: EDITED }),
      }),
    );

    // The draft is gone, and the editor now starts from the saved text.
    expect(editor()).toHaveValue(EDITED);
    expect(screen.queryByRole('button', { name: 'Discard draft' })).toBeNull();
  });

  it('copies text that does not parse, exactly as written, and never offers Save for it', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    renderTab(VERIFIED);
    await user.click(await screen.findByRole('button', { name: 'open r1' }));
    await user.click(screen.getByRole('button', { name: 'Edit condition' }));
    await builderReady();
    await user.type(editor(), ' &&');

    expect(within(strip()).queryByRole('button', { name: 'Save' })).toBeNull();
    // Why is the field's own error, at its location.
    expect(editor()).toHaveAttribute('aria-invalid', 'true');

    await user.click(within(strip()).getByRole('button', { name: 'Copy expression' }));
    expect(writeText).toHaveBeenCalledWith(`${CONDITION} &&`);
    expect(await within(strip()).findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });
});
