/**
 * Compare settles both users' open membership sources with Okta: the baseline's
 * through its host, the compared user's here, recorded on the list it renders.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { GroupMembership, OktaUser } from '../../shared/types';

const mocks = vi.hoisted(() => ({
  comparedGroups: [] as unknown[],
  recordOktaAnswers: vi.fn(),
  getMembershipRuleProofs: vi.fn(),
}));

vi.mock('./useUserSearch', () => ({
  useUserSearch: () => ({
    searchQuery: '',
    setSearchQuery: vi.fn(),
    searchResults: [],
    isSearching: false,
    clearSearch: vi.fn(),
  }),
}));
vi.mock('./useUserMemberships', () => ({
  useUserMemberships: () => ({
    memberships: mocks.comparedGroups,
    isLoading: false,
    error: null,
    rules: { status: 'unresolved' },
    loadMemberships: vi.fn(async () => undefined),
    clearMemberships: vi.fn(),
    recordOktaAnswers: mocks.recordOktaAnswers,
  }),
}));
vi.mock('./useComparisonApps', () => ({
  useComparisonApps: () => ({
    contextApps: [],
    comparedApps: [],
    isLoadingApps: false,
    appsLoaded: true,
    appsIncomplete: false,
    resetApps: vi.fn(),
  }),
}));
vi.mock('./useOktaApi', () => {
  const api = {
    getUserProfileSchema: vi.fn(async () => null),
    getUserRaw: vi.fn(async () => null),
    getMembershipRuleProofs: mocks.getMembershipRuleProofs,
  };
  return { useOktaApi: () => api };
});
vi.mock('../cache/useEntityQuery', () => ({
  useEntityQuery: () => ({ data: null, isLoading: false, error: null, refetch: vi.fn() }),
}));
vi.mock('./useGroupNameResolver', () => ({
  useGroupNameResolver: () => ({ resolveGroupName: () => undefined, request: vi.fn() }),
}));
vi.mock('./useComparisonProfileEdit', () => ({
  useComparisonProfileEdit: () => ({ context: null, compared: null, pending: null }),
}));

import { useUserComparison } from './useUserComparison';

const person = (id: string, firstName: string): OktaUser => ({
  id,
  status: 'ACTIVE',
  profile: {
    login: `${firstName}@example.com`,
    email: `${firstName}@example.com`,
    firstName,
    lastName: 'Fake',
  },
});

const open = (id: string): GroupMembership => ({
  group: { id, type: 'OKTA_GROUP', profile: { name: id } },
  membershipType: 'RULE_BASED',
  attribution: 'ambiguous',
  rules: [],
});

const contextUser = person('00uFAKE0001', 'Alice');
const comparedUser = person('00uFAKE0002', 'Bob');

beforeEach(() => vi.clearAllMocks());

describe('useUserComparison asks Okta about both users', () => {
  it('asks about each side and records the compared user’s answers', async () => {
    const compared = [open('00gFAKEcompared')];
    mocks.comparedGroups = compared;
    const answers = new Map([['00gFAKEcompared', { state: 'no-rules' }]]);
    mocks.getMembershipRuleProofs.mockResolvedValue(answers);
    const onProveContextSources = vi
      .fn()
      .mockResolvedValue(new Map([['00gFAKEcontext', { state: 'no-rules' }]]));
    const options = {
      isActive: true,
      contextUser,
      contextGroups: [open('00gFAKEcontext')],
      targetTabId: 1,
      oktaOrigin: 'https://example.okta.com',
      onGroupsChanged: vi.fn(),
      onProveContextSources,
    };
    const { result } = renderHook(() => useUserComparison(options));

    // Nobody to compare against yet, so nothing is spent.
    expect(onProveContextSources).not.toHaveBeenCalled();
    expect(mocks.getMembershipRuleProofs).not.toHaveBeenCalled();

    act(() => result.current.selectUser(comparedUser));

    await waitFor(() => expect(onProveContextSources).toHaveBeenCalledWith(['00gFAKEcontext']));
    await waitFor(() =>
      expect(mocks.getMembershipRuleProofs).toHaveBeenCalledWith('00uFAKE0002', [
        '00gFAKEcompared',
      ]),
    );
    await waitFor(() =>
      expect(mocks.recordOktaAnswers).toHaveBeenCalledWith('00uFAKE0002', compared, answers),
    );
  });
});
