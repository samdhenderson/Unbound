/**
 * @module sidepanel/components/groups/detail/useGroupSourceApp
 * @description Where an app group comes from: its source app and directory fields, for the
 * group page. A list-walk summary already carries both; a live-search hit costs one read by id.
 * @see docs/features.md
 */
import { useMemo } from 'react';
import type { GroupSummary } from '../../../../shared/types';
import type { GroupDirectoryProfile, OktaAppListItem } from '../../../../shared/schemas/okta';
import { useEntityQuery } from '../../../cache/useEntityQuery';
import { useOrgSnapshot } from '../../../cache/useOrgSnapshot';
import { cacheKeys, TTL_LONG } from '../../../cache/keys';

/** Whether the directory fields are known: loading, read (possibly none), or not read. */
export type GroupDirectoryRead =
  { state: 'loading' } | { state: 'read'; fields?: GroupDirectoryProfile } | { state: 'unread' };

/** An app group's source, as the group page states it. */
export interface GroupSourceApp {
  /** The source app's id, when Okta reported one. */
  appId?: string;
  /** The source app's label, when known. */
  appName?: string;
  directory: GroupDirectoryRead;
}

/** The by-id read this hook needs, as `useOktaApi` supplies it. */
type GetGroupById = (groupId: string) => Promise<{
  sourceAppId?: string;
  directory?: GroupDirectoryProfile;
} | null>;

interface UseGroupSourceAppOptions {
  group: GroupSummary;
  getGroupById: GetGroupById;
  targetTabId: number | null;
  oktaOrigin?: string | null;
  isActive: boolean;
}

const READ_ONLY = { enabled: false } as const;

/**
 * The group's source app, or `null` for a group Okta owns.
 *
 * A summary from the groups walk carries `sourceAppId` for an app group; one without it
 * came from live search, so the group is read once by id, gated on the tab being active.
 */
export function useGroupSourceApp({
  group,
  getGroupById,
  targetTabId,
  oktaOrigin,
  isActive,
}: UseGroupSourceAppOptions): GroupSourceApp | null {
  const isApp = group.type === 'APP_GROUP';
  const needsRead = isApp && !group.sourceAppId;
  const canRead = needsRead && targetTabId !== null;

  const record = useEntityQuery(
    cacheKeys.groupSourceRecord(group.id),
    async () => {
      const read = await getGroupById(group.id);
      // A fixed string: `getGroupById` already logged the cause.
      if (!read) throw new Error('Group not read');
      return read;
    },
    { enabled: canRead && isActive, ttl: TTL_LONG },
  );

  // Only a live-search group needs the inventory to name its source.
  const apps = useOrgSnapshot<OktaAppListItem>(
    'apps',
    needsRead ? oktaOrigin : null,
    targetTabId,
    READ_ONLY,
  );

  const { data, failure } = record;
  return useMemo<GroupSourceApp | null>(() => {
    if (!isApp) return null;
    if (!needsRead) {
      return {
        appId: group.sourceAppId,
        appName: group.sourceAppName,
        directory: { state: 'read', fields: group.directory },
      };
    }
    if (data) {
      const app = data.sourceAppId
        ? apps.rows.find((row) => row.id === data.sourceAppId)
        : undefined;
      return {
        appId: data.sourceAppId,
        appName: app?.label || app?.name || undefined,
        directory: { state: 'read', fields: data.directory },
      };
    }
    return { directory: failure || !canRead ? { state: 'unread' } : { state: 'loading' } };
  }, [apps.rows, canRead, data, failure, group, isApp, needsRead]);
}
