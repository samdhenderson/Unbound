/**
 * @module sidepanel/components/groups/detail/groupSourceApp
 * @description Where an app group comes from: its source app and directory fields, read off the
 * group's summary, which the walk and live search both fill. No request.
 * @see docs/features.md
 */
import type { GroupSummary } from '../../../../shared/types';
import type { GroupDirectoryProfile } from '../../../../shared/schemas/okta';

/** An app group's source, as the group page states it. */
export interface GroupSourceApp {
  /** The source app's id, when Okta reported one. */
  appId?: string;
  /** The source app's label, when known. */
  appName?: string;
  /** The directory fields Okta returned; absent when it returned none. */
  directory?: GroupDirectoryProfile;
}

/** The group's source app, or `null` for a group Okta owns. */
export function groupSourceApp(group: GroupSummary): GroupSourceApp | null {
  if (group.type !== 'APP_GROUP') return null;
  return {
    appId: group.sourceAppId,
    appName: group.sourceAppName,
    directory: group.directory,
  };
}
