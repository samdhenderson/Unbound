/**
 * The rule rung's "Check user" card, mocked at the `useOktaApi`
 * facade: the search rides `makeApiRequest`, the subject rides
 * `loadQualificationSubject`. What these pin is the rung's contract — the card
 * is omitted without a tab, a pick chooses the user and reads nothing, Check
 * reads them, the section shows no verdict while the subject loads, the verdict
 * and ledger appear once it has, and a rule change retracts it without a call.
 *
 * Retargeted from the strip's *Check user* verb, which opened the picker: the card
 * is now on the page, so the pick starts from its user field.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OktaUser } from '../../../shared/types';
import type { FormattedRule } from '../../../shared/types';
import type { QualificationSubjectResult } from '../../hooks/useOktaApi/qualificationSubject';

const api = vi.hoisted(() => ({
  makeApiRequest: vi.fn(),
  loadQualificationSubject: vi.fn(),
}));

vi.mock('../../hooks/useOktaApi', () => ({
  useOktaApi: () => api,
}));

import RuleDetailView from './RuleDetailView';
import { NavigationProvider } from '../../contexts/NavigationContext';

const subjectUser: OktaUser = {
  id: '00uFAKESUBJECT',
  status: 'ACTIVE',
  profile: {
    login: 'ada@example.com',
    email: 'ada@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    department: 'Engineering',
  },
};

const rule = (over: Partial<FormattedRule> = {}): FormattedRule => ({
  id: '0prFAKE0000000001',
  name: 'Engineering auto-assign',
  status: 'ACTIVE',
  condition: 'user.department == "Engineering"',
  conditionExpression: 'user.department == "Engineering"',
  groupIds: ['00gFAKETARGET1'],
  groupNames: ['Engineering – All'],
  allGroupNamesMap: {},
  userAttributes: ['department'],
  created: '2024-01-01T00:00:00.000Z',
  lastUpdated: '2025-01-01T00:00:00.000Z',
  ...over,
});

const strip = {
  tierOpen: false,
  onTierOpenChange: vi.fn(),
  isConfirmingActivate: false,
  onRequestActivate: vi.fn(),
  onCancelActivate: vi.fn(),
  onConfirmActivate: vi.fn(),
  onRequestDeactivate: vi.fn(),
};

const view = (r: FormattedRule, targetTabId: number | null) => (
  <NavigationProvider handlers={{ group: vi.fn() }}>
    <RuleDetailView
      rule={r}
      oktaOrigin={null}
      sticky={false}
      targetTabId={targetTabId}
      {...strip}
    />
  </NavigationProvider>
);

/** A subject load whose resolution the test controls. */
function deferredSubject() {
  let resolve!: (value: QualificationSubjectResult) => void;
  const promise = new Promise<QualificationSubjectResult>((r) => {
    resolve = r;
  });
  api.loadQualificationSubject.mockReturnValue(promise);
  return { resolve };
}

/** Open the picker, type, and pick the one search row. */
async function pickSubject(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'User Choose a user' }));
  await user.type(screen.getByPlaceholderText('Search users...'), 'ada');
  await user.click(await screen.findByText('Ada Lovelace'));
}

/** Pick the user, then press Check: the read the quote on Check pays for. */
async function checkSubject(user: ReturnType<typeof userEvent.setup>) {
  await pickSubject(user);
  await user.click(screen.getByRole('button', { name: 'Check' }));
}

beforeEach(() => {
  api.makeApiRequest.mockReset();
  api.loadQualificationSubject.mockReset();
  // Whatever search strategy runs, the answer is the one subject row.
  api.makeApiRequest.mockResolvedValue({ success: true, data: [subjectUser], headers: {} });
});

describe('RuleDetailView — Check user', () => {
  it('omits the card when there is no tab to read from — never disabled', () => {
    render(view(rule(), null));
    expect(screen.queryByRole('button', { name: 'Check user' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Check user' })).not.toBeInTheDocument();
  });

  it('a pick chooses the user and reads nothing; Check reads them', async () => {
    const user = userEvent.setup();
    render(view(rule(), 1));

    await pickSubject(user);

    expect(screen.getByRole('heading', { name: 'Check user' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'User Ada Lovelace' })).toBeInTheDocument();
    expect(api.loadQualificationSubject).not.toHaveBeenCalled();
    expect(screen.queryByText('Rule matches this user')).not.toBeInTheDocument();
  });

  it('shows no verdict while the subject loads, then the ledger once it has', async () => {
    const user = userEvent.setup();
    const pending = deferredSubject();
    render(view(rule(), 1));

    await checkSubject(user);

    expect(api.loadQualificationSubject).toHaveBeenCalledWith(subjectUser.id);
    expect(screen.getByRole('heading', { name: 'Check user' })).toBeInTheDocument();
    expect(screen.getByText(/Reading the user and their groups/)).toBeInTheDocument();
    // The picker's row is never evaluated: no verdict until the whole user lands.
    expect(screen.queryByText('Rule matches this user')).not.toBeInTheDocument();

    await act(async () => {
      pending.resolve({ ok: true, user: subjectUser, groups: [] });
    });

    expect(screen.getByText('Rule matches this user')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'User Ada Lovelace' })).toHaveAttribute(
      'title',
      'ada@example.com',
    );
    expect(screen.getByText('Not a member')).toBeInTheDocument();
  });

  it('keeps focus on Check through a read pressed from the keyboard, and reads once', async () => {
    const user = userEvent.setup();
    const pending = deferredSubject();
    render(view(rule(), 1));
    await pickSubject(user);

    const check = screen.getByRole('button', { name: 'Check' });
    check.focus();
    await user.keyboard('{Enter}');

    // Spinning: still focused, and a second press does not read again. A browser drops focus
    // from a natively disabled button, which jsdom does not, so the native state is pinned too.
    expect(check).toHaveFocus();
    expect(check).not.toBeDisabled();
    expect(check).toHaveAttribute('aria-disabled', 'true');
    expect(check).toHaveAttribute('aria-busy', 'true');
    await user.keyboard('{Enter}');
    expect(api.loadQualificationSubject).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.resolve({ ok: true, user: subjectUser, groups: [] });
    });

    expect(screen.getByText('Rule matches this user')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check' })).toHaveFocus();
  });

  it('states a failed load and shows no verdict', async () => {
    const user = userEvent.setup();
    api.loadQualificationSubject.mockResolvedValue({
      ok: false,
      reason: 'user-not-found',
      failure: { code: 'transport' },
    });
    render(view(rule(), 1));

    await checkSubject(user);

    expect(await screen.findByText('The user did not load.')).toBeInTheDocument();
    expect(screen.getByText('The request did not reach Okta.')).toBeInTheDocument();
    expect(screen.queryByText('Rule matches this user')).not.toBeInTheDocument();

    // Retry reads the same user again.
    api.loadQualificationSubject.mockResolvedValue({ ok: true, user: subjectUser, groups: [] });
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Rule matches this user')).toBeInTheDocument();
  });

  it('retracts the subject when the rule changes, without another load', async () => {
    const user = userEvent.setup();
    api.loadQualificationSubject.mockResolvedValue({ ok: true, user: subjectUser, groups: [] });
    const { rerender } = render(view(rule(), 1));

    await checkSubject(user);
    expect(await screen.findByText('Rule matches this user')).toBeInTheDocument();

    rerender(view(rule({ id: '0prFAKE0000000002', name: 'Another rule' }), 1));

    // The card stays, emptied: no verdict, no chosen user, and no second read.
    expect(screen.queryByText('Rule matches this user')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'User Choose a user' })).toBeInTheDocument();
    expect(api.loadQualificationSubject).toHaveBeenCalledTimes(1);
  });
});
