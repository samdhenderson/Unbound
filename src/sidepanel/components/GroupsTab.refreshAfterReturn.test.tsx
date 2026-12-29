/**
 * @module sidepanel/components/GroupsTab.refreshAfterReturn.test
 * @description A group opened while empty and filled by a rule elsewhere. Refresh, pressed after
 * leaving the Groups tab and coming back, must re-read the group on screen, and the header's
 * count must agree with the Members pane beside it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GroupsTab from './GroupsTab';
import { ProgressProvider } from '../contexts/ProgressContext';
import { withAddressBar } from '../../test/harness/addressBar';
import { resetEntityCache } from '../cache/entityCache';
import { refreshSnapshot } from '../cache/snapshotReader';
import { useAppRefresh } from '../hooks/useRefreshSubject';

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
const rawGroup = (usersCount: number) => ({
  id: GROUP_ID,
  type: 'OKTA_GROUP',
  profile: { name: 'Engineering', description: null },
  lastUpdated: '2026-01-01T00:00:00.000Z',
  created: '2026-01-01T00:00:00.000Z',
  _embedded: { stats: { usersCount } },
});

/** What Okta holds. */
const org = { members: [] as ReturnType<typeof user>[] };

/** The org snapshot's groups, as a full walk finished at `walkedAt` left them. */
function seedSnapshot(usersCount: number, walkedAt: number) {
  tables.set('groups', [
    { origin: ORIGIN, id: GROUP_ID, entity: rawGroup(usersCount), syncedAt: walkedAt },
  ]);
  tables.set('syncMeta', [
    {
      origin: ORIGIN,
      collection: 'groups',
      complete: true,
      lastFullWalkAt: walkedAt,
      lastDeltaAt: null,
      watermark: null,
      itemCount: 1,
      cursor: null,
      walkStartedAt: null,
      deltaSupported: null,
    },
  ]);
}

beforeEach(() => {
  resetEntityCache();
  org.members = [];
  seedSnapshot(0, Date.now());
  const sendMessage = vi.fn(async (msg: { endpoint?: string }) => {
    const path = msg.endpoint ?? '';
    if (path.startsWith(`/api/v1/groups/${GROUP_ID}/users`))
      return { success: true, status: 200, data: org.members };
    if (path.startsWith(`/api/v1/groups/${GROUP_ID}`) && !path.slice(30).includes('/'))
      return { success: true, status: 200, data: rawGroup(0) };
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

/** The panel top's one Refresh button, beside the tab it acts on. */
const Panel = ({ isActive }: { isActive: boolean }) => {
  const { subjectName, refresh } = useAppRefresh(() => undefined);
  return (
    <ProgressProvider>
      <button onClick={refresh}>{`Refresh ${subjectName ?? 'nothing'}`}</button>
      {withAddressBar(
        'groups',
        <GroupsTab targetTabId={1} oktaOrigin={ORIGIN} isActive={isActive} />,
      )}
    </ProgressProvider>
  );
};

const header = () =>
  screen.getByRole('heading', { level: 1, name: 'Engineering' }).parentElement?.textContent;

async function openEmptyGroup() {
  const uev = userEvent.setup();
  const view = render(<Panel isActive />);
  await act(async () => {});
  await uev.click(await screen.findByRole('button', { name: 'View group details' }));
  await screen.findByText('No members');
  await waitFor(() => expect(header()).toMatch(/0\s*members/));
  return { uev, view };
}

describe('a group opened while empty, then filled by a rule', () => {
  it('Refresh re-reads the group after a visit to another tab', async () => {
    const { uev, view } = await openEmptyGroup();

    view.rerender(<Panel isActive={false} />);
    org.members = [user(1, 'ACTIVE'), user(2, 'ACTIVE'), user(3, 'ACTIVE')];
    view.rerender(<Panel isActive />);
    await uev.click(screen.getByRole('button', { name: /^Refresh/ }));

    expect(await screen.findByText('User Number3')).toBeInTheDocument();
    expect(screen.queryByText('No members')).not.toBeInTheDocument();
    await waitFor(() => expect(header()).toMatch(/3\s*members/));
  });

  it('keeps the count and the list together when the org is walked again meanwhile', async () => {
    const { uev } = await openEmptyGroup();

    org.members = [user(1, 'ACTIVE'), user(2, 'ACTIVE'), user(3, 'ACTIVE')];
    seedSnapshot(3, Date.now() + 10 * 60 * 1000);
    await act(() => refreshSnapshot('groups', ORIGIN));
    expect(screen.getByText('No members')).toBeInTheDocument();
    expect(header()).toMatch(/0\s*members/);

    await uev.click(screen.getByRole('button', { name: 'Refresh Engineering' }));
    expect(await screen.findByText('User Number3')).toBeInTheDocument();
    await waitFor(() => expect(header()).toMatch(/3\s*members/));
  });
});
