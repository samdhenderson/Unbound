/**
 * @module sidepanel/components/groups/detail/rosterAfterRemoval.test
 * @description The roster re-read after a removal, against an Okta member list that answers
 * with the pre-removal roster for a while after the DELETE succeeded.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { GroupSummary, OktaUser } from '../../../../shared/types';
import { invalidate, peek, resetEntityCache } from '../../../cache/entityCache';
import {
  recordMemberMove,
  REMOVAL_CHECK_MS,
  shownMemberCount,
} from '../../../cache/groupRosterFacts';
import { cacheKeys } from '../../../cache/keys';

const api = vi.hoisted(() => ({ getGroupRulesForGroup: vi.fn(), getAllGroupMembers: vi.fn() }));
vi.mock('../../../hooks/useOktaApi', () => ({ useOktaApi: () => api }));

import { useGroupSource } from '../../../hooks/useGroupSource';
import { useShownMemberCount } from '../../../hooks/useShownMemberCount';
import { useGroupMembersSection } from './useGroupMembersSection';

const GROUP = {
  id: '00gFAKEgroup00001',
  name: 'Engineering',
  type: 'OKTA_GROUP',
  memberCount: 3,
} as GroupSummary;
const member = (id: string) =>
  ({ id, status: 'ACTIVE', profile: { login: `${id}@example.com` } }) as OktaUser;
const BEFORE = [member('00uFAKE1'), member('00uFAKE2'), member('00uFAKE3')];
const AFTER = BEFORE.slice(0, 2);
const REMOVED = '00uFAKE3';

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  resetEntityCache();
  api.getGroupRulesForGroup.mockResolvedValue([]);
  api.getAllGroupMembers.mockResolvedValue(BEFORE);
});
afterEach(() => vi.useRealTimers());

/** The page's hooks over one group, its roster loaded. */
async function openPage() {
  const page = renderHook(
    ({ isActive }) => {
      const source = useGroupSource(1, isActive);
      const section = useGroupMembersSection(
        GROUP,
        { removeUserFromGroup: vi.fn() },
        source.memberStatus,
        source.resummarize,
      );
      return { source, section, count: useShownMemberCount(GROUP) };
    },
    { initialProps: { isActive: true } },
  );
  act(() => page.result.current.source.open(GROUP));
  act(() => page.result.current.source.analyzeMembers());
  await advance(0);
  expect(page.result.current.section.members).toHaveLength(3);
  api.getAllGroupMembers.mockClear();
  return page;
}

/** What a confirmed DELETE and then the run's `onDone` do. */
async function confirmRemoval({ result }: Awaited<ReturnType<typeof openPage>>) {
  act(() => {
    invalidate(cacheKeys.groupMembers(GROUP.id));
    recordMemberMove(GROUP.id, REMOVED, 'removed');
    result.current.source.analyzeMembers();
  });
  await advance(0);
}

describe('the roster after a removal Okta confirmed', () => {
  it('does not present the pre-removal list as the current roster', async () => {
    const page = await openPage();
    await confirmRemoval(page);

    expect(page.result.current.section.members).toBeNull();
    expect(page.result.current.source.provisionalRoster).toEqual({
      kind: 'behind',
      members: BEFORE,
      stillListed: 1,
      readAt: Date.now(),
      rereading: true,
    });
    expect(page.result.current.count).toBeNull();
    // Nothing else (an export, a comparison) is served the old list either.
    expect(peek(cacheKeys.groupMembers(GROUP.id))).toBeNull();
  });

  it('reads again until the list has caught up, then shows it with its count', async () => {
    const page = await openPage();
    await confirmRemoval(page);
    await advance(2_000);
    expect(api.getAllGroupMembers).toHaveBeenCalledTimes(2);

    api.getAllGroupMembers.mockResolvedValue(AFTER);
    await advance(4_000);

    expect(page.result.current.section.members).toEqual(AFTER);
    expect(page.result.current.source.provisionalRoster).toBeNull();
    expect(page.result.current.count).toBe(2);
    await advance(60_000);
    expect(api.getAllGroupMembers).toHaveBeenCalledTimes(3);
  });

  it('stops after three more reads and says so, and a later read recovers', async () => {
    const page = await openPage();
    await confirmRemoval(page);
    await advance(60_000);

    expect(api.getAllGroupMembers).toHaveBeenCalledTimes(4);
    expect(page.result.current.source.memberStatus).toBe('idle');
    expect(page.result.current.source.provisionalRoster).toMatchObject({
      kind: 'behind',
      rereading: false,
    });
    expect(page.result.current.count).toBeNull();

    api.getAllGroupMembers.mockResolvedValue(AFTER);
    act(() => page.result.current.source.analyzeMembers());
    // Still said while the read runs, never shown as an ordinary older roster.
    expect(page.result.current.source.provisionalRoster).toMatchObject({
      kind: 'behind',
      rereading: true,
    });
    await advance(0);
    expect(page.result.current.section.members).toEqual(AFTER);
    expect(page.result.current.count).toBe(2);
  });

  it('stops reading when the rules read fails', async () => {
    const page = await openPage();
    api.getGroupRulesForGroup.mockRejectedValue(new Error('rules'));
    await confirmRemoval(page);
    expect(page.result.current.source.memberStatus).toBe('error');
    await advance(60_000);
    expect(api.getAllGroupMembers).toHaveBeenCalledTimes(1);
    expect(page.result.current.source.provisionalRoster).toBeNull();
  });

  it('shows the current list and count at once when Okta has caught up', async () => {
    const page = await openPage();
    api.getAllGroupMembers.mockResolvedValue(AFTER);
    await confirmRemoval(page);

    expect(page.result.current.section.members).toEqual(AFTER);
    expect(page.result.current.count).toBe(2);
    expect(api.getAllGroupMembers).toHaveBeenCalledTimes(1);
  });

  it('does not re-read a roster over the auto-load cap on its own', async () => {
    const page = await openPage();
    const large = Array.from({ length: 1_001 }, (_, i) => member(`00uFAKE${i}`));
    api.getAllGroupMembers.mockResolvedValue(large);
    await confirmRemoval(page);
    await advance(60_000);

    expect(api.getAllGroupMembers).toHaveBeenCalledTimes(1);
    expect(page.result.current.source.provisionalRoster).toMatchObject({ rereading: false });
  });

  it('stops reading when the page is hidden or closed', async () => {
    const hidden = await openPage();
    await confirmRemoval(hidden);
    hidden.rerender({ isActive: false });
    await advance(60_000);
    expect(api.getAllGroupMembers).toHaveBeenCalledTimes(1);
    expect(hidden.result.current.source.provisionalRoster).toMatchObject({ rereading: false });
    hidden.unmount();

    resetEntityCache();
    const closed = await openPage();
    await confirmRemoval(closed);
    closed.unmount();
    await advance(60_000);
    expect(api.getAllGroupMembers).toHaveBeenCalledTimes(1);
  });

  it('a Refresh during a wait takes over, leaving one series of reads', async () => {
    const page = await openPage();
    await confirmRemoval(page);
    act(() => page.result.current.source.analyzeMembers());
    await advance(60_000);
    // One read before the Refresh, then its own four.
    expect(api.getAllGroupMembers).toHaveBeenCalledTimes(5);
  });

  it('accepts a member who was added back, and any list once the check has lapsed', async () => {
    const page = await openPage();
    await confirmRemoval(page);
    recordMemberMove(GROUP.id, REMOVED, 'added');
    await advance(2_000);
    expect(page.result.current.section.members).toEqual(BEFORE);
    expect(page.result.current.count).toBe(3);

    await confirmRemoval(page);
    await advance(REMOVAL_CHECK_MS + 1_000);
    act(() => page.result.current.source.analyzeMembers());
    await advance(0);
    expect(page.result.current.section.members).toEqual(BEFORE);
  });
});

describe('shownMemberCount', () => {
  it('prefers the panel’s own count until a full walk well after it', () => {
    const own = { count: 2, at: 1_000_000 };
    expect(shownMemberCount(3, null, null)).toBe(3);
    expect(shownMemberCount(3, own, null)).toBe(2);
    expect(shownMemberCount(3, own, own.at + 1_000)).toBe(2);
    expect(shownMemberCount(3, own, own.at + 600_000)).toBe(3);
    expect(shownMemberCount(3, { count: null, at: own.at }, own.at + 1_000)).toBeNull();
  });
});
