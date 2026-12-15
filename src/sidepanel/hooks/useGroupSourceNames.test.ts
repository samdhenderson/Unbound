/**
 * @module sidepanel/hooks/useGroupSourceNames.test
 * @description Which imported groups the snapshot can name a source app for, and from where.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { orgSnapshotStore } from '../../shared/snapshot/orgSnapshotStore';
import { loadCachedGroupSources } from './useGroupSourceNames';

vi.mock('../../shared/snapshot/orgSnapshotStore', () => ({
  orgSnapshotStore: { getCollection: vi.fn() },
}));

const ORIGIN = 'https://example.okta.com';

/** Serves one row list per collection. */
function serve(collections: Record<string, unknown[]>) {
  vi.mocked(orgSnapshotStore.getCollection).mockImplementation(async (collection: string) => {
    return (collections[collection] ?? []) as never[];
  });
}

describe('loadCachedGroupSources', () => {
  beforeEach(() => vi.mocked(orgSnapshotStore.getCollection).mockReset());

  it('names an imported group from its own source name first', async () => {
    serve({
      groups: [
        {
          id: '00gFAKEgroup0001',
          type: 'APP_GROUP',
          profile: { name: 'Engineering-EU' },
          source: { id: '0oaFAKEapp000001', name: 'Corp AD' },
        },
      ],
      apps: [{ id: '0oaFAKEapp000001', label: 'Inventory label' }],
    });

    const sources = await loadCachedGroupSources(ORIGIN);
    expect(sources.get('00gFAKEgroup0001')).toBe('Corp AD');
  });

  it('falls back to the app inventory label when the group carries only the app id', async () => {
    serve({
      groups: [
        {
          id: '00gFAKEgroup0002',
          type: 'APP_GROUP',
          profile: { name: 'Finance-Approvers' },
          _links: { apps: { href: 'https://example.okta.com/api/v1/apps/0oaFAKEapp000002' } },
        },
      ],
      apps: [{ id: '0oaFAKEapp000002', label: 'Workday' }],
    });

    const sources = await loadCachedGroupSources(ORIGIN);
    expect(sources.get('00gFAKEgroup0002')).toBe('Workday');
  });

  it('has no entry for an Okta group or an imported group nothing names', async () => {
    serve({
      groups: [
        { id: '00gFAKEgroup0003', type: 'OKTA_GROUP', profile: { name: 'Design-Guild' } },
        {
          id: '00gFAKEgroup0004',
          type: 'APP_GROUP',
          profile: { name: 'EU-Benefits' },
          source: { id: '0oaFAKEapp000009' },
        },
      ],
      apps: [],
    });

    const sources = await loadCachedGroupSources(ORIGIN);
    expect(sources.size).toBe(0);
  });

  it('reads nothing without an origin', async () => {
    const sources = await loadCachedGroupSources(null);
    expect(sources.size).toBe(0);
    expect(orgSnapshotStore.getCollection).not.toHaveBeenCalled();
  });
});
