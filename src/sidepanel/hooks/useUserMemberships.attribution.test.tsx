/**
 * @module sidepanel/hooks/useUserMemberships.attribution.test
 * @description The user path must never manufacture a *fact* out of a failed load.
 *
 * `analyzeMemberships` classifies a group as `DIRECT` / `attribution: 'exact'`
 * when no active rule targets it, which is correct only given a complete rule
 * inventory: if the rules fetch fails, every group looks untargeted and the
 * screen reads "added manually, exactly known".
 *
 * These pin the behaviour: no rule inventory → `UNKNOWN` / `ambiguous`, and the
 * degraded answer is not banked in the entity cache.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useUserMemberships } from './useUserMemberships';
import { peek, peekEntry, resetEntityCache } from '../cache/entityCache';
import { TTL_SHORT } from '../cache/keys';
import type { FormattedRule, GroupMembership, OktaUser } from '../../shared/types';

vi.mock('./getUserGroupsRequest', () => ({
  getUserGroupsRequest: vi.fn(),
}));
// The org-rules source is stubbed at its one entry point; the snapshot gate beside
// it stays real.
vi.mock('./fetchGroupRulesRequest', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./fetchGroupRulesRequest')>()),
  loadOrgRules: vi.fn(),
}));

import { getUserGroupsRequest } from './getUserGroupsRequest';
import { loadOrgRules } from './fetchGroupRulesRequest';

/** The org-rules source answering with `rules`, as a walk would. */
const orgRules = (rules: FormattedRule[]) =>
  ({
    rules,
    rawRules: [],
    stats: { total: rules.length, active: rules.length, inactive: 0, conflicts: 0 },
    conflicts: [],
    source: 'walk',
    obtainedAt: 0,
  }) as Awaited<ReturnType<typeof loadOrgRules>>;

globalThis.chrome = {
  tabs: { sendMessage: vi.fn() },
} as unknown as typeof chrome;

const user = { id: '00uFAKEuser' } as OktaUser;

/** One group the user is in, with no rule the fixture will admit to. */
const groupsResponse = {
  success: true,
  count: 1,
  data: [
    {
      group: { id: '00gFAKEeng', type: 'OKTA_GROUP', profile: { name: 'Engineering' } },
      membershipType: 'UNKNOWN',
      addedDate: undefined,
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  resetEntityCache();
  vi.mocked(getUserGroupsRequest).mockResolvedValue(
    groupsResponse as unknown as Awaited<ReturnType<typeof getUserGroupsRequest>>,
  );
});

async function load(): Promise<GroupMembership[]> {
  const { result } = renderHook(() => useUserMemberships({ targetTabId: 1 }));
  await act(async () => {
    await result.current.loadMemberships(user);
  });
  const { memberships } = result.current;
  // `undefined` is "the read failed", which would make every assertion below
  // vacuous rather than failing it. Caught here so it fails loudly instead.
  if (!memberships) throw new Error('expected the membership load to succeed');
  return memberships;
}

describe('useUserMemberships when the rule inventory is unavailable', () => {
  it('reports memberships as unclassified rather than as exact manual adds', async () => {
    vi.mocked(loadOrgRules).mockRejectedValue(new Error('rate limited'));

    const [membership] = await load();

    // `DIRECT` + `exact` here would be a fact claim invented from a failed
    // fetch, and one the group view would contradict.
    expect(membership.membershipType).toBe('UNKNOWN');
    expect(membership.attribution).toBe('ambiguous');
    expect(membership.rules).toEqual([]);
  });

  it('does not bank the degraded answer, so the next load retries', async () => {
    vi.mocked(loadOrgRules).mockRejectedValue(new Error('rate limited'));

    await load();

    expect(peek(['userMemberships', user.id])).toBeNull();
  });

  it('still classifies normally when the org genuinely has no rules', async () => {
    // The distinction the fix rests on: an empty *successful* rules response is
    // an answer ("no rules exist"), not a failure, and must stay `exact`.
    vi.mocked(loadOrgRules).mockResolvedValue(orgRules([]));

    const [membership] = await load();

    expect(membership.membershipType).toBe('DIRECT');
    expect(membership.attribution).toBe('exact');
    expect(peek(['userMemberships', user.id])).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// The list the hook was already holding
// ---------------------------------------------------------------------------

describe('useUserMemberships hands the classifier the whole group list', () => {
  /** Two groups, which together are this user's complete membership set. */
  const twoGroups = {
    success: true,
    count: 2,
    data: [
      {
        group: { id: '00gFAKEeng', type: 'OKTA_GROUP', profile: { name: 'Engineering' } },
        membershipType: 'UNKNOWN',
        addedDate: undefined,
      },
      {
        group: { id: '00gFAKEcon', type: 'OKTA_GROUP', profile: { name: 'Contractors' } },
        membershipType: 'UNKNOWN',
        addedDate: undefined,
      },
    ],
  };

  const feedingRule = {
    id: '0prFAKEmember',
    name: 'Engineering by membership',
    status: 'ACTIVE',
    groupIds: ['00gFAKEeng'],
    conditionExpression: 'isMemberOfGroup("00gFAKEcon")',
  };

  it('proves an isMemberOf rule rather than deducing it', async () => {
    vi.mocked(getUserGroupsRequest).mockResolvedValue(
      twoGroups as unknown as Awaited<ReturnType<typeof getUserGroupsRequest>>,
    );
    vi.mocked(loadOrgRules).mockResolvedValue(orgRules([feedingRule as unknown as FormattedRule]));

    const memberships = await load();
    const engineering = memberships.find((m) => m.group.id === '00gFAKEeng');

    // `rawGroups` is the list the clause needs, and the one this hook just
    // fetched. Without it the rule comes back unevaluable and the sole surviving
    // candidate is labelled `inferred`.
    expect(engineering?.membershipType).toBe('RULE_BASED');
    expect(engineering?.attribution).toBe('exact');
    expect(engineering?.rules.map((r) => r.id)).toEqual(['0prFAKEmember']);
  });
});

// ---------------------------------------------------------------------------
// Okta's answers, recorded where every surface reads them
// ---------------------------------------------------------------------------

describe('recordOktaAnswers', () => {
  const NO_RULE = new Map([['00gFAKEeng', { state: 'no-rules' as const }]]);

  /** The hook with one loaded membership, plus the row a surface would ask about. */
  async function loaded() {
    vi.mocked(loadOrgRules).mockResolvedValue(orgRules([]));
    const { result } = renderHook(() => useUserMemberships({ targetTabId: 1 }));
    await act(async () => {
      await result.current.loadMemberships(user);
    });
    const asked = result.current.memberships;
    if (!asked) throw new Error('expected the membership load to succeed');
    return { result, asked };
  }

  it('writes the answer to the list and to the shared cache', async () => {
    const { result, asked } = await loaded();

    act(() => result.current.recordOktaAnswers(user.id, asked, NO_RULE));

    const answer = { source: 'okta', rules: [] };
    expect(result.current.memberships?.[0].provenance).toEqual(answer);
    expect(peek<GroupMembership[]>(['userMemberships', user.id])?.[0].provenance).toEqual(answer);
  });

  it('does not extend how long the cached list counts as fresh', async () => {
    vi.useFakeTimers();
    try {
      const { result, asked } = await loaded();
      vi.advanceTimersByTime(TTL_SHORT - 1000);
      act(() => result.current.recordOktaAnswers(user.id, asked, NO_RULE));

      expect(peekEntry(['userMemberships', user.id])?.isFresh).toBe(true);
      vi.advanceTimersByTime(1001);
      expect(peekEntry(['userMemberships', user.id])?.isFresh ?? false).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('leaves a list reloaded since the question alone', async () => {
    const { result, asked } = await loaded();
    await act(async () => {
      await result.current.loadMemberships(user, { force: true });
    });

    act(() => result.current.recordOktaAnswers(user.id, asked, NO_RULE));

    expect(result.current.memberships?.[0].provenance).toBeUndefined();
    expect(peek<GroupMembership[]>(['userMemberships', user.id])?.[0].provenance).toBeUndefined();
  });

  it('records nothing when Okta said nothing', async () => {
    const { result, asked } = await loaded();

    act(() =>
      result.current.recordOktaAnswers(
        user.id,
        asked,
        new Map([['00gFAKEeng', { state: 'unknown' as const }]]),
      ),
    );

    expect(result.current.memberships).toBe(asked);
  });
});
