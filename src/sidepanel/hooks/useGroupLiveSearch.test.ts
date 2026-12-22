/**
 * @module sidepanel/hooks/useGroupLiveSearch.test
 * @description A live-search hit states where an app group comes from, as a walk row does.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const api = vi.hoisted(() => ({ makeApiRequest: vi.fn() }));
const snapshot = vi.hoisted(() => ({ useOrgSnapshot: vi.fn() }));

vi.mock('./useOktaApi', () => ({ useOktaApi: () => api }));
vi.mock('../cache/useOrgSnapshot', () => snapshot);

import { useGroupLiveSearch } from './useGroupLiveSearch';

const DN = 'CN=Engineering-EU,OU=Groups,DC=corp,DC=example,DC=com';

const appGroupHit = {
  id: '00gFAKEad',
  type: 'APP_GROUP',
  profile: { name: 'Engineering-EU', dn: DN },
  source: { id: '0oaFAKEad' },
  _links: { apps: { href: 'https://example.okta.com/api/v1/apps/0oaFAKEad' } },
  _embedded: { stats: { usersCount: 3 } },
};

// Stable, as the hook requires: an inline setter re-fires the search every render.
const setError = vi.fn();

const search = (oktaOrigin?: string) =>
  renderHook(() =>
    useGroupLiveSearch({ targetTabId: 1, oktaOrigin, searchMode: 'live', setError }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  api.makeApiRequest.mockResolvedValue({ success: true, data: [appGroupHit] });
  snapshot.useOrgSnapshot.mockReturnValue({
    rows: [{ id: '0oaFAKEad', label: 'Corp AD', name: 'active_directory' }],
  });
});

describe('useGroupLiveSearch', () => {
  it("keeps an app group hit's source and directory fields, and names the source from the stored apps", async () => {
    const { result } = search('https://example.okta.com');
    act(() => result.current.setLiveSearchQuery('eng'));

    await waitFor(() => expect(result.current.liveSearchResults).toHaveLength(1));
    expect(result.current.liveSearchResults[0]).toMatchObject({
      sourceAppId: '0oaFAKEad',
      sourceAppName: 'Corp AD',
      directory: { dn: DN },
    });
    // The inventory is read, never synced, from a search.
    expect(snapshot.useOrgSnapshot).toHaveBeenCalledWith('apps', 'https://example.okta.com', 1, {
      enabled: false,
    });
    expect(api.makeApiRequest).toHaveBeenCalledTimes(1);
  });

  it('carries the source id alone when the inventory cannot name it', async () => {
    snapshot.useOrgSnapshot.mockReturnValue({ rows: [] });
    const { result } = search();
    act(() => result.current.setLiveSearchQuery('eng'));

    await waitFor(() => expect(result.current.liveSearchResults).toHaveLength(1));
    expect(result.current.liveSearchResults[0].sourceAppId).toBe('0oaFAKEad');
    expect(result.current.liveSearchResults[0].sourceAppName).toBeUndefined();
  });
});
