/** Tests for carrying out a right-click request: where each kind of answer lands. */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContextAction, ContextRequest } from '../../shared/contextRequest';
import { ContextRequestNotice } from './ContextRequestNotice';

const makeApiRequest = vi.fn();
let expired = false;
vi.mock('../hooks/useSessionExpiry', () => ({ useSessionExpiry: () => expired }));
vi.mock('../hooks/useOktaApi', () => ({ useOktaApi: () => ({ makeApiRequest }) }));

const ORIGIN = 'https://example.okta.com';
const user = (id: string) => ({
  id,
  status: 'ACTIVE',
  profile: { firstName: 'Ada', lastName: 'L', email: 'ada@example.com', login: 'ada@example.com' },
});
const ADA = user('00uFAKEADA0000000001');
const TWIN = user('00uFAKETWIN000000001');
const found = (...data: unknown[]) => ({ success: true, data });

const nav = {
  handleNavigateToUser: vi.fn(),
  handleNavigateToGroup: vi.fn(),
  handleSearchUsers: vi.fn(),
};
const create = vi.fn(async () => ({}));
let waiting: ContextRequest | null;

function leave(over: { text?: string; destination?: 'unbound' | 'okta-admin' } = {}) {
  waiting = {
    kind: 'find-user',
    text: 'ada@example.com',
    destination: 'unbound',
    at: Date.now(),
    ...over,
  };
}

const leaveAction = (action: ContextAction) => {
  waiting = { ...action, at: Date.now() };
};

beforeEach(() => {
  vi.clearAllMocks();
  makeApiRequest.mockReset();
  waiting = null;
  expired = false;
  Object.assign(chrome, { windows: { getCurrent: vi.fn(async () => ({ id: 3 })) } });
  Object.assign(chrome.tabs, { create });
  vi.mocked(chrome.storage.session.get).mockImplementation((async () =>
    waiting ? { context_request_3: waiting } : {}) as never);
  vi.mocked(chrome.storage.session.remove).mockImplementation((async () => {
    waiting = null;
  }) as never);
});

const notice = (connected = true, targetTabId = 1) => (
  <ContextRequestNotice
    targetTabId={connected ? targetTabId : null}
    oktaOrigin={connected ? ORIGIN : null}
    connectionStatus={connected ? 'connected' : 'connecting'}
    nav={nav}
  />
);

describe('ContextRequestNotice', () => {
  it('opens the one person found by login, in one request', async () => {
    leave();
    makeApiRequest.mockResolvedValueOnce(found(ADA));
    render(notice());

    await waitFor(() => expect(nav.handleNavigateToUser).toHaveBeenCalledWith(ADA.id));
    expect(makeApiRequest).toHaveBeenCalledTimes(1);
    expect(makeApiRequest.mock.calls[0][1]).toMatchObject({ logQuery: false });
    expect(create).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('falls back to the email when no login matches, and opens Okta Admin when asked', async () => {
    leave({ destination: 'okta-admin' });
    makeApiRequest.mockResolvedValueOnce(found()).mockResolvedValueOnce(found(ADA));
    render(notice());

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        url: `${ORIGIN}/admin/user/profile/view/${ADA.id}`,
      }),
    );
    expect(nav.handleNavigateToUser).not.toHaveBeenCalled();
  });

  it.each([
    ['nobody matches', [found(), found()]],
    ['several people share the email', [found(), found(ADA, TWIN)]],
    ['the lookup fails', [{ success: false, status: 429 }]],
  ])('hands the text to the Users search when %s', async (_case, answers) => {
    leave({ destination: 'okta-admin' });
    for (const answer of answers) makeApiRequest.mockResolvedValueOnce(answer);
    render(notice());

    await waitFor(() => expect(nav.handleSearchUsers).toHaveBeenCalledWith('ada@example.com'));
    expect(create).not.toHaveBeenCalled();
    expect(nav.handleNavigateToUser).not.toHaveBeenCalled();
  });

  it('searches for a name without an exact lookup', async () => {
    leave({ text: 'Ada Lovelace' });
    render(notice());
    await waitFor(() => expect(nav.handleSearchUsers).toHaveBeenCalledWith('Ada Lovelace'));
    expect(makeApiRequest).not.toHaveBeenCalled();
  });

  it('waits for Okta, then carries the request out', async () => {
    leave();
    makeApiRequest.mockResolvedValueOnce(found(ADA));
    const { rerender } = render(notice(false));
    expect(await screen.findByRole('status')).toHaveTextContent('once Okta connects');
    expect(makeApiRequest).not.toHaveBeenCalled();

    rerender(notice());
    await waitFor(() => expect(nav.handleNavigateToUser).toHaveBeenCalledWith(ADA.id));
  });

  it('keeps the request when the session has ended, and finishes it after signing in', async () => {
    leave({ destination: 'okta-admin' });
    makeApiRequest
      .mockResolvedValueOnce({ success: false, status: 401 })
      .mockResolvedValueOnce(found(ADA));
    const { rerender } = render(notice());
    await waitFor(() => expect(makeApiRequest).toHaveBeenCalledTimes(1));
    expired = true;
    rerender(notice());
    expect(await screen.findByRole('status')).toHaveTextContent('once Okta connects');
    expect(nav.handleSearchUsers).not.toHaveBeenCalled();

    expired = false;
    rerender(notice());
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
  });

  it('waits while the Okta tab is not answering', async () => {
    leave();
    render(
      <ContextRequestNotice
        targetTabId={1}
        oktaOrigin={ORIGIN}
        connectionStatus="error"
        nav={nav}
      />,
    );
    expect(await screen.findByRole('status')).toHaveTextContent('once Okta connects');
    expect(makeApiRequest).not.toHaveBeenCalled();
  });

  it('drops a waiting request when dismissed', async () => {
    leave();
    const { rerender } = render(notice(false));
    await screen.findByRole('status');
    await userEvent.click(screen.getByRole('button'));
    rerender(notice());
    await act(async () => {});
    expect(makeApiRequest).not.toHaveBeenCalled();
  });

  it('takes a request left while the panel is already open', async () => {
    makeApiRequest.mockResolvedValueOnce(found(ADA));
    render(notice());
    const add = vi.mocked(chrome.storage.onChanged.addListener);
    await waitFor(() => expect(add).toHaveBeenCalled());
    await act(async () => {});

    leave();
    act(() => add.mock.calls[0][0]({ context_request_3: { newValue: waiting } }, 'session'));
    await waitFor(() => expect(nav.handleNavigateToUser).toHaveBeenCalledWith(ADA.id));
  });

  it('drops an answer from a tab the panel has left, and asks the new one', async () => {
    leave();
    let answerOld: (value: unknown) => void = () => {};
    makeApiRequest
      .mockReturnValueOnce(new Promise((resolve) => (answerOld = resolve)))
      .mockResolvedValueOnce(found(TWIN));
    const { rerender } = render(notice(true, 1));
    await waitFor(() => expect(makeApiRequest).toHaveBeenCalledTimes(1));

    rerender(notice(true, 2));
    await waitFor(() => expect(nav.handleNavigateToUser).toHaveBeenCalledWith(TWIN.id));
    await act(async () => answerOld(found(ADA)));
    expect(nav.handleNavigateToUser).toHaveBeenCalledTimes(1);
  });

  const GROUP_ID = '00gFAKE0000000000001';

  it.each<[string, ContextAction, unknown]>([
    ['the user page', { kind: 'open-user', userId: ADA.id, orgKey: ORIGIN }, undefined],
    [
      'the compare picker',
      { kind: 'compare-users', userId: ADA.id, orgKey: ORIGIN },
      { comparePicker: true },
    ],
    [
      'a comparison of two people',
      { kind: 'compare-users', userId: ADA.id, withUserId: TWIN.id, orgKey: ORIGIN },
      { compareWith: TWIN.id },
    ],
    [
      'the membership check',
      { kind: 'check-membership', userId: ADA.id, groupId: GROUP_ID, orgKey: ORIGIN },
      { check: { kind: 'group', id: GROUP_ID } },
    ],
  ])('opens %s with no lookup', async (_where, action, destination) => {
    leaveAction(action);
    render(notice());
    await waitFor(() => expect(nav.handleNavigateToUser).toHaveBeenCalledWith(ADA.id, destination));
    expect(makeApiRequest).not.toHaveBeenCalled();
  });

  it('opens a group', async () => {
    leaveAction({ kind: 'open-group', groupId: GROUP_ID, orgKey: ORIGIN });
    render(notice());
    await waitFor(() => expect(nav.handleNavigateToGroup).toHaveBeenCalledWith(GROUP_ID));
  });

  it('opens nothing for another org, and says why until dismissed', async () => {
    leaveAction({ kind: 'open-user', userId: ADA.id, orgKey: 'https://other.okta.com' });
    render(notice());
    expect(await screen.findByRole('status')).toHaveTextContent('different Okta org');
    expect(nav.handleNavigateToUser).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button'));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
