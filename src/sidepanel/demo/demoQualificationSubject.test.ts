/**
 * @module sidepanel/demo/demoQualificationSubject.test
 * @description The demo's subject read, which the demo scenes' Check runs. Before it existed the
 * scenes fell through to an untyped mock whose failed leg carried no reason, and the status line
 * crashed reading it.
 *
 * @see docs/component-explorer.md
 */
import { describe, expect, it } from 'vitest';
import { demoLoadQualificationSubject } from './api';
import { demoUsers } from './users';
import { demoUserGroups } from './memberships';

describe('demoLoadQualificationSubject', () => {
  it('returns a demo user with every group they hold', async () => {
    const user = demoUsers.find((u) => (demoUserGroups().get(u.id) ?? []).length > 0);
    if (!user) throw new Error('The demo org has no user in a group');
    const result = await demoLoadQualificationSubject(user.id);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.user.id).toBe(user.id);
    expect(result.groups.map((g) => g.id).sort()).toEqual(
      [...(demoUserGroups().get(user.id) ?? [])].sort(),
    );
  });

  it('fails the user leg with a typed reason for an unknown id', async () => {
    const result = await demoLoadQualificationSubject('00uFAKEUNKNOWN');
    expect(result).toEqual({
      ok: false,
      reason: 'user-not-found',
      failure: { code: 'not-found' },
    });
  });
});
