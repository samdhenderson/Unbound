/** Tests for reading a user or group out of an Okta admin URL. */
import { describe, expect, it } from 'vitest';
import { oktaEntityOf } from './oktaEntityUrl';

const USER = '00uFAKE0000000000001';
const GROUP = '00gFAKE0000000000001';
const ORG = 'https://example.okta.com';

describe('oktaEntityOf', () => {
  it.each([
    [`https://example-admin.okta.com/admin/user/profile/view/${USER}#tab-groups`, 'user', USER],
    [`${ORG}/admin/user/profile/view/${USER}?x=1`, 'user', USER],
    [`${ORG}/admin/user/${USER}`, 'user', USER],
    [`${ORG}/admin/users/${USER}/`, 'user', USER],
    [`${ORG}/admin/directory/people/${USER}`, 'user', USER],
    [`${ORG}/admin/group/${GROUP}`, 'group', GROUP],
    [`${ORG}/admin/groups/${GROUP}/members`, 'group', GROUP],
  ])('reads %s', (url, kind, id) => {
    expect(oktaEntityOf(url)).toEqual({ kind, id, orgKey: ORG });
  });

  it.each([
    ['a lookalike host', `https://example.okta.com.evil.com/admin/user/${USER}`],
    ['a plain-http page', `http://example.okta.com/admin/user/${USER}`],
    ['an Okta Workflows page', `https://example.workflows.okta.com/admin/user/${USER}`],
    ['a malformed id', `${ORG}/admin/user/00uSHORT`],
    ['a group id on a user route', `${ORG}/admin/user/${GROUP}`],
    ['an id that is only in the query', `${ORG}/admin/dashboard?next=/admin/user/${USER}`],
    ['a list page', `${ORG}/admin/groups`],
    ['a mail link', 'mailto:ada@example.com'],
    ['nothing', undefined],
  ])('reads nothing from %s', (_case, url) => {
    expect(oktaEntityOf(url)).toBeNull();
  });
});
