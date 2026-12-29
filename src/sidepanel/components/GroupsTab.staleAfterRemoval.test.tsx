/**
 * @module sidepanel/components/GroupsTab.staleAfterRemoval.test
 * @description *Remove deprovisioned* run from the Groups tab against a stateful fake org whose
 * member list trails the removal: the header's count and the Members pane must not state the
 * old roster as current.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GroupsTab from './GroupsTab';
import { ProgressProvider } from '../contexts/ProgressContext';
import { withAddressBar } from '../../test/harness/addressBar';
import { resetEntityCache } from '../cache/entityCache';

type Row = Record<string, unknown> & { origin: string; id: string };

const { tables } = vi.hoisted(() => ({ tables: new Map<string, unknown[]>() }));
vi.mock('idb', () => ({
  openDB: vi.fn(async () => {
    const rows = (name: string) => (tables.get(name) ?? []) as Row[];
    return {
      get: async (name: string, key: string[]) =>
        rows(name).find((r) => r.origin === key[0] && (r.id ?? r.collection) === key[1]),
      put: async () => undefined,
      delete: async () => undefined,
      getAllFromIndex: async (name: string) => rows(name),
      getAllKeysFromIndex: async (name: string) => rows(name).map((r) => [r.origin, r.id]),
      transaction: () => ({
        store: { put: async () => undefined, delete: async () => undefined },
        done: Promise.resolve(),
      }),
    };
  }),
}));

const ORIGIN = 'https://example.okta.com';
const GROUP_ID = '00gFAKEgroup00001';
const user = (n: number, status: string) => ({
  id: `00uFAKE${n}`,
  status,
  profile: {
    login: `user${n}@example.com`,
    email: `user${n}@example.com`,
    firstName: 'User',
    lastName: `Number${n}`,
  },
});
const rawGroup = {
  id: GROUP_ID,
  type: 'OKTA_GROUP',
  profile: { name: 'Engineering', description: null },
  lastUpdated: '2026-01-01T00:00:00.000Z',
  created: '2026-01-01T00:00:00.000Z',
  _embedded: { stats: { usersCount: 3 } },
};

/** What Okta holds, and what its member list still answers. */
const org = { members: [] as ReturnType<typeof user>[], listed: null as unknown[] | null };

beforeEach(() => {
  resetEntityCache();
  org.members = [user(1, 'ACTIVE'), user(2, 'DEPROVISIONED'), user(3, 'DEPROVISIONED')];
  org.listed = null;
  tables.set('groups', [{ origin: ORIGIN, id: GROUP_ID, entity: rawGroup, syncedAt: 1 }]);
  tables.set('syncMeta', [
    {
      origin: ORIGIN,
      collection: 'groups',
      complete: true,
      lastFullWalkAt: Date.now(),
      lastDeltaAt: null,
      watermark: null,
      itemCount: 1,
      cursor: null,
      walkStartedAt: null,
      deltaSupported: null,
    },
  ]);
  const sendMessage = vi.fn(async (msg: { endpoint?: string; method?: string }) => {
    const path = msg.endpoint ?? '';
    const removed = /\/groups\/[^/]+\/users\/([^/?]+)$/.exec(path);
    if (msg.method === 'DELETE' && removed) {
      org.listed ??= [...org.members];
      org.members = org.members.filter((m) => m.id !== removed[1]);
      return { success: true, status: 204, data: null };
    }
    if (path.startsWith(`/api/v1/groups/${GROUP_ID}/users`))
      return { success: true, status: 200, data: org.listed ?? org.members };
    if (path.startsWith(`/api/v1/groups/${GROUP_ID}`) && !path.slice(30).includes('/'))
      return { success: true, status: 200, data: rawGroup };
    if (path.startsWith('/api/v1/users/me'))
      return { success: true, status: 200, data: user(9, 'ACTIVE') };
    return { success: true, status: 200, data: [] };
  });
  vi.stubGlobal('chrome', {
    runtime: {
      sendMessage,
      getURL: (p: string) => p,
      onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
    },
    tabs: { sendMessage: vi.fn(), get: vi.fn() },
    storage: {
      local: {
        get: vi.fn((_k: unknown, cb?: (r: object) => void) => (cb ? cb({}) : Promise.resolve({}))),
        set: vi.fn(async () => undefined),
        remove: vi.fn(),
      },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

describe('Remove deprovisioned, against a member list that trails it', () => {
  it('states no old count, says the list is behind, and shows the new roster once it catches up', async () => {
    const uev = userEvent.setup();
    render(
      <ProgressProvider>
        {withAddressBar('groups', <GroupsTab targetTabId={1} oktaOrigin={ORIGIN} />)}
      </ProgressProvider>,
    );
    await act(async () => {});
    await uev.click(await screen.findByRole('button', { name: 'View group details' }));
    // The summary sits beside the header's visually hidden heading.
    const header = () =>
      screen.getByRole('heading', { level: 1, name: 'Engineering' }).parentElement?.textContent;
    await waitFor(() => expect(header()).toMatch(/3\s*members/));
    await screen.findByText('User Number3');

    await uev.click(screen.getByRole('button', { name: /More/ }));
    await uev.click(await screen.findByRole('button', { name: /Remove .*deprovisioned/i }));
    const dialog = await screen.findByRole('dialog');
    await uev.click(await within(dialog).findByRole('button', { name: 'Remove 2 members' }));

    expect(
      await screen.findByText(/Okta’s member list still showed 2 removed members\./),
    ).toBeInTheDocument();
    expect(header()).toContain('Okta group');
    expect(header()).not.toMatch(/member/);

    org.listed = null;
    await waitFor(() => expect(header()).toMatch(/1\s*member/), {
      timeout: 4_000,
    });
    expect(screen.queryByText('User Number3')).not.toBeInTheDocument();
    expect(screen.queryByText(/member list still showed/)).not.toBeInTheDocument();
  }, 15_000);
});
