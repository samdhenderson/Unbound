/**
 * `usePinnedUserCheck`: the builder's test user defaults to the user open in the Okta tab, a
 * pick replaces that default, nothing is read until Check, and a read for one user is never
 * shown under another's name. The read is mocked at the `useOktaApi` facade; obviously fake
 * ids and addresses only.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { OktaUser, UserInfo } from '../../../../../shared/types';

const api = vi.hoisted(() => ({
  makeApiRequest: vi.fn(),
  loadQualificationSubject: vi.fn(),
}));

vi.mock('../../../../hooks/useOktaApi', () => ({
  useOktaApi: () => api,
}));

import { usePinnedUserCheck } from './usePinnedUserCheck';

const person = (id: string, firstName: string): OktaUser => ({
  id,
  status: 'ACTIVE',
  profile: {
    login: `${firstName.toLowerCase()}@example.com`,
    email: `${firstName.toLowerCase()}@example.com`,
    firstName,
    lastName: 'Example',
    department: 'Engineering',
  },
});

const ada = person('00uFAKEPINNED01', 'Ada');
const grace = person('00uFAKEPINNED02', 'Grace');
const pageUser: UserInfo = { userId: ada.id, userName: 'Ada Example' };

type Options = Parameters<typeof usePinnedUserCheck>[0];
const setup = (over: Partial<Options> = {}) =>
  renderHook((props: Partial<Options>) =>
    usePinnedUserCheck({
      pageUser,
      targetTabId: 1,
      source: 'user.department == "Engineering"',
      rule: null,
      ...over,
      ...props,
    }),
  );

beforeEach(() => {
  api.loadQualificationSubject.mockReset();
  api.loadQualificationSubject.mockImplementation(async (userId: string) => ({
    ok: true,
    user: userId === grace.id ? grace : ada,
    groups: [],
  }));
});

describe('usePinnedUserCheck', () => {
  it('omits the block with no Okta tab', () => {
    expect(setup({ targetTabId: null }).result.current.view).toBeNull();
  });

  it('defaults to the user open in the Okta tab and reads nothing until Check', async () => {
    const { result } = setup();
    expect(result.current.view?.chosen).toEqual({ userId: ada.id, name: 'Ada Example' });
    expect(api.loadQualificationSubject).not.toHaveBeenCalled();

    await act(async () => result.current.check?.());
    expect(api.loadQualificationSubject).toHaveBeenCalledWith(ada.id);
    expect(result.current.view?.verdict?.condition.outcome).toBe('match');
  });

  it('offers a choice with no user open in the Okta tab, and no Check until one is made', () => {
    const { result } = setup({ pageUser: null });
    expect(result.current.view?.chosen).toBeNull();
    expect(result.current.check).toBeUndefined();
  });

  it('a pick replaces the default and withholds the read made for the previous user', async () => {
    const { result } = setup();
    await act(async () => result.current.check?.());
    expect(result.current.view?.subject.status).toBe('loaded');

    act(() => result.current.picker.pick(grace));
    expect(result.current.view?.chosen).toEqual({ userId: grace.id, name: 'Grace Example' });
    expect(result.current.view?.subject.status).toBe('idle');
    expect(result.current.view?.verdict).toBeNull();

    await act(async () => result.current.check?.());
    expect(api.loadQualificationSubject).toHaveBeenLastCalledWith(grace.id);
    expect(result.current.view?.subject).toMatchObject({ status: 'loaded', userId: grace.id });
  });

  it('follows the Okta tab while nothing is picked, without showing the old read', async () => {
    const { result, rerender } = setup();
    await act(async () => result.current.check?.());
    rerender({ pageUser: { userId: grace.id, userName: 'Grace Example' } });
    expect(result.current.view?.chosen?.userId).toBe(grace.id);
    expect(result.current.view?.verdict).toBeNull();
    expect(api.loadQualificationSubject).toHaveBeenCalledTimes(1);
  });
});
