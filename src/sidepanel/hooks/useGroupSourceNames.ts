/**
 * @module sidepanel/hooks/useGroupSourceNames
 * @description Names the app an imported (`APP_GROUP`) group comes from, by group id, from the
 * org snapshot alone: no request. See `docs/features.md` ("Group membership sources").
 */
import { useCallback, useEffect, useState } from 'react';
import { orgSnapshotStore } from '../../shared/snapshot/orgSnapshotStore';
import { oktaAppListItemSchema } from '../../shared/schemas/okta';
import { toGroupSummary, type RawOktaGroup } from '../components/groups/groupSummary';
import type { GroupSourceResolver } from '../components/shared';

/**
 * Group id → source app label, for every imported group the snapshot holds and
 * can name. The group walk's own `source.name` wins; the app inventory names the
 * rest, as `useGroupsLoader` does. A group it cannot name has no entry.
 *
 * @param origin - The connected org. Missing, the map is empty.
 */
export async function loadCachedGroupSources(
  origin: string | null | undefined,
): Promise<Map<string, string>> {
  const byGroupId = new Map<string, string>();
  if (!origin) return byGroupId;
  const [groups, apps] = await Promise.all([
    orgSnapshotStore.getCollection<RawOktaGroup>('groups', origin),
    orgSnapshotStore.getCollection<unknown>('apps', origin),
  ]);

  const appLabels = new Map<string, string>();
  for (const raw of apps) {
    const parsed = oktaAppListItemSchema.safeParse(raw);
    if (!parsed.success) continue;
    const label = parsed.data.label || parsed.data.name;
    if (label && label !== parsed.data.id) appLabels.set(parsed.data.id, label);
  }

  for (const group of groups) {
    if (group?.type !== 'APP_GROUP' || typeof group.id !== 'string') continue;
    const summary = toGroupSummary(group);
    const name =
      summary.sourceAppName ??
      (summary.sourceAppId ? appLabels.get(summary.sourceAppId) : undefined);
    if (typeof name === 'string' && name !== '') byGroupId.set(group.id, name);
  }
  return byGroupId;
}

/** Options for {@link useGroupSourceNames}. */
interface UseGroupSourceNamesOptions {
  /** The connected org's origin, what the snapshot is scoped by. */
  oktaOrigin?: string | null;
  /** Whether the surface is on screen; a hidden tab reads nothing. */
  enabled?: boolean;
}

/**
 * A resolver for imported groups' source app labels. Returns `undefined` for a
 * group that is not imported, one the snapshot cannot name, and every group
 * until the one local read lands.
 */
export function useGroupSourceNames({
  oktaOrigin,
  enabled = true,
}: UseGroupSourceNamesOptions): GroupSourceResolver {
  const [sources, setSources] = useState<ReadonlyMap<string, string>>(new Map());

  useEffect(() => {
    if (!enabled || !oktaOrigin) return;
    let live = true;
    void loadCachedGroupSources(oktaOrigin).then((next) => {
      if (live && next.size > 0) setSources(next);
    });
    return () => {
      live = false;
    };
  }, [enabled, oktaOrigin]);

  return useCallback<GroupSourceResolver>((groupId) => sources.get(groupId), [sources]);
}
