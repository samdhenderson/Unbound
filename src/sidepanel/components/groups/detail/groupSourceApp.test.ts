/**
 * @module sidepanel/components/groups/detail/groupSourceApp.test
 * @description What the group page states about where an app group comes from.
 */
import { describe, it, expect } from 'vitest';
import { groupSourceApp } from './groupSourceApp';
import type { GroupSummary } from '../../../../shared/types';

const DN = 'CN=Engineering-EU,OU=Groups,DC=corp,DC=example,DC=com';

const group = (overrides: Partial<GroupSummary> = {}): GroupSummary => ({
  id: '00gFAKEgroup0000001',
  name: 'Engineering-EU',
  type: 'APP_GROUP',
  memberCount: 214,
  hasRules: false,
  ruleCount: 0,
  ...overrides,
});

describe('groupSourceApp', () => {
  it('states no source for a group Okta owns', () => {
    expect(groupSourceApp(group({ type: 'OKTA_GROUP' }))).toBeNull();
  });

  it('answers an app group from its summary', () => {
    expect(
      groupSourceApp(
        group({ sourceAppId: '0oaFAKEad', sourceAppName: 'Corp AD', directory: { dn: DN } }),
      ),
    ).toEqual({ appId: '0oaFAKEad', appName: 'Corp AD', directory: { dn: DN } });
  });
});
