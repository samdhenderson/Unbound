/**
 * @module sidepanel/app/useContextRequest
 * @description Takes the right-click request left for this window's panel and carries it out
 * once the panel is connected.
 *
 * @remarks
 * - A session that has ended keeps the request, which runs again after signing in.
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
import { oktaAdminEntityUrl } from '../../shared/utils/oktaUrl';
import { createLogger } from '../../shared/utils/logger';
import { findOneUser, isEmailShaped, isSendable } from '../hooks/bulkTargets';
import { useOktaApi } from '../hooks/useOktaApi';

const log = createLogger('useContextRequest');

interface UseContextRequestOptions {
  targetTabId: number | null;
  oktaOrigin: string | null;
  /** Whether the Okta tab answers and its session is signed in. */
  live: boolean;
  /** Open one user in the panel. Stable. */
  onOpenUser: (userId: string) => void;
  /** Open the Users search with this text in it. Stable. */
  onSearchUsers: (text: string) => void;
}

/** The request being carried out, or `null`, and a way to drop it. */
export function useContextRequest({
  targetTabId,
  oktaOrigin,
  live,
  onOpenUser,
  onSearchUsers,
}: UseContextRequestOptions): { pending: ContextRequest | null; cancel: () => void } {
  const [pending, setPending] = useState<ContextRequest | null>(null);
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
          if (request) setPending(request);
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
    const { text, destination } = pending;
    let superseded = false;
    const run = async () => {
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
  }, [pending, live, targetTabId, oktaOrigin, makeApiRequest, onOpenUser, onSearchUsers]);

  const cancel = useCallback(() => setPending(null), []);
  return { pending, cancel };
}
