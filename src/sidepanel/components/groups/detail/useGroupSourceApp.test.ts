/**
 * @module sidepanel/components/groups/detail/useGroupSourceApp.test
 * @description When the group page reads an app group by id, and what it states meanwhile.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useGroupSourceApp } from './useGroupSourceApp';
import { resetEntityCache } from '../../../cache/entityCache';
import type { GroupSummary } from '../../../../shared/types';

const DN = 'CN=Engineering-EU,OU=Groups,DC=corp,DC=example,DC=com';

const group = (overrides: Partial<GroupSummary> = {}): GroupSummary => ({
  id: '00gFAKEgroup0000001',
  name: 'Engineering-EU',
  type: 'APP_GROUP',
  memberCount: 214,
  hasRules: false,
  ruleCount: 0,
  ...overrides,
});

const render = (
  props: Partial<Parameters<typeof useGroupSourceApp>[0]> & { group: GroupSummary },
) =>
  renderHook((p: Parameters<typeof useGroupSourceApp>[0]) => useGroupSourceApp(p), {
    initialProps: {
      getGroupById: vi.fn(),
      targetTabId: 1,
      isActive: true,
      ...props,
    },
  });

beforeEach(() => resetEntityCache());

describe('useGroupSourceApp', () => {
  it('states no source for a group Okta owns, and reads nothing', () => {
    const getGroupById = vi.fn();
    const { result } = render({ group: group({ type: 'OKTA_GROUP' }), getGroupById });
    expect(result.current).toBeNull();
    expect(getGroupById).not.toHaveBeenCalled();
  });

  it('answers a walked app group from its summary, with no read', () => {
    const getGroupById = vi.fn();
    const { result } = render({
      group: group({ sourceAppId: '0oaFAKEad', sourceAppName: 'Corp AD', directory: { dn: DN } }),
      getGroupById,
    });
    expect(result.current).toEqual({
      appId: '0oaFAKEad',
      appName: 'Corp AD',
      directory: { state: 'read', fields: { dn: DN } },
    });
    expect(getGroupById).not.toHaveBeenCalled();
  });

  it('holds a live-search group as loading while the tab is hidden, then reads it once', async () => {
    const getGroupById = vi
      .fn()
      .mockResolvedValue({ sourceAppId: '0oaFAKEad', directory: { dn: DN } });
    const { result, rerender } = render({ group: group(), getGroupById, isActive: false });
    expect(result.current?.directory).toEqual({ state: 'loading' });
    expect(getGroupById).not.toHaveBeenCalled();

    rerender({ group: group(), getGroupById, targetTabId: 1, isActive: true });
    await waitFor(() =>
      expect(result.current?.directory).toEqual({ state: 'read', fields: { dn: DN } }),
    );
    expect(result.current?.appId).toBe('0oaFAKEad');
    expect(getGroupById).toHaveBeenCalledTimes(1);
  });

  it('says the fields were not read when the read fails, rather than implying none', async () => {
    const getGroupById = vi.fn().mockResolvedValue(null);
    const { result } = render({ group: group(), getGroupById });
    await waitFor(() => expect(result.current?.directory).toEqual({ state: 'unread' }));
  });

  it('reads nothing without a connected tab, and says so', () => {
    const getGroupById = vi.fn();
    const { result } = render({ group: group(), getGroupById, targetTabId: null });
    expect(result.current?.directory).toEqual({ state: 'unread' });
    expect(getGroupById).not.toHaveBeenCalled();
  });
});
