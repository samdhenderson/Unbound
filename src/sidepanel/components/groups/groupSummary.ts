/**
 * @module sidepanel/components/groups/groupSummary
 * @description Pure mappers from raw Okta group responses to the app's `GroupSummary`.
 *
 * @remarks
 * - {@link toGroupSummary} maps a `/api/v1/groups` row, from the walk or a live search alike,
 *   including the source of an app group and its directory profile fields.
 * - It does not attribute group rules. The loader applies that separately.
 */
import type { GroupSummary, GroupType } from '../../../shared/types';
import { readGroupDirectoryProfile, type OktaAppListItem } from '../../../shared/schemas/okta';

/**
 * Raw Okta group as returned by the API: a superset of the typed `OktaGroup`
 * (which models only id/type/profile). The extra fields (`_embedded` stats, the
 * `_links.apps` href, `source`, and the ISO date strings) are present at runtime on
 * `/api/v1/groups` responses but absent from the narrow shared type.
 */
export interface RawOktaGroup {
  id: string;
  type: GroupType;
  /** The walk keeps every profile key; directory fields are read through zod. */
  profile?: { name?: string; description?: string; [key: string]: unknown };
  _embedded?: { stats?: { usersCount?: number } };
  _links?: { apps?: { href?: string } };
  source?: { id: string; name?: string };
  lastUpdated?: string;
  /**
   * When the roster last changed, as opposed to `lastUpdated`, which moves on
   * profile edits. Present on the `/api/v1/groups` LIST response, so it rides the
   * walks this app already makes. See {@link GroupSummary.lastMembershipUpdated}.
   */
  lastMembershipUpdated?: string;
  created?: string;
}

/**
 * The group's member count off `_embedded.stats`, or `null` when Okta sent no
 * stats. An absent count is not an empty group (`docs/claims.md`, absent is not zero).
 */
function readMemberCount(group: RawOktaGroup): number | null {
  const count = group._embedded?.stats?.usersCount;
  return typeof count === 'number' ? count : null;
}

/**
 * Map a raw Okta group (a walk row or a live-search hit) to a {@link GroupSummary}.
 *
 * Does NOT attribute group rules: `hasRules`/`ruleCount`/`usedInRuleCount` are
 * left at their defaults and the loader applies `annotateGroupsWithRuleCounts` in
 * a separate pass so the mapper stays pure. For `APP_GROUP`s, `source.id` takes
 * precedence over the id parsed out of the `_links.apps` href, and a `source.name`
 * is only surfaced when it differs from the id.
 */
export function toGroupSummary(group: RawOktaGroup): GroupSummary {
  const memberCount = readMemberCount(group);

  let sourceAppId: string | undefined;
  let sourceAppName: string | undefined;
  let directory: GroupSummary['directory'];

  if (group.type === 'APP_GROUP') {
    // These keys ride a passthrough schema, so their types are checked here.
    const href: unknown = group._links?.apps?.href;
    if (typeof href === 'string') {
      const appIdMatch = href.match(/\/apps\/([^/]+)/);
      if (appIdMatch) sourceAppId = appIdMatch[1];
    }
    const source: unknown = group.source;
    if (typeof source === 'object' && source !== null) {
      const { id, name } = source as { id?: unknown; name?: unknown };
      if (typeof id === 'string' && id !== '') {
        sourceAppId = id;
        if (typeof name === 'string' && name !== '' && name !== id) sourceAppName = name;
      }
    }
    directory = readGroupDirectoryProfile(group.profile);
  }

  return {
    id: group.id,
    name: group.profile?.name || group.id,
    description: group.profile?.description,
    type: group.type,
    memberCount,
    lastUpdated: group.lastUpdated ? new Date(group.lastUpdated) : undefined,
    lastMembershipUpdated: group.lastMembershipUpdated
      ? new Date(group.lastMembershipUpdated)
      : undefined,
    created: group.created ? new Date(group.created) : undefined,
    hasRules: false,
    ruleCount: 0,
    usedInRuleCount: 0,
    selected: false,
    sourceAppId,
    sourceAppName,
    ...(directory ? { directory } : {}),
  };
}

/**
 * App id → the label to show for it, from the stored app inventory: `label`,
 * falling back to `name`.
 */
export function appLabelsById(apps: readonly OktaAppListItem[]): Map<string, string> {
  const byId = new Map<string, string>();
  for (const app of apps) {
    const label = app.label || app.name;
    if (app.id && label) byId.set(app.id, label);
  }
  return byId;
}

/**
 * Name an app group's source from {@link appLabelsById} when Okta's own
 * `source.name` did not. A label that is only the id names nothing.
 *
 * @returns The group itself when there is nothing to add.
 */
export function withSourceAppName(
  group: GroupSummary,
  appLabels: ReadonlyMap<string, string>,
): GroupSummary {
  if (group.sourceAppName || !group.sourceAppId) return group;
  const appName = appLabels.get(group.sourceAppId);
  return appName && appName !== group.sourceAppId ? { ...group, sourceAppName: appName } : group;
}
