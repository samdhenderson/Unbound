/**
 * The builder rung, when the rule changes in Okta while a draft is open: the draft keeps the
 * version it started from, Save is refused against that version and never against a reloaded
 * list, what changed is named, and one deliberate step continues from the version Okta holds.
 *
 * Okta is mocked at the client. The confirm's preflight, the draft store and the drift compare
 * are the real ones.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RuleBuilderView from './RuleBuilderView';
import RuleConditionFactsProvider from './RuleConditionFactsContext';
import { ruleDraftKey, useRuleDrafts } from './useRuleDrafts';
import type { RuleBuilderSaveHost } from './useRuleConditionRun';
import {
  RULE_CONDITION_FACTS,
  type RuleConditionFacts,
} from '../../../../shared/rules/ruleConditionFacts';
import { formatRuleForDisplay } from '../../../../shared/ruleUtils';
import type { FormattedRule, OktaGroupRule } from '../../../../shared/types';

/** The preview is not under test here: only the rule it is handed is. */
vi.mock('./preview/RulePreviewSection', () => ({
  default: ({ rule }: { rule: FormattedRule | null }) => (
    <output data-testid="preview-exclusions">{rule?.excludedUserIds?.join(',')}</output>
  ),
}));

const RULE_ID = '00rFAKE0000000000001';
const KEPT = '00gFAKE00000000KEPT1';
const SALES = '00gFAKE0000000SALES1';
const V1 = '2026-06-01T00:00:00.000Z';
const V2 = '2026-06-02T00:00:00.000Z';
const ORIGINAL = 'user.department == "Engineering"';
const THEIRS = 'user.department == "Finance"';
const MINE = `${ORIGINAL} AND user.title == "Lead"`;

const FACTS: RuleConditionFacts = {
  ...RULE_CONDITION_FACTS,
  putAcceptsExpressionChange: {
    ...RULE_CONDITION_FACTS.putAcceptsExpressionChange,
    state: { status: 'verified', value: true, verifiedOn: '2026-10-01' },
  },
};

/** The rule as Okta holds it, at one version. */
function raw(
  over: {
    expression?: string;
    name?: string;
    groupIds?: string[];
    excluded?: string[];
    lastUpdated?: string;
  } = {},
): OktaGroupRule {
  return {
    id: RULE_ID,
    name: over.name ?? 'Engineering',
    status: 'INACTIVE',
    type: 'group_rule',
    created: '2026-01-01T00:00:00.000Z',
    lastUpdated: over.lastUpdated ?? V1,
    conditions: {
      expression: { value: over.expression ?? ORIGINAL, type: 'urn:okta:expression:1.0' },
      people: { users: { exclude: over.excluded ?? [] } },
    },
    actions: { assignUserToGroups: { groupIds: over.groupIds ?? [KEPT] } },
  };
}

/** What Okta holds now; every read answers with it. */
let inOkta: OktaGroupRule;
const updateGroupRule = vi.fn();

const client = {
  searchGroups: vi.fn(async () => [{ id: SALES, name: 'Sales Team', type: 'OKTA_GROUP' }]),
  getRawGroupRule: vi.fn(async () => inOkta),
  makeApiRequest: vi.fn(async () => ({ success: true, data: [] })),
  updateGroupRule,
};
const api = new Proxy(client, {
  get: (target, key) =>
    key in target
      ? target[key as keyof typeof target]
      : key === 'then'
        ? undefined
        : vi.fn().mockResolvedValue(null),
}) as unknown as RuleBuilderSaveHost['api'];

const host: RuleBuilderSaveHost = {
  api,
  targetTabId: 1,
  onWriteSettled: vi.fn(),
  onActivateRule: vi.fn(),
  onOpenRule: vi.fn(),
};

const Harness = ({ rule }: { rule: FormattedRule }) => {
  const drafts = useRuleDrafts();
  return (
    <RuleConditionFactsProvider facts={FACTS}>
      <RuleBuilderView
        draftKey={ruleDraftKey(RULE_ID)}
        rule={rule}
        drafts={drafts}
        saveHost={host}
        previewHost={{ targetTabId: 1, pageUser: null }}
        sticky={false}
      />
    </RuleConditionFactsProvider>
  );
};

const editor = () => screen.getByRole('textbox', { name: 'Condition expression' });
const strip = () => screen.getByTestId('rule-builder-action-bar');
const saveButton = () => within(strip()).queryByRole('button', { name: 'Save' });
const continueButton = () =>
  screen.findByRole('button', { name: 'Continue from the current version' });

/** Open the rung on the rule as first loaded, and return a list reload. */
async function open() {
  const view = render(<Harness rule={formatRuleForDisplay(inOkta)} />);
  await waitFor(() => expect(client.getRawGroupRule).toHaveBeenCalled());
  return {
    /** A colleague's edit lands in Okta and the rules list reloads. */
    reloadWith: (next: OktaGroupRule) => {
      inOkta = next;
      view.rerender(<Harness rule={formatRuleForDisplay(next)} />);
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  inOkta = raw();
});

describe('RuleBuilderView — the rule changed while a draft was open', { timeout: 20_000 }, () => {
  it('does not offer to overwrite a colleague’s condition after the list reloads', async () => {
    const { reloadWith } = await open();
    await userEvent.type(editor(), ' AND user.title == "Lead"');
    expect(saveButton()).toBeInTheDocument();

    reloadWith(raw({ expression: THEIRS, lastUpdated: V2 }));

    const notice = await screen.findByText(
      'This rule changed in Okta after this draft began, so the draft is not saved over it.',
    );
    expect(notice).toBeInTheDocument();
    expect(screen.getByText(THEIRS, { exact: false })).toBeInTheDocument();
    expect(saveButton()).toBeNull();
    // The draft survives, untouched.
    expect(editor()).toHaveValue(MINE);
    expect(updateGroupRule).not.toHaveBeenCalled();
  });

  it('continues from the current version on request, keeping the edited condition', async () => {
    const { reloadWith } = await open();
    await userEvent.type(editor(), ' AND user.title == "Lead"');
    reloadWith(raw({ expression: THEIRS, lastUpdated: V2 }));

    const button = await continueButton();
    expect(
      screen.getByText(/Saving then replaces the condition now in Okta\./),
    ).toBeInTheDocument();
    await userEvent.click(button);
    expect(editor()).toHaveValue(MINE);
    await waitFor(() => expect(editor()).toHaveFocus());
    await userEvent.click(within(strip()).getByRole('button', { name: 'Save' }));

    const confirm = await screen.findByRole('dialog');
    expect(await within(confirm).findByText('The condition is replaced.')).toBeInTheDocument();
    expect(within(confirm).getByRole('button', { name: 'Save rule' })).toBeInTheDocument();
  });

  it('holds a name-only draft to the version it started from, and keeps their condition', async () => {
    const { reloadWith } = await open();
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), ' 2');
    reloadWith(raw({ expression: THEIRS, lastUpdated: V2 }));

    const button = await continueButton();
    expect(saveButton()).toBeNull();
    expect(screen.queryByText(/Saving then replaces/)).toBeNull();
    await userEvent.click(button);
    // Only the name was edited, so the condition is now theirs.
    expect(editor()).toHaveValue(THEIRS);
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Engineering 2');
    expect(saveButton()).toBeInTheDocument();
  });

  it('names changed exclusions, which the draft does not edit', async () => {
    const { reloadWith } = await open();
    await userEvent.type(editor(), ' AND user.title == "Lead"');
    reloadWith(raw({ excluded: ['00uFAKE0000000000001'], lastUpdated: V2 }));

    await continueButton();
    expect(
      screen.getByText('Who the rule excludes was changed in Okta since.', { exact: false }),
    ).toBeInTheDocument();
  });

  it('is not stopped by a later version that holds the same definition', async () => {
    const { reloadWith } = await open();
    await userEvent.type(editor(), ' AND user.title == "Lead"');
    reloadWith(raw({ lastUpdated: V2 }));

    await userEvent.click(within(strip()).getByRole('button', { name: 'Save' }));
    const confirm = await screen.findByRole('dialog');
    expect(await within(confirm).findByRole('button', { name: 'Save rule' })).toBeInTheDocument();
    expect(
      within(confirm).getByText(
        'Okta records a later update to this rule. Its name, condition, target groups and exclusions are the ones this draft started from.',
      ),
    ).toBeInTheDocument();
  });

  it('previews with the exclusions Okta holds when the list is behind', async () => {
    const listed = formatRuleForDisplay(inOkta);
    inOkta = raw({ excluded: ['00uFAKE0000000000001'], lastUpdated: V2 });
    render(<Harness rule={listed} />);

    await waitFor(() =>
      expect(screen.getByTestId('preview-exclusions')).toHaveTextContent('00uFAKE0000000000001'),
    );
  });

  it('refuses at the confirm when the list had not caught up, then offers to continue', async () => {
    await open();
    await userEvent.type(editor(), ' AND user.title == "Lead"');
    inOkta = raw({ expression: THEIRS, lastUpdated: V2 });

    await userEvent.click(within(strip()).getByRole('button', { name: 'Save' }));
    const confirm = await screen.findByRole('dialog');
    expect(await within(confirm).findByText(/nothing will be overwritten/)).toBeInTheDocument();
    expect(within(confirm).queryByRole('button', { name: 'Save rule' })).toBeNull();
    await userEvent.keyboard('{Escape}');

    expect(await continueButton()).toBeInTheDocument();
    expect(editor()).toHaveValue(MINE);
  });
});
