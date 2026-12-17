/**
 * `useGroupUserCheck` — composition only. The subject load is mocked at the
 * `useOktaApi` facade; the picker's search is never exercised. What these pin:
 * a pick reads nothing until Check, a subject with rules still loading is pending, a failed rules load is
 * `inventory-unavailable`, a loaded pair is a verdict, and a group change
 * retracts the subject.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { FormattedRule, GroupSummary, OktaUser } from '../../shared/types';

const api = vi.hoisted(() => ({
  makeApiRequest: vi.fn(),
  loadQualificationSubject: vi.fn(),
}));

vi.mock('./useOktaApi', () => ({
  useOktaApi: () => api,
}));

import { useGroupUserCheck } from './useGroupUserCheck';

type Hook = { current: ReturnType<typeof useGroupUserCheck> };

/** Pick the user, then press Check: picking alone reads nothing. */
async function pickAndRead(result: Hook) {
  act(() => result.current.picker.pick(subjectUser));
  await act(async () => result.current.read?.());
}

const group = (over: Partial<GroupSummary> = {}): GroupSummary => ({
  id: '00gFAKEGROUP01',
  name: 'SecOps',
  type: 'OKTA_GROUP',
  memberCount: 3,
  hasRules: true,
  ruleCount: 1,
  ...over,
});

const subjectUser: OktaUser = {
  id: '00uFAKESUBJECT',
  status: 'ACTIVE',
  profile: {
    login: 'ada@example.com',
    email: 'ada@example.com',
    firstName: 'Ada',
    lastName: 'L',
    department: 'Engineering',
  },
};

const feeding: FormattedRule = {
  id: '0prFAKE0001',
  name: 'Engineers into SecOps',
  status: 'ACTIVE',
  condition: 'user.department == "Engineering"',
  conditionExpression: 'user.department == "Engineering"',
  groupIds: ['00gFAKEGROUP01'],
  userAttributes: ['department'],
  created: '',
  lastUpdated: '',
};

type Options = Parameters<typeof useGroupUserCheck>[0];
const setup = (over: Partial<Options> = {}) =>
  renderHook(
    (props: Partial<Options>) =>
      useGroupUserCheck({
        group: group(),
        feedingRules: [feeding],
        rulesStatus: 'done',
        targetTabId: 1,
        enabled: true,
        ...over,
        ...props,
      }),
    { initialProps: {} },
  );

beforeEach(() => {
  api.loadQualificationSubject.mockReset();
  api.loadQualificationSubject.mockResolvedValue({ ok: true, user: subjectUser, groups: [] });
});

describe('useGroupUserCheck', () => {
  it('omits the verb without a tab', () => {
    expect(setup({ targetTabId: null }).result.current.openPicker).toBeUndefined();
    expect(setup().result.current.openPicker).toBeDefined();
  });

  it('is none until a subject is loaded, then a verdict over the feeding rules', async () => {
    const { result } = setup();
    expect(result.current.check).toEqual({ kind: 'none' });
    await pickAndRead(result);
    expect(result.current.check).toMatchObject({
      kind: 'verdict',
      verdict: { kind: 'would-be-added', grantingRuleIds: [feeding.id] },
    });
  });

  it('reads nothing on a pick, only on Check', async () => {
    const { result } = setup();
    act(() => result.current.picker.pick(subjectUser));
    expect(result.current.chosen).toEqual({ userId: subjectUser.id, name: 'Ada L' });
    expect(result.current.subject.status).toBe('idle');
    expect(api.loadQualificationSubject).not.toHaveBeenCalled();
    await act(async () => result.current.read?.());
    expect(api.loadQualificationSubject).toHaveBeenCalledWith(subjectUser.id);
  });

  it('is pending, never a verdict, while the rules are still loading', async () => {
    const { result, rerender } = setup({ feedingRules: [], rulesStatus: 'loading' });
    await pickAndRead(result);
    expect(result.current.check).toEqual({ kind: 'pending' });
    rerender({ feedingRules: [feeding], rulesStatus: 'done' });
    expect(result.current.check.kind).toBe('verdict');
  });

  it('reports a failed rules load as inventory-unavailable, not as no feeding rule', async () => {
    const { result } = setup({ feedingRules: [], rulesStatus: 'error' });
    await pickAndRead(result);
    expect(result.current.check).toMatchObject({ verdict: { kind: 'inventory-unavailable' } });
  });

  it('retracts the subject when the group changes, without another load', async () => {
    const { result, rerender } = setup();
    await pickAndRead(result);
    expect(result.current.subject.status).toBe('loaded');
    rerender({ group: group({ id: '00gFAKEGROUP02', name: 'Other' }) });
    expect(result.current.subject.status).toBe('idle');
    expect(result.current.check).toEqual({ kind: 'none' });
    expect(api.loadQualificationSubject).toHaveBeenCalledTimes(1);
  });
});
