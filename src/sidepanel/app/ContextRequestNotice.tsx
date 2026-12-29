/**
 * @module sidepanel/app/ContextRequestNotice
 * @description Carries out a right-click request and, while one is waiting, says so under the
 * panel top with a way to drop it.
 *
 * @see docs/architecture.md
 */
import React from 'react';
import { AlertMessage } from '../components/shared';
import { useSessionExpiry } from '../hooks/useSessionExpiry';
import type { ConnectionStatus } from '../hooks/useOktaTabContext';
import type { AppNavigation } from './useAppNavigation';
import { useContextRequest } from './useContextRequest';

interface ContextRequestNoticeProps {
  targetTabId: number | null;
  oktaOrigin: string | null;
  connectionStatus: ConnectionStatus;
  nav: Pick<AppNavigation, 'handleNavigateToUser' | 'handleSearchUsers'>;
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
  const { pending, cancel } = useContextRequest({
    targetTabId,
    oktaOrigin,
    live,
    onOpenUser: nav.handleNavigateToUser,
    onSearchUsers: nav.handleSearchUsers,
  });
  if (!pending) return null;
  return (
    <div className="px-(--sp-gutter) py-2">
      <AlertMessage
        live="status"
        message={{
          type: 'info',
          text: live
            ? 'Finding the user you highlighted.'
            : 'The user you highlighted will be looked up once Okta connects.',
        }}
        onDismiss={cancel}
      />
    </div>
  );
};
