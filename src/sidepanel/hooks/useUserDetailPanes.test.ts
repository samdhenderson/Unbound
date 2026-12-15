/**
 * @module sidepanel/hooks/useUserDetailPanes.test
 * @description The one apps read behind the header's profile source.
 *
 * Mocked at the `useOktaApi` facade, as `useUserApps.test` is.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { OktaUser } from '../../shared/types';

const api = vi.hoisted(() => ({
  getUserApps: vi.fn(),
  getUserProfileSchema: vi.fn(),
  getAppGroupAssignments: vi.fn(),
  runOperation: vi.fn(),
}));

vi.mock('./useOktaApi', () => ({ useOktaApi: () => api }));
vi.mock('./useWorkingSetEntry', () => ({ useWorkingSetEntry: vi.fn() }));
vi.mock('./useProfileDisplayConfig', () => ({
  useProfileDisplayConfig: () => ({ config: {}, update: vi.fn() }),
}));

import { useUserDetailPanes } from './useUserDetailPanes';
import { useUserApps } from './useUserApps';
import { resetEntityCache } from '../cache/entityCache';

const user = {
  id: '00uFAKE0000000000041',
  status: 'ACTIVE',
  profile: { login: 'a@example.com', email: 'a@example.com', firstName: 'A', lastName: 'B' },
} as unknown as OktaUser;

const rules = { status: 'unavailable' } as never;

describe('useUserDetailPanes apps read', () => {
  beforeEach(() => {
    resetEntityCache();
    vi.clearAllMocks();
    api.getUserProfileSchema.mockResolvedValue(null);
    api.getUserApps.mockResolvedValue({
      apps: [{ id: '0oaFAKE1', label: 'Workday', isProfileSource: true }],
      complete: true,
    });
  });

  it('reads once on the Groups pane and again for nothing when Apps or Profile opens', async () => {
    const { result } = renderHook(() => {
      const panes = useUserDetailPanes({
        user,
        targetTabId: 1,
        oktaOrigin: 'https://example.okta.com',
        memberships: [],
        rules,
      });
      // The Apps pane's loader, enabled only on its own pane, as the panes hook does.
      useUserApps(user.id, {
        targetTabId: 1,
        memberships: [],
        oktaOrigin: 'https://example.okta.com',
        enabled: panes.pane === 'apps',
      });
      return panes;
    });

    await waitFor(() => expect(result.current.mastering.profileSources?.size).toBe(1));
    expect(result.current.pane).toBe('groups');
    expect(api.getUserApps).toHaveBeenCalledTimes(1);

    act(() => result.current.setPane('apps'));
    await waitFor(() => expect(result.current.pane).toBe('apps'));
    act(() => result.current.setPane('profile'));
    await waitFor(() => expect(result.current.pane).toBe('profile'));
    expect(api.getUserApps).toHaveBeenCalledTimes(1);
  });
});
