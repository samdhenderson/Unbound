import { describe, it, expect } from 'vitest';
import { toGroupSummary, withSourceAppName, type RawOktaGroup } from './groupSummary';

const base: RawOktaGroup = { id: 'g1', type: 'OKTA_GROUP', profile: { name: 'Engineering' } };

describe('toGroupSummary', () => {
  it('reads memberCount from _embedded.stats.usersCount', () => {
    expect(toGroupSummary({ ...base, _embedded: { stats: { usersCount: 42 } } }).memberCount).toBe(
      42,
    );
    // A read zero is a real answer: the group is empty.
    expect(toGroupSummary({ ...base, _embedded: { stats: { usersCount: 0 } } }).memberCount).toBe(
      0,
    );
  });

  it('carries an unread member count as null, not 0, when the group has no _embedded.stats', () => {
    expect(toGroupSummary(base).memberCount).toBeNull();
    expect(toGroupSummary({ ...base, _embedded: {} }).memberCount).toBeNull();
  });

  it('falls back to the id when the profile name is missing', () => {
    expect(toGroupSummary({ id: 'g9', type: 'OKTA_GROUP' }).name).toBe('g9');
    expect(toGroupSummary(base).name).toBe('Engineering');
  });

  it('passes the description through and sets the fixed hasRules/ruleCount/selected fields', () => {
    const s = toGroupSummary({ ...base, profile: { name: 'Eng', description: 'the eng group' } });
    expect(s.description).toBe('the eng group');
    expect(s).toMatchObject({ hasRules: false, ruleCount: 0, selected: false });
  });

  it('revives lastUpdated/created/lastMembershipUpdated ISO strings into Date instances', () => {
    const s = toGroupSummary({
      ...base,
      lastUpdated: '2026-01-02T03:04:05Z',
      created: '2025-01-01T00:00:00Z',
      lastMembershipUpdated: '2026-02-03T04:05:06Z',
    });
    expect(s.lastUpdated).toBeInstanceOf(Date);
    expect(s.created).toBeInstanceOf(Date);
    expect(s.lastMembershipUpdated).toBeInstanceOf(Date);
    expect(s.lastUpdated?.toISOString()).toBe('2026-01-02T03:04:05.000Z');
    expect(s.lastMembershipUpdated?.toISOString()).toBe('2026-02-03T04:05:06.000Z');
  });

  it('keeps the two update clocks separate rather than aliasing one to the other', () => {
    // A group's profile clock and roster clock move independently, so the mapper
    // carries both, distinctly.
    const s = toGroupSummary({
      ...base,
      lastUpdated: '2026-08-01T00:00:00Z',
      lastMembershipUpdated: '2023-01-01T00:00:00Z',
    });
    expect(s.lastUpdated?.toISOString()).toBe('2026-08-01T00:00:00.000Z');
    expect(s.lastMembershipUpdated?.toISOString()).toBe('2023-01-01T00:00:00.000Z');
  });

  it('leaves the date fields undefined when absent', () => {
    const s = toGroupSummary(base);
    expect(s.lastUpdated).toBeUndefined();
    expect(s.created).toBeUndefined();
    // Absent rather than defaulted: inventing a value would date a roster that
    // was never reported.
    expect(s.lastMembershipUpdated).toBeUndefined();
  });

  it('for APP_GROUP: derives sourceAppId from the _links.apps href', () => {
    const s = toGroupSummary({
      id: 'g2',
      type: 'APP_GROUP',
      profile: { name: 'App Group' },
      _links: { apps: { href: 'https://x.okta.com/api/v1/apps/0oaABC/groups' } },
    });
    expect(s.sourceAppId).toBe('0oaABC');
    expect(s.sourceAppName).toBeUndefined();
  });

  it('for APP_GROUP: source.id overrides the href-derived id, and source.name surfaces only when it differs', () => {
    const withName = toGroupSummary({
      id: 'g2',
      type: 'APP_GROUP',
      profile: { name: 'App Group' },
      _links: { apps: { href: '/api/v1/apps/hrefId/groups' } },
      source: { id: 'srcId', name: 'Salesforce' },
    });
    expect(withName.sourceAppId).toBe('srcId');
    expect(withName.sourceAppName).toBe('Salesforce');

    const nameEqualsId = toGroupSummary({
      id: 'g2',
      type: 'APP_GROUP',
      profile: { name: 'App Group' },
      source: { id: 'srcId', name: 'srcId' },
    });
    expect(nameEqualsId.sourceAppId).toBe('srcId');
    expect(nameEqualsId.sourceAppName).toBeUndefined();
  });

  it('ignores a source or href that is not the shape Okta documents, without throwing', () => {
    const malformed = {
      ...base,
      type: 'APP_GROUP',
      _links: { apps: { href: { not: 'a string' } } },
      source: { id: { not: 'a string' }, name: 42 },
    } as unknown as RawOktaGroup;

    const summary = toGroupSummary(malformed);

    expect(summary.sourceAppId).toBeUndefined();
    expect(summary.sourceAppName).toBeUndefined();
  });

  it('keeps the href id when source is present but carries no usable id', () => {
    const summary = toGroupSummary({
      ...base,
      type: 'APP_GROUP',
      _links: { apps: { href: '/api/v1/apps/0oaFAKEhref/groups' } },
      source: 'not-an-object',
    } as unknown as RawOktaGroup);

    expect(summary.sourceAppId).toBe('0oaFAKEhref');
  });

  it('ignores _links/source for non-APP_GROUP types', () => {
    const s = toGroupSummary({
      id: 'g3',
      type: 'OKTA_GROUP',
      _links: { apps: { href: '/api/v1/apps/nope/groups' } },
      source: { id: 'nope' },
    });
    expect(s.sourceAppId).toBeUndefined();
    expect(s.sourceAppName).toBeUndefined();
  });
});

describe('toGroupSummary directory fields', () => {
  const dn = 'CN=Engineering-EU,OU=Groups,DC=corp,DC=example,DC=com';

  it('carries the directory fields of an app group that parse, and drops the rest', () => {
    const summary = toGroupSummary({
      id: '00gFAKEad',
      type: 'APP_GROUP',
      source: { id: '0oaFAKEad' },
      profile: { name: 'Engineering-EU', dn, samAccountName: 'Engineering-EU', objectSid: 7 },
    });
    expect(summary.directory).toEqual({ dn, samAccountName: 'Engineering-EU' });
  });

  it('omits directory when no field parses, and for a group Okta owns', () => {
    expect(
      toGroupSummary({ id: 'g', type: 'APP_GROUP', profile: { name: 'Design-Files' } }),
    ).not.toHaveProperty('directory');
    expect(
      toGroupSummary({ id: 'g', type: 'OKTA_GROUP', profile: { name: 'Eng', dn } }),
    ).not.toHaveProperty('directory');
  });

  it('is set on a live-search hit as on a walk row', () => {
    expect(
      toGroupSummary({ id: 'g', type: 'APP_GROUP', profile: { name: 'Eng', dn } }).directory,
    ).toEqual({ dn });
  });
});

describe('toGroupSummary on a live-search hit', () => {
  it('carries an unread member count as null, not 0, when the hit has no _embedded.stats', () => {
    expect(toGroupSummary(base).memberCount).toBeNull();
  });

  it('maps the shared fields like a walk row', () => {
    const s = toGroupSummary({
      ...base,
      _embedded: { stats: { usersCount: 7 } },
      lastUpdated: '2026-01-02T00:00:00Z',
      lastMembershipUpdated: '2026-03-04T00:00:00Z',
    });
    expect(s).toMatchObject({
      id: 'g1',
      name: 'Engineering',
      memberCount: 7,
      hasRules: false,
      ruleCount: 0,
      selected: false,
    });
    expect(s.lastUpdated).toBeInstanceOf(Date);
    // A live hit carries the roster clock too.
    expect(s.lastMembershipUpdated?.toISOString()).toBe('2026-03-04T00:00:00.000Z');
  });

  it("keeps an APP_GROUP hit's source app", () => {
    const s = toGroupSummary({
      id: 'g2',
      type: 'APP_GROUP',
      profile: { name: 'App Group' },
      _links: { apps: { href: '/api/v1/apps/0oaABC/groups' } },
      source: { id: 'srcId', name: 'Salesforce' },
    });
    expect(s.sourceAppId).toBe('srcId');
    expect(s.sourceAppName).toBe('Salesforce');
  });
});

describe('withSourceAppName', () => {
  const appGroup = toGroupSummary({
    id: 'g3',
    type: 'APP_GROUP',
    profile: { name: 'App Group' },
    source: { id: '0oaFAKEsf' },
  });
  const labels = new Map([['0oaFAKEsf', 'Salesforce']]);

  it("names the source from the app inventory when Okta's response did not", () => {
    expect(withSourceAppName(appGroup, labels).sourceAppName).toBe('Salesforce');
  });

  it("keeps Okta's own source name, and names nothing for a group with no source", () => {
    const named = { ...appGroup, sourceAppName: 'Salesforce EU' };
    expect(withSourceAppName(named, labels).sourceAppName).toBe('Salesforce EU');
    expect(withSourceAppName(toGroupSummary(base), labels).sourceAppName).toBeUndefined();
  });

  it('names nothing when the label is only the id', () => {
    expect(
      withSourceAppName(appGroup, new Map([['0oaFAKEsf', '0oaFAKEsf']])).sourceAppName,
    ).toBeUndefined();
  });
});
