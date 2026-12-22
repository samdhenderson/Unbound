/**
 * @module sidepanel/selection/verbs/ruleConditionOutcome.test
 * @description The copy for a rule-condition save and a rule create, for the
 * branches the verb tests do not reach: each way a predicted count is
 * withheld, when the membership line counts leavers, which write stopped a run
 * that saved nothing — and that no sentence anywhere hedges.
 */
import { describe, it, expect } from 'vitest';
import {
  CONDITION_BLOCK_SENTENCE,
  UNDETERMINED_REASON,
  WITHHELD_REASON,
  createStepLabel,
  describeConditionEdit,
  describeRuleCreate,
  editStepLabel,
  membershipLine,
  predictionLines,
  type PreviewSummary,
} from './ruleConditionOutcome';
import type { RuleCreateResult, RuleEditResult } from '../../hooks/ruleEditRun';
import type { StepStatus } from './types';
import type { UndoAction } from '@/shared/undoTypes';
import { RULE_CONDITION_FACTS, type RuleConditionFacts } from '@/shared/rules/ruleConditionFacts';

const A = '00gFAKE0000000000AAA';
const B = '00gFAKE0000000000BBB';
const RULE = '00rFAKE0000000000001';
const U1 = '00uFAKE0000000000001';
const U2 = '00uFAKE0000000000002';
const NAMES = { [A]: 'Alpha', [B]: 'Bravo' };
const EXPR = 'user.department == "Sales"';

/** Removal verified with a chosen answer — test-only. */
function removal(
  value: 'removed-on-reactivate' | 'removed-on-next-user-update' | 'kept',
): RuleConditionFacts {
  return {
    ...RULE_CONDITION_FACTS,
    conditionEditRemovesNonMatching: {
      ...RULE_CONDITION_FACTS.conditionEditRemovesNonMatching,
      state: { status: 'verified', value, verifiedOn: '2026-10-01' },
    },
    removalSparesOtherSources: {
      ...RULE_CONDITION_FACTS.removalSparesOtherSources,
      state: { status: 'verified', value: true, verifiedOn: '2026-10-01' },
    },
  };
}

/** The removal fact not yet checked — test-only. */
const REMOVAL_PENDING: RuleConditionFacts = {
  ...RULE_CONDITION_FACTS,
  conditionEditRemovesNonMatching: {
    ...RULE_CONDITION_FACTS.conditionEditRemovesNonMatching,
    state: { status: 'pending' },
  },
};

const ran = (
  over: Partial<Extract<RuleEditResult, { kind: 'ran' }>>,
): Extract<RuleEditResult, { kind: 'ran' }> => ({
  kind: 'ran',
  steps: [],
  definition: 'saved',
  ruleStatus: 'as-before',
  before: { groupIds: [A], name: 'Rule', expression: 'x' },
  after: { groupIds: [A], name: 'Rule', expression: EXPR },
  stored: null,
  expressionChanged: true,
  entry: null,
  actor: { kind: 'unavailable', reason: 'failed' },
  ...over,
});

const ENTRY = {
  id: 'act-1',
  type: 'UPDATE_RULE_CONDITION',
  timestamp: 1,
  description: 'x',
  status: 'completed',
  metadata: {
    type: 'UPDATE_RULE_CONDITION',
    ruleId: RULE,
    ruleName: 'Rule',
    before: { groupIds: [A], name: 'Rule', expression: 'x' },
    after: { groupIds: [A], name: 'Rule', expression: EXPR },
  },
} satisfies UndoAction;

const editInput = { ruleName: 'Rule', wasActive: true, activate: false, names: NAMES };

describe('predictionLines', () => {
  const input = { expression: EXPR, groupIds: [A, B], names: NAMES };

  it('names one shared reason once when both counts are withheld for it', () => {
    const prediction: PreviewSummary = {
      expression: EXPR,
      checked: 12,
      targets: [
        {
          groupId: A,
          gainLose: {
            gain: { state: 'withheld', reason: 'unevaluable-rows' },
            lose: { state: 'withheld', reason: 'unevaluable-rows' },
          },
        },
      ],
    };
    expect(predictionLines(prediction, input)).toEqual([
      'The preview checked 12 users.',
      `Alpha: who joins or leaves is not predicted — ${WITHHELD_REASON['unevaluable-rows']}.`,
      'Bravo: not previewed, so who joins or leaves is not predicted.',
    ]);
  });

  it('quotes no count from a search over the cap, and does not call it never run', () => {
    const lines = predictionLines({ expression: EXPR, withheld: 'search-over-cap' }, input);
    expect(lines).toEqual([
      'The preview’s search matches more than 100,000 people, so who this change adds or removes is not predicted.',
    ]);
  });

  it('leaves a removal-fact withholding to the membership line, and states no one joining', () => {
    const prediction: PreviewSummary = {
      expression: EXPR,
      checked: 2,
      targets: [
        {
          groupId: A,
          gainLose: {
            gain: { state: 'known', userIds: [] },
            lose: { state: 'withheld', reason: 'removal-unverified' },
          },
        },
      ],
    };
    expect(predictionLines(prediction, { ...input, groupIds: [A] })).toEqual([
      'The preview checked 2 users.',
      'Alpha: no one joins.',
    ]);
  });

  it('names each member whose departure it could not decide, by reason', () => {
    const prediction: PreviewSummary = {
      expression: EXPR,
      checked: 5,
      targets: [
        {
          groupId: A,
          gainLose: {
            gain: { state: 'known', userIds: [U1, U2] },
            lose: {
              state: 'predicted',
              leaving: [],
              undetermined: [{ userId: U1, reason: 'membership-attribution-unknown' }],
            },
          },
        },
      ],
    };
    expect(predictionLines(prediction, { ...input, groupIds: [A] })).toEqual([
      'The preview checked 5 users.',
      'Alpha: 2 people join.',
      `Alpha: whether 1 member leaves is not predicted — ${UNDETERMINED_REASON['membership-attribution-unknown']}.`,
    ]);
  });
});

describe('membershipLine', () => {
  it('counts no leaver from a search over the cap, even with no target group', () => {
    const facts = removal('removed-on-reactivate');
    const overCap: PreviewSummary = { expression: EXPR, withheld: 'search-over-cap' };
    for (const groupIds of [[A], []]) {
      expect(membershipLine(overCap, EXPR, groupIds, facts)).toBe(
        membershipLine(null, EXPR, groupIds, facts),
      );
    }
  });

  const predicted = (leaving: string[]): PreviewSummary => ({
    expression: EXPR,
    checked: 3,
    targets: [
      {
        groupId: A,
        gainLose: {
          gain: { state: 'known', userIds: [] },
          lose: { state: 'predicted', leaving, undetermined: [] },
        },
      },
    ],
  });

  it('names the absence while the removal fact is pending, whatever the preview says', () => {
    expect(membershipLine(predicted([U1]), EXPR, [A], REMOVAL_PENDING)).toMatch(
      /^Who would leave: not predicted\./,
    );
    expect(membershipLine(null, EXPR, [A], REMOVAL_PENDING)).toMatch(
      /^Who would leave: not predicted\./,
    );
  });

  it('speaks only of people only this rule added, under the facts as recorded', () => {
    expect(membershipLine(null, EXPR, [A])).toBe(
      'People only this rule added who do not match the new condition are removed when the rule is reactivated. What Okta does with someone who is also in the group by hand or through another rule has not been verified.',
    );
  });

  it('counts leavers once removal is verified and every target was predicted', () => {
    expect(membershipLine(predicted([U1, U2]), EXPR, [A], removal('removed-on-reactivate'))).toBe(
      '2 people this rule added no longer match and are removed when the rule is reactivated.',
    );
  });

  it('states the verified behaviour without a count when no preview applies', () => {
    expect(membershipLine(null, EXPR, [A], removal('kept'))).toBe(
      'People this rule already added stay in its groups. Okta does not remove them when the condition changes.',
    );
    expect(membershipLine(predicted([U1]), EXPR, [A, B], removal('removed-on-reactivate'))).toBe(
      'People this rule added who do not match the new condition are removed when the rule is reactivated.',
    );
  });
});

describe('describeConditionEdit', () => {
  it('names a pause Okta did not confirm, with Activate rule', () => {
    const described = describeConditionEdit(
      ran({
        steps: [
          { step: 'pause', status: 'unknown' },
          { step: 'save', status: 'not-run' },
          { step: 'resume', status: 'not-run' },
        ],
        definition: 'unchanged',
        ruleStatus: 'unknown',
      }),
      editInput,
    );
    expect(described.summary).toMatch(/^Nothing was saved\. Okta didn’t confirm deactivating/);
    expect(described.followUps).toEqual(['resume', 'back-to-edit']);
  });

  it('states a rename and target changes among what was saved', () => {
    const described = describeConditionEdit(
      ran({
        expressionChanged: false,
        after: { groupIds: [B], name: 'Renamed', expression: 'x' },
      }),
      editInput,
    );
    expect(described.summary).toBe('Saved Rule.');
    expect(described.lines).toEqual([
      'Renamed from Rule to Renamed.',
      '1 group added: Bravo.',
      '1 group removed: Alpha.',
    ]);
  });

  it('says the rule was turned on when an asked-for activation landed', () => {
    const described = describeConditionEdit(
      ran({
        steps: [
          { step: 'save', status: 'done' },
          { step: 'resume', status: 'done' },
        ],
        ruleStatus: 'activated',
      }),
      { ...editInput, wasActive: false, activate: true },
    );
    expect(described.summary).toBe('Saved the condition on Rule and turned the rule on.');
  });
});

describe('describeConditionEdit — a stored condition that differs', () => {
  const described = (wasActive: boolean) =>
    describeConditionEdit(
      ran({
        steps: [
          ...(wasActive ? [{ step: 'pause', status: 'done' } as const] : []),
          { step: 'save', status: 'mismatch' },
          ...(wasActive ? [{ step: 'resume', status: 'not-run' } as const] : []),
        ],
        definition: 'mismatch',
        ruleStatus: wasActive ? 'paused' : 'as-before',
        after: { groupIds: [A], name: 'Rule', expression: 'user.x == "y"' },
        entry: ENTRY,
      }),
      { ...editInput, wasActive },
    );

  it('claims no save, shows what Okta stored, and says the rule was left Inactive on purpose', () => {
    const { status, summary, lines, followUps } = described(true);
    expect(status).toBe('partly-done');
    expect(summary).toBe(
      'Okta stored a different condition on Rule than the one sent. The rule was left Inactive, so the stored condition adds no one.',
    );
    expect(lines).toContain('Condition Okta stored: user.x == "y"');
    expect(followUps).toEqual(['undo', 'review', 'back-to-edit']);
  });

  it('says so when Okta stored no condition, rather than printing a blank', () => {
    const { lines } = describeConditionEdit(
      ran({
        steps: [{ step: 'save', status: 'mismatch' }],
        definition: 'mismatch',
        after: { groupIds: [A], name: 'Rule', expression: null },
      }),
      editInput,
    );
    expect(lines).toContain('Okta stored no condition.');
  });

  it('says an inactive rule is still Inactive', () => {
    expect(described(false).summary).toMatch(/The rule is still Inactive/);
  });
});

describe('describeConditionEdit — the rule was switched on after the confirm', () => {
  it('names the status and says to save again', () => {
    const at = { groupIds: [A], name: 'Rule', expression: 'x' };
    const { status, summary, lines } = describeConditionEdit(
      {
        kind: 'changed-since',
        current: at,
        expected: at,
        baseline: { ...at, excludedUserIds: [], excludedGroupIds: [], lastUpdated: 'v1' },
        added: [],
        removed: [],
        nameChanged: false,
        expressionChanged: false,
        exclusions: 'same',
        statusNow: 'ACTIVE',
      },
      editInput,
    );
    expect(status).toBe('refused');
    expect(summary).toMatch(/^Nothing changed\. This rule is now Active in Okta/);
    expect(lines).toEqual([]);
  });
});

describe('describeConditionEdit — a cancelled run', () => {
  const stop = { status: 'not-run', stopped: true } as const;

  it('names a cancel after the pause: not saved, now Inactive, with Activate rule', () => {
    const { summary, followUps } = describeConditionEdit(
      ran({
        steps: [
          { step: 'pause', status: 'done' },
          { step: 'save', ...stop },
          { step: 'resume', ...stop },
        ],
        definition: 'unchanged',
        ruleStatus: 'paused',
      }),
      editInput,
    );
    expect(summary).toBe(
      'Cancelled. The edit was not sent, so the rule keeps its previous definition. It was deactivated first and is now Inactive, so it adds no one until it is activated.',
    );
    expect(summary).not.toMatch(/reject/);
    expect(followUps).toEqual(['resume', 'back-to-edit']);
  });

  it('does not claim nothing was sent when Okta never confirmed the pause', () => {
    const { summary, followUps } = describeConditionEdit(
      ran({
        steps: [
          { step: 'pause', status: 'unknown' },
          { step: 'save', ...stop },
          { step: 'resume', ...stop },
        ],
        definition: 'unchanged',
        ruleStatus: 'unknown',
      }),
      editInput,
    );
    expect(summary).toMatch(/^Nothing was saved\. Okta didn’t confirm deactivating/);
    expect(followUps).toEqual(['resume', 'back-to-edit']);
  });

  it('names a cancel after the save: saved, now Inactive, with Activate rule and Undo', () => {
    const { summary, followUps } = describeConditionEdit(
      ran({
        steps: [
          { step: 'pause', status: 'done' },
          { step: 'save', status: 'done' },
          { step: 'resume', ...stop },
        ],
        ruleStatus: 'paused',
        entry: ENTRY,
      }),
      editInput,
    );
    expect(summary).toBe(
      'Saved the condition on Rule. Cancelled before the rule was activated again, so it is Inactive and adds no one until it is activated.',
    );
    expect(followUps).toEqual(['resume', 'undo']);
  });

  it('names a cancel before anything was sent', () => {
    const { summary, followUps } = describeConditionEdit(
      ran({
        steps: [
          { step: 'pause', ...stop },
          { step: 'save', ...stop },
          { step: 'resume', ...stop },
        ],
        definition: 'unchanged',
      }),
      editInput,
    );
    expect(summary).toBe(
      'Cancelled before anything was sent. The rule is unchanged and is Active.',
    );
    expect(followUps).toEqual(['back-to-edit']);
  });
});

describe('describeConditionEdit — a rule that stays inactive', () => {
  it('says no one was added or removed', () => {
    const { lines } = describeConditionEdit(ran({ steps: [{ step: 'save', status: 'done' }] }), {
      ...editInput,
      wasActive: false,
    });
    expect(lines).toEqual([
      'The condition was replaced.',
      'The rule is Inactive, so no one was added or removed.',
    ]);
  });
});

describe('step labels', () => {
  const statuses: StepStatus[] = ['waiting', 'active', 'done', 'unknown', 'rejected'];

  it('carry the rule id and counts, never a name or a condition', () => {
    for (const status of statuses) {
      for (const step of ['pause', 'save', 'resume'] as const) {
        expect(editStepLabel(step, status, RULE)).not.toMatch(/Rule|department/);
      }
      for (const step of ['create', 'resume'] as const) {
        expect(createStepLabel(step, status, 2)).not.toMatch(/department/);
      }
    }
  });
});

describe('no copy hedges', () => {
  const HEDGE = /\b(probably|likely|approximately|perhaps|maybe|might|roughly|seems?)\b|~|\?/i;

  it('holds for every sentence these modules state', () => {
    const editResults: RuleEditResult[] = [
      { kind: 'unreadable' },
      { kind: 'blocked', reason: 'expression-unparseable' },
      {
        kind: 'changed-since',
        current: { groupIds: [A, B], name: 'New', expression: 'y' },
        expected: { groupIds: [A], name: 'Rule', expression: 'x' },
        added: [B],
        removed: [],
        nameChanged: true,
        expressionChanged: true,
        exclusions: 'unknown',
        baseline: {
          groupIds: [A, B],
          name: 'New',
          expression: 'y',
          excludedUserIds: null,
          excludedGroupIds: null,
          lastUpdated: '2026-06-02T00:00:00.000Z',
        },
      },
      ran({}),
      ran({ ruleStatus: 'paused' }),
      ran({ definition: 'mismatch', ruleStatus: 'paused', entry: ENTRY }),
      ran({
        definition: 'unchanged',
        ruleStatus: 'paused',
        steps: [
          { step: 'pause', status: 'done' },
          { step: 'save', status: 'not-run', stopped: true },
        ],
      }),
      ran({ ruleStatus: 'unknown' }),
      ran({ definition: 'unknown', ruleStatus: 'paused' }),
      ran({
        definition: 'unchanged',
        steps: [{ step: 'pause', status: 'rejected', error: 'no' }],
      }),
      ran({
        definition: 'unchanged',
        ruleStatus: 'paused',
        steps: [
          { step: 'pause', status: 'done' },
          { step: 'save', status: 'rejected', error: 'no' },
        ],
      }),
      ran({
        steps: [
          { step: 'save', status: 'done' },
          { step: 'resume', status: 'unknown' },
        ],
        ruleStatus: 'unknown',
      }),
    ];
    const createResults: RuleCreateResult[] = [
      { kind: 'blocked', reason: 'name-taken' },
      {
        kind: 'ran',
        steps: [{ step: 'create', status: 'done' }],
        created: 'created',
        rule: null,
        ruleStatus: 'inactive',
        actor: { kind: 'unavailable', reason: 'failed' },
      },
      {
        kind: 'ran',
        steps: [{ step: 'create', status: 'unknown' }],
        created: 'unknown',
        rule: null,
        ruleStatus: 'unknown',
        actor: { kind: 'unavailable', reason: 'failed' },
      },
      {
        kind: 'ran',
        steps: [
          { step: 'create', status: 'done' },
          { step: 'resume', status: 'unknown' },
        ],
        created: 'created',
        rule: null,
        ruleStatus: 'unknown',
        actor: { kind: 'unavailable', reason: 'failed' },
      },
    ];

    const sentences: string[] = [
      ...Object.values(CONDITION_BLOCK_SENTENCE),
      ...Object.values(WITHHELD_REASON),
      ...Object.values(UNDETERMINED_REASON),
      ...predictionLines(null, { expression: EXPR, groupIds: [A], names: NAMES }),
      ...predictionLines(
        { expression: 'other', checked: 0, targets: [] },
        { expression: EXPR, groupIds: [A], names: NAMES },
      ),
      ...(['removed-on-reactivate', 'removed-on-next-user-update', 'kept'] as const).map((v) =>
        membershipLine(null, EXPR, [A], removal(v)),
      ),
      membershipLine(null, EXPR, [A]),
      membershipLine(null, EXPR, [A], REMOVAL_PENDING),
      ...editResults.flatMap((result) => {
        const { summary, lines } = describeConditionEdit(result, {
          ...editInput,
          activate: true,
        });
        return [summary, ...lines];
      }),
      ...createResults.flatMap((result) =>
        [true, false].flatMap((activate) => {
          const { summary, lines } = describeRuleCreate(result, { ruleName: 'Rule', activate });
          return [summary, ...lines];
        }),
      ),
    ];
    for (const sentence of sentences) expect(sentence).not.toMatch(HEDGE);
  });
});
