/**
 * @module sidepanel/demo/demoSourcedUsers.test
 * @description Pins the two sourced demo users and that the apps path carries their source.
 *
 * @see docs/component-explorer.md
 */
import { describe, expect, it } from 'vitest';
import { profileMastering } from '../components/users/profileEditability';
import { demoGetUserApps, demoMakeApiRequest } from './api';
import { DEMO_SOURCED_USERS, demoUsers, demoUsersById } from './users';

const { hr, directory } = DEMO_SOURCED_USERS;

async function appsFor(userId: string) {
  const result = await demoMakeApiRequest(`/api/v1/apps?filter=user.id+eq+"${userId}"&limit=200`);
  return result.data as { id: string; features?: string[] }[];
}

describe('sourced demo users', () => {
  it('leaves every other user Okta-owned', () => {
    const sourced = new Set([hr.userId, directory.userId]);
    for (const user of demoUsers.filter((u) => !sourced.has(u.id))) {
      expect(user.credentials?.provider).toEqual({ type: 'OKTA', name: 'OKTA' });
    }
    expect(demoUsersById.get(hr.userId)?.credentials?.provider?.type).toBe('OKTA');
    expect(demoUsersById.get(directory.userId)?.credentials?.provider).toEqual({
      type: 'ACTIVE_DIRECTORY',
      name: 'corp.example.com',
    });
  });

  it.each([hr, directory])('flags the source app for $label', async ({ userId, appId }) => {
    const { apps, complete } = await demoGetUserApps(userId);
    expect(apps.filter((a) => a.isProfileSource).map((a) => a.id)).toEqual([appId]);
    expect(profileMastering(apps, complete).profileSources?.size).toBe(1);

    const listed = await appsFor(userId);
    expect(listed.find((a) => a.id === appId)?.features).toContain('PROFILE_MASTERING');
  });

  it('gives an Okta-owned user no profile source, so mastered fields unlock', async () => {
    const other = demoUsers.find((u) => u.id !== hr.userId && u.id !== directory.userId)!;
    const { apps, complete } = await demoGetUserApps(other.id);
    expect(profileMastering(apps, complete).profileSources?.size).toBe(0);
    const listed = await appsFor(other.id);
    expect(listed.some((a) => a.features?.includes('PROFILE_MASTERING'))).toBe(false);
  });
});
