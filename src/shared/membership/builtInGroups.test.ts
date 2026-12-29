/**
 * @module shared/membership/builtInGroups.test
 * @description Okta manages who is in a built-in group, so no surface may say someone was
 * added to one by hand. One fixture, followed through every reader of a membership's source.
 */
import { describe, it, expect } from 'vitest';
import { analyzeMemberships, unclassifiedMemberships } from '../utils/membershipAnalysis';
import { membershipSourceLine, sourceLineLabel } from './sourceLine';
import { withMembershipProvenance } from './provenance';
import { summarizeMemberSources } from './groupSource';
import { buildMemberSourceIndex } from './memberSourceIndex';
import {
  filterMemberships,
  isMembershipAttributionDeduced,
  membershipSummaryLine,
  membershipVerdict,
} from '../../sidepanel/components/users/membershipVerdict';
import { classifyAccessCauses } from '../../sidepanel/components/users/comparison/accessCause';
import { toMemberSourceContext } from '../../sidepanel/components/members/memberSourceContext';
import { describeMemberSource } from '../../sidepanel/components/groups/groupSourceSummary';
import type { GroupType, OktaGroup, OktaUser } from '../types';

const group = (id: string, name: string, type: GroupType): OktaGroup => ({
  id,
  type,
  profile: { name },
});
const everyone = group('00gFAKEeveryone', 'Everyone', 'BUILT_IN');
const administrators = group('00gFAKEadmins', 'Okta Administrators', 'BUILT_IN');
/** An ordinary group that only borrows the name: the type decides, never the name. */
const namesake = group('00gFAKEnamesake', 'Everyone', 'OKTA_GROUP');

const user: OktaUser = {
  id: '00uFAKE1',
  status: 'ACTIVE',
  profile: {
    login: 'user@example.com',
    email: 'user@example.com',
    firstName: 'Ada',
    lastName: 'Example',
  },
};

/** Every wording the panel uses for a hand-made membership. */
const MANUAL_CLAIM = /added directly|direct add|manual/i;

describe('a built-in group on the user page', () => {
  it.each([everyone, administrators])('says Okta manages $profile.name', (builtIn) => {
    const [membership] = analyzeMemberships([builtIn], [], user);
    const line = membershipSourceLine(membership);

    expect(line.caption).toBe('Managed by Okta');
    expect(line.description).toBe(
      "This is one of Okta's built-in groups. Okta manages who is in it, so nobody is added by hand or by a group rule.",
    );
    expect(line.proven).toBe(true);
    expect(membershipVerdict(membership)).toMatchObject({ label: 'Built-in', variant: 'neutral' });
    expect(isMembershipAttributionDeduced(membership)).toBe(false);
  });

  it('keeps its answer when Okta names no rule for it', () => {
    const [membership] = analyzeMemberships([everyone], [], user);
    const asked = withMembershipProvenance(membership, { state: 'no-rules' });

    expect(sourceLineLabel(membershipSourceLine(asked))).toBe('Managed by Okta');
    expect(membershipVerdict(asked).label).toBe('Built-in');
  });

  it('is answered by its type even when the rules could not be loaded', () => {
    const [membership] = unclassifiedMemberships([everyone]);

    expect(membershipVerdict(membership).label).toBe('Built-in');
  });

  it('is counted and filtered apart from the direct memberships', () => {
    const memberships = analyzeMemberships([everyone, administrators, namesake], [], user);

    expect(membershipSummaryLine(memberships)).toBe('1 direct · 2 built-in');
    expect(filterMemberships(memberships, '', 'direct').map((m) => m.group.id)).toEqual([
      namesake.id,
    ]);
    expect(filterMemberships(memberships, '', 'built-in').map((m) => m.group.id)).toEqual([
      everyone.id,
      administrators.id,
    ]);
  });
});

describe('a built-in group on the group page', () => {
  const identity = { id: everyone.id, name: 'Everyone', type: 'BUILT_IN' as const };
  const embedded = { ...user, id: '00uFAKE2', _embedded: { 'group-rules': [] } } as OktaUser;
  // One row Okta said nothing about, one where it named no rule.
  const members = [user, embedded];

  it('counts nobody as manual', () => {
    const breakdown = summarizeMemberSources(identity, members, []);

    expect(breakdown).toMatchObject({ total: 2, direct: 0, ruleBased: 0, builtIn: 2 });
  });

  it('offers one filter segment that holds every member', () => {
    const breakdown = summarizeMemberSources(identity, members, []);
    const index = buildMemberSourceIndex(identity, members, []);
    const context = toMemberSourceContext(breakdown, index);

    expect(context?.segments).toMatchObject([
      { key: 'builtIn', label: 'Managed by Okta', count: 2, percent: 100 },
    ]);
    expect(index.userIdsByBucket.get('builtIn')).toEqual(new Set([user.id, embedded.id]));
  });

  it('summarises the list row without a manual count', () => {
    const state = describeMemberSource(2, summarizeMemberSources(identity, members, []));

    expect(state.summary).toBe('Managed by Okta 2');
    expect(state.title).not.toMatch(MANUAL_CLAIM);
  });
});

describe('a built-in group in the comparison', () => {
  it.each([[[]], [null]])('is never "add the user manually" (rules: %j)', (rules) => {
    const [cause] = classifyAccessCauses({
      onlyCompared: analyzeMemberships([administrators], [], user),
      contextUser: user,
      rules,
    });

    expect(cause.remedy).toBe('built-in-managed');
  });
});
