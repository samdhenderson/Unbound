import { describe, it, expect } from 'vitest';
import {
  isOktaUrl,
  isWorkflowsUrl,
  oktaAdminEntityUrl,
  oktaOrgKeyOf,
  oktaOriginOf,
  workflowsFlowUrl,
  workflowsOriginFor,
} from './oktaUrl';

describe('isOktaUrl', () => {
  it('matches commercial, preview, and EMEA Okta domains', () => {
    expect(isOktaUrl('https://acme.okta.com/app/UserHome')).toBe(true);
    expect(isOktaUrl('https://acme.oktapreview.com/admin')).toBe(true);
    expect(isOktaUrl('https://acme.okta-emea.com/')).toBe(true);
  });

  it('rejects non-Okta URLs', () => {
    expect(isOktaUrl('https://example.com')).toBe(false);
    expect(isOktaUrl('https://notokta.evil.com')).toBe(false);
  });

  it('rejects lookalike hosts and URLs that merely contain an Okta domain', () => {
    expect(isOktaUrl('https://okta.com.evil.com/')).toBe(false);
    expect(isOktaUrl('https://evilokta.com/')).toBe(false);
    expect(isOktaUrl('https://evil.com/?redirect=okta.com')).toBe(false);
    expect(isOktaUrl('https://evil.com/acme.okta.com')).toBe(false);
  });

  it('refuses Okta’s own public sites, which are no one’s org', () => {
    for (const host of ['www', 'help', 'support', 'developer', 'login']) {
      expect(isOktaUrl(`https://${host}.okta.com/article`)).toBe(false);
      expect(oktaOriginOf(`https://${host}.okta.com/article`)).toBeNull();
    }
    expect(isOktaUrl('https://helpdesk.okta.com/admin')).toBe(true);
  });

  it('accepts the bare Okta apex domains', () => {
    expect(isOktaUrl('https://okta.com/')).toBe(true);
    expect(isOktaUrl('https://oktapreview.com/')).toBe(true);
  });

  it('rejects non-HTTPS and unparseable input', () => {
    expect(isOktaUrl('http://acme.okta.com/admin')).toBe(false);
    expect(isOktaUrl('acme.okta.com')).toBe(false);
    expect(isOktaUrl('not a url')).toBe(false);
  });

  it('tolerates null/undefined/empty input', () => {
    expect(isOktaUrl(null)).toBe(false);
    expect(isOktaUrl(undefined)).toBe(false);
    expect(isOktaUrl('')).toBe(false);
  });
});

describe('Okta Workflows hosts', () => {
  it('is a Workflows site and not an Okta org', () => {
    for (const host of ['acme.workflows.okta.com', 'acme.workflows.oktapreview.com']) {
      expect(isWorkflowsUrl(`https://${host}/app/folders`)).toBe(true);
      expect(isOktaUrl(`https://${host}/app/folders`)).toBe(false);
      expect(oktaOriginOf(`https://${host}/app/folders`)).toBeNull();
    }
  });

  it('is not claimed by an org, a lookalike or a path that names Workflows', () => {
    for (const url of [
      'https://acme.okta.com/workflows.okta.com',
      'https://workflows-acme.okta.com/',
      'https://acme.workflows.okta.com.evil.example/',
      'http://acme.workflows.okta.com/',
      'not a url',
      undefined,
    ]) {
      expect(isWorkflowsUrl(url)).toBe(false);
    }
    expect(isOktaUrl('https://workflows-acme.okta.com/')).toBe(true);
  });

  it('derives the Workflows origin from the org or its admin host', () => {
    expect(workflowsOriginFor('https://acme.okta.com')).toBe('https://acme.workflows.okta.com');
    expect(workflowsOriginFor('https://acme-admin.okta.com')).toBe(
      'https://acme.workflows.okta.com',
    );
  });

  it('withholds the Workflows origin for any host it is not known for', () => {
    for (const bad of [
      'https://acme.oktapreview.com',
      'https://acme.okta-emea.com',
      'https://okta.com',
      'https://a.b.okta.com',
      'https://acme.workflows.okta.com',
      'https://acme.okta.com/admin',
      'https://acme.okta.com:8443',
      'https://acme.okta.com.evil.example',
      null,
    ]) {
      expect(workflowsOriginFor(bad)).toBeNull();
    }
  });

  it('links to a flow only from a Workflows origin and a one-segment id', () => {
    const origin = 'https://acme.workflows.okta.com';
    expect(workflowsFlowUrl(origin, 'flow-FAKE_1')).toBe(`${origin}/app/flows/flow-FAKE_1`);
    expect(workflowsFlowUrl(origin, '../logout')).toBeNull();
    expect(workflowsFlowUrl(origin, '')).toBeNull();
    expect(workflowsFlowUrl(`${origin}/app`, 'flow-FAKE_1')).toBeNull();
    expect(workflowsFlowUrl('https://acme.okta.com', 'flow-FAKE_1')).toBeNull();
    expect(workflowsFlowUrl(null, 'flow-FAKE_1')).toBeNull();
  });

  it('reads the admin host as the org it administers', () => {
    expect(oktaOrgKeyOf('https://acme-admin.okta.com/admin')).toBe('https://acme.okta.com');
    expect(oktaOrgKeyOf('https://acme.okta.com/admin')).toBe('https://acme.okta.com');
    expect(oktaOrgKeyOf('https://acme.workflows.okta.com/')).toBeNull();
  });
});

describe('oktaAdminEntityUrl', () => {
  const origin = 'https://acme.okta.com';

  it("opens an app's Assignments tab only from a validated origin, id and type key", () => {
    const app = { type: 'app' as const, id: '0oaFAKE0000000000001', name: 'acme_crm' };
    expect(oktaAdminEntityUrl(origin, { ...app, tab: 'assignments' })).toBe(
      `${origin}/admin/app/acme_crm/instance/0oaFAKE0000000000001/#tab-assignments`,
    );
    // A malformed id, a type key carrying a path, or a non-Okta origin builds nothing.
    expect(oktaAdminEntityUrl(origin, { ...app, id: '0oa1/../x', tab: 'assignments' })).toBeNull();
    expect(
      oktaAdminEntityUrl(origin, { ...app, id: ' 0oaFAKE0000000000001\n', tab: 'assignments' }),
    ).toBeNull();
    expect(
      oktaAdminEntityUrl(origin, { ...app, id: '00gFAKE0000000000001', tab: 'assignments' }),
    ).toBeNull();
    expect(oktaAdminEntityUrl(origin, { ...app, name: 'a/../b', tab: 'assignments' })).toBeNull();
    expect(
      oktaAdminEntityUrl('https://okta.com.evil.example', { ...app, tab: 'assignments' }),
    ).toBeNull();
    expect(oktaAdminEntityUrl(`${origin}/admin`, { ...app, tab: 'assignments' })).toBeNull();
  });

  it('builds the per-entity admin deep links', () => {
    expect(oktaAdminEntityUrl(origin, { type: 'group', id: '00g1' })).toBe(
      `${origin}/admin/group/00g1`,
    );
    expect(oktaAdminEntityUrl(origin, { type: 'user', id: '00u1' })).toBe(
      `${origin}/admin/user/profile/view/00u1`,
    );
  });

  // The app route is keyed by the app TYPE, not by the instance id twice:
  // `/admin/app/0oa1/instance/0oa1` is an error page for every app in the org.
  it('keys the app route on the app type key, not the instance id', () => {
    expect(oktaAdminEntityUrl(origin, { type: 'app', id: '0oa1', name: 'salesforce' })).toBe(
      `${origin}/admin/app/salesforce/instance/0oa1`,
    );
  });

  it('withholds the app link when the org reported no app type key', () => {
    expect(oktaAdminEntityUrl(origin, { type: 'app', id: '0oa1', name: undefined })).toBeNull();
    expect(oktaAdminEntityUrl(origin, { type: 'app', id: '0oa1', name: null })).toBeNull();
  });

  it('builds no link from an id or type key that is not one path segment', () => {
    for (const id of ['../../logout', '00g1/../x', '00g1#frag', '00g1?x=1', '00g 1', '..']) {
      expect(oktaAdminEntityUrl(origin, { type: 'group', id })).toBeNull();
      expect(oktaAdminEntityUrl(origin, { type: 'user', id })).toBeNull();
      expect(oktaAdminEntityUrl(origin, { type: 'app', id, name: 'salesforce' })).toBeNull();
    }
    expect(oktaAdminEntityUrl(origin, { type: 'app', id: '0oa1', name: '../x' })).toBeNull();
  });

  it('keeps the hyphen a custom app type key can carry', () => {
    expect(oktaAdminEntityUrl(origin, { type: 'app', id: '0oa1', name: 'dev-123_myapp_1' })).toBe(
      `${origin}/admin/app/dev-123_myapp_1/instance/0oa1`,
    );
  });

  it('builds no link from an origin that does not parse as an Okta org', () => {
    for (const bad of [
      'https://okta.com.evil.com',
      'https://evil.example.com',
      `${origin}/admin`,
    ]) {
      expect(oktaAdminEntityUrl(bad, { type: 'group', id: '00g1' })).toBeNull();
      expect(oktaAdminEntityUrl(bad, { type: 'user', id: '00u1' })).toBeNull();
      expect(oktaAdminEntityUrl(bad, { type: 'app', id: '0oa1', name: 'salesforce' })).toBeNull();
    }
  });

  it('returns null when the origin or id is missing', () => {
    expect(oktaAdminEntityUrl(null, { type: 'group', id: '00g1' })).toBeNull();
    expect(oktaAdminEntityUrl(undefined, { type: 'user', id: '00u1' })).toBeNull();
    expect(oktaAdminEntityUrl(origin, { type: 'group', id: null })).toBeNull();
    expect(oktaAdminEntityUrl(origin, { type: 'user', id: undefined })).toBeNull();
    expect(oktaAdminEntityUrl(origin, { type: 'app', id: null, name: 'salesforce' })).toBeNull();
  });
});
