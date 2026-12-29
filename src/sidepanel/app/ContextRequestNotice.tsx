/**
 * @module sidepanel/app/ContextRequestNotice
 * @description Carries out a right-click request and, while one is waiting, says so under the
 * panel top with a way to drop it.
 *
 * @see docs/architecture.md
 */
import React from 'react';
import type { ContextRequest } from '../../shared/contextRequest';
import { AlertMessage } from '../components/shared';
import { useSessionExpiry } from '../hooks/useSessionExpiry';
import type { ConnectionStatus } from '../hooks/useOktaTabContext';
import type { AppNavigation } from './useAppNavigation';
import { useContextRequest } from './useContextRequest';

interface ContextRequestNoticeProps {
  targetTabId: number | null;
  oktaOrigin: string | null;
  connectionStatus: ConnectionStatus;
  nav: Pick<AppNavigation, 'handleNavigateToUser' | 'handleNavigateToGroup' | 'handleSearchUsers'>;
}

const OTHER_ORG = {
  type: 'warning',
  text: 'That link belongs to a different Okta org. Open that org’s tab in this window, then try again.',
} as const;

function waitingText(request: ContextRequest, live: boolean): string {
  if (request.kind !== 'find-user') return 'What you right-clicked will open once Okta connects.';
  return live
    ? 'Finding the user you highlighted.'
    : 'The user you highlighted will be looked up once Okta connects.';
}

/** Renders nothing unless a right-click request is waiting. */
export const ContextRequestNotice: React.FC<ContextRequestNoticeProps> = ({
  targetTabId,
  oktaOrigin,
  connectionStatus,
  nav,
}) => {
  const expired = useSessionExpiry(targetTabId);
  const live =
    connectionStatus === 'connected' && !expired && targetTabId !== null && oktaOrigin !== null;
  const { pending, otherOrg, cancel } = useContextRequest({
    targetTabId,
    oktaOrigin,
    live,
    onOpenUser: nav.handleNavigateToUser,
    onOpenGroup: nav.handleNavigateToGroup,
    onSearchUsers: nav.handleSearchUsers,
  });
  // A page or link opens at once when live, so only a lookup or a wait has anything to say.
  const waiting = pending !== null && (!live || pending.kind === 'find-user');
  if (!waiting && !otherOrg) return null;
  return (
    <div className="px-(--sp-gutter) py-2">
      <AlertMessage
        live="status"
        message={waiting ? { type: 'info', text: waitingText(pending, live) } : OTHER_ORG}
        onDismiss={cancel}
      />
    </div>
  );
};
