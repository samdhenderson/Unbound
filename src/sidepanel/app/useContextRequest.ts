/**
 * @module sidepanel/app/useContextRequest
 * @description Takes the right-click request left for this window's panel and carries it out
 * once the panel is connected.
 *
 * @remarks
 * - A request waits while the session is known to have ended, and a lookup that finds it
 *   ended is kept, to run again after signing in.
 * - An entity request carries its org and opens nothing in another one.
 * - Only an exact, single match opens a person. No match, a shared email and a failed lookup
 *   all land on the Users search, which states which of them it is.
 *
 * @see docs/architecture.md
 */
import { useCallback, useEffect, useState } from 'react';
import {
  onContextRequest,
  takeContextRequest,
  type ContextRequest,
} from '../../shared/contextRequest';
import { oktaAdminEntityUrl, oktaOrgKeyOf } from '../../shared/utils/oktaUrl';
import { createLogger } from '../../shared/utils/logger';
import { findOneUser, isEmailShaped, isSendable } from '../hooks/bulkTargets';
import type { GroupDestination, UserDestination } from '../contexts/NavigationContext';
import { useOktaApi } from '../hooks/useOktaApi';

const log = createLogger('useContextRequest');

/** Where on a user's page a request lands; `undefined` is the page itself. */
function userDestinationOf(
  request: Extract<ContextRequest, { userId: string }>,
): UserDestination | undefined {
  switch (request.kind) {
    case 'open-user':
      return undefined;
    case 'compare-users':
      return request.withUserId ? { compareWith: request.withUserId } : { comparePicker: true };
    case 'check-membership':
      return { check: { kind: 'group', id: request.groupId } };
  }
}

interface UseContextRequestOptions {
  targetTabId: number | null;
  oktaOrigin: string | null;
  /** Whether the Okta tab answers and its session is signed in. */
  live: boolean;
  /** Open one user in the panel. Stable. */
  onOpenUser: (userId: string, destination?: UserDestination) => void;
  /** Open one group in the panel. Stable. */
  onOpenGroup: (groupId: string, destination?: GroupDestination) => void;
  /** Open the Users search with this text in it. Stable. */
  onSearchUsers: (text: string) => void;
}

/** What {@link useContextRequest} reports. */
interface ContextRequestState {
  /** The request being carried out, or `null`. */
  pending: ContextRequest | null;
  /** The last request named an entity in another org, so nothing was opened. */
  otherOrg: boolean;
  /** Drop the request, or the report about it. */
  cancel: () => void;
}

/** Carry out this window's right-click requests. */
export function useContextRequest({
  targetTabId,
  oktaOrigin,
  live,
  onOpenUser,
  onOpenGroup,
  onSearchUsers,
}: UseContextRequestOptions): ContextRequestState {
  const [pending, setPending] = useState<ContextRequest | null>(null);
  const [otherOrg, setOtherOrg] = useState(false);
  const { makeApiRequest } = useOktaApi({ targetTabId });

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let unmounted = false;
    const listen = async () => {
      try {
        const { id } = await chrome.windows.getCurrent();
        if (unmounted || id === undefined) return;
        const take = async () => {
          const request = await takeContextRequest(id);
          if (!request) return;
          setOtherOrg(false);
          setPending(request);
        };
        // Listening before the first take, so a request landing between the two is not missed.
        unsubscribe = onContextRequest(id, () => void take());
        await take();
      } catch {
        log.error('Failed to listen for right-click requests');
      }
    };
    void listen();
    return () => {
      unmounted = true;
      unsubscribe?.();
    };
  }, []);

  // Restarted when the panel moves to another org, so an answer from the old one is dropped.
  useEffect(() => {
    if (!pending || !live || targetTabId === null || !oktaOrigin) return;
    let superseded = false;
    const run = async () => {
      if (pending.kind !== 'find-user') {
        setPending(null);
        // The ids belong to one org: in another they name nobody.
        if (pending.orgKey !== oktaOrgKeyOf(oktaOrigin)) setOtherOrg(true);
        else if (pending.kind === 'open-group') onOpenGroup(pending.groupId);
        else onOpenUser(pending.userId, userDestinationOf(pending));
        return;
      }
      const { text, destination } = pending;
      const exact = isEmailShaped(text) && isSendable(text);
      const answer = exact ? await findOneUser(makeApiRequest, text) : null;
      if (superseded) return;
      // Kept: `live` drops, and signing back in runs it again.
      if (answer?.kind === 'failed' && answer.sessionEnded) return;
      setPending(null);
      if (answer?.kind !== 'one') {
        onSearchUsers(text);
        return;
      }
      const { id } = answer.user;
      const url =
        destination === 'okta-admin' ? oktaAdminEntityUrl(oktaOrigin, { type: 'user', id }) : null;
      if (url === null) onOpenUser(id);
      else await chrome.tabs.create({ url });
    };
    run().catch(() => log.error('Failed to carry out a right-click request'));
    return () => {
      superseded = true;
    };
  }, [
    pending,
    live,
    targetTabId,
    oktaOrigin,
    makeApiRequest,
    onOpenUser,
    onOpenGroup,
    onSearchUsers,
  ]);

  const cancel = useCallback(() => {
    setPending(null);
    setOtherOrg(false);
  }, []);
  return { pending, otherOrg, cancel };
}
