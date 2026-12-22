/**
 * @module sidepanel/hooks/useUserDetailPanes.userSwitch.test
 * @description The profile-source read is only ever this user's: on the render where the user
 * changes, the previous user's cached apps must not reach `mastering` or `profileSourceRead`.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { OktaUser } from '../../shared/types';
import { resetEntityCache, setEntry } from '../cache/entityCache';
import { cacheKeys } from '../cache/keys';
import type { UserAppsResult } from './useOktaApi/userOperations';

vi.mock('./useOktaApi', () => ({
  useOktaApi: () => ({
    getUserProfileSchema: vi.fn(() => new Promise(() => {})),
    getUserApps: vi.fn(() => new Promise(() => {})),
  }),
}));
vi.mock('./useUserApps', () => ({
  useUserApps: () => ({
    apps: [],
    isLoading: false,
    complete: true,
    appsByGroupId: {},
    hasLoaded: false,
  }),
}));
vi.mock('./useProfileDisplayConfig', () => ({
  useProfileDisplayConfig: () => ({ config: {}, update: vi.fn() }),
}));
vi.mock('./useWorkingSetEntry', () => ({ useWorkingSetEntry: () => undefined }));

import { useUserDetailPanes, type UseUserDetailPanesReturn } from './useUserDetailPanes';

const USER_A = {
  id: '00uFAKEA',
  status: 'ACTIVE',
  profile: { login: 'a@example.com' },
} as OktaUser;
const USER_B = {
  id: '00uFAKEB',
  status: 'ACTIVE',
  profile: { login: 'b@example.com' },
} as OktaUser;

const appsOf = (apps: UserAppsResult['apps']): UserAppsResult => ({ apps, complete: true });

beforeEach(() => {
  resetEntityCache();
  setEntry(
    cacheKeys.userApps(USER_A.id),
    appsOf([{ id: '0oaFAKE1', label: 'Workday', isProfileSource: true }]),
  );
  setEntry(cacheKeys.userApps(USER_B.id), appsOf([]));
});

describe('useUserDetailPanes profile-source read', () => {
  it('never hands the next user the previous user’s profile sources', () => {
    const seen: { userId: string | undefined; result: UseUserDetailPanesReturn }[] = [];
    const hook = renderHook(
      ({ user }: { user: OktaUser }) => {
        const result = useUserDetailPanes({
          user,
          targetTabId: 1,
          oktaOrigin: 'https://example.okta.com',
          memberships: undefined,
          rules: { status: 'unresolved' },
        });
        seen.push({ userId: user.id, result });
        return result;
      },
      { initialProps: { user: USER_A } },
    );

    expect(hook.result.current.mastering.profileSources?.get('0oaFAKE1')).toBe('Workday');
    expect(hook.result.current.profileSourceRead).toBe('loaded');

    hook.rerender({ user: USER_B });

    const asB = seen.filter((entry) => entry.userId === USER_B.id);
    expect(asB.length).toBeGreaterThan(0);
    for (const { result } of asB) {
      expect(result.mastering.profileSources?.has('0oaFAKE1') ?? false).toBe(false);
      expect(['pending', 'loaded']).toContain(result.profileSourceRead);
    }
    expect(hook.result.current.mastering.profileSources?.size).toBe(0);
    expect(hook.result.current.profileSourceRead).toBe('loaded');
  });
});
