/**
 * @module sidepanel/demo/profileSchema
 * @description The demo org's user profile schema, as Okta would answer
 * `GET /api/v1/meta/schemas/user/default`.
 *
 * @remarks
 * - The Profile pane's edit gate is deny-by-default (`profileEditability`), so an org that
 *   answers `null` here has every attribute locked and never shows `Edit`. The schema is
 *   fixture data for that reason.
 * - Every property declares `master: { type: 'OKTA' }` except `department` and `title`, which
 *   are `PROFILE_MASTER`: editable for a user with no profile-source app (most of the demo
 *   org), locked for the two sourced users ({@link module:sidepanel/demo/users}).
 * - `login` follows the account-mastering check: editable for a user whose
 *   `credentials.provider` is Okta, locked for the directory-mastered one.
 * - Fake org data only: no real attribute names beyond Okta's documented base set, no
 *   values, no org identifiers.
 *
 * @see docs/component-explorer.md
 */
import type { OktaUserProfileSchema, OktaUserSchemaProperty } from '../../shared/schemas/okta';

/** A writable string attribute, mastered by Okta. The shape most of the base set takes. */
const text = (
  title: string,
  required = false,
  master: 'OKTA' | 'PROFILE_MASTER' = 'OKTA',
): OktaUserSchemaProperty => ({
  title,
  type: 'string',
  mutability: 'READ_WRITE',
  required,
  master: { type: master },
});

/** A writable attribute with a fixed set of labelled values. Renders as a select. */
const choice = (title: string, values: readonly string[]): OktaUserSchemaProperty => ({
  title,
  type: 'string',
  mutability: 'READ_WRITE',
  required: false,
  enum: [...values],
  master: { type: 'OKTA' },
});

/**
 * Okta's base profile attributes, as this org defines them. A subset, because a
 * Profile pane of thirty blanks reads as an empty account. `manager` and
 * `mobilePhone` are carried but empty on purpose: an attribute the org defines
 * and nobody filled in is a real state, distinct from one the schema never
 * mentioned.
 */
const BASE: Record<string, OktaUserSchemaProperty> = {
  login: {
    title: 'Username',
    type: 'string',
    mutability: 'READ_WRITE',
    required: true,
    master: { type: 'OKTA' },
  },
  email: text('Primary email', true),
  secondEmail: text('Secondary email'),
  firstName: text('First name', true),
  lastName: text('Last name', true),
  displayName: text('Display name'),
  title: text('Title', false, 'PROFILE_MASTER'),
  userType: text('User type'),
  department: text('Department', false, 'PROFILE_MASTER'),
  organization: text('Organization'),
  manager: text('Manager'),
  mobilePhone: text('Mobile phone'),
  city: text('City'),
  state: text('State'),
  countryCode: choice('Country code', ['US', 'GB', 'DE', 'IE', 'CA', 'AU']),
};

/**
 * The org's own attributes. `employeeType` is not in Okta's base set and the
 * demo org's rules key on it (`RULE_FED`'s contractor exclusions). Declared as a
 * choice so the pane renders a select, putting "picked from a list" on camera
 * beside `department`, which is typed freely.
 */
const CUSTOM: Record<string, OktaUserSchemaProperty> = {
  employeeType: choice('Employee type', ['FULL_TIME', 'PART_TIME', 'CONTRACTOR', 'INTERN']),
};

/** The whole schema, in the shape `oktaUserProfileSchemaSchema` validates. */
export const DEMO_USER_PROFILE_SCHEMA: OktaUserProfileSchema = {
  id: 'https://example.okta.com/meta/schemas/user/default',
  name: 'user',
  definitions: {
    base: { id: '#base', type: 'object', properties: BASE, required: ['login'] },
    custom: { id: '#custom', type: 'object', properties: CUSTOM, required: [] },
  },
};
