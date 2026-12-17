/**
 * Tests for {@link readModeLock}: which verdicts the Profile pane names outside edit mode, through
 * the real gate wherever a verdict can be produced from a fixture.
 */
import { describe, it, expect } from 'vitest';
import { readModeLock } from './profileReadLocks';
import { attributeEditability, profileMastering } from './profileEditability';
import type { AttributeDescriptor } from './profileAttributes';
import type { OktaUserSchemaProperty } from '../../../shared/schemas/okta';
import type { OktaUser } from '../../../shared/types';

const user = (provider?: { type: string; name?: string }): OktaUser =>
  ({
    id: '00uFAKE0001',
    status: 'ACTIVE',
    profile: { login: 'user@example.com' },
    ...(provider ? { credentials: { provider } } : {}),
  }) as OktaUser;

const OKTA_USER = user({ type: 'OKTA' });

const described = (
  name: string,
  over: Partial<OktaUserSchemaProperty> = {},
): AttributeDescriptor => ({
  key: `profile.${name}`,
  name,
  label: name,
  kind: 'base',
  value: 'X',
  raw: 'X',
  isEmpty: false,
  property: { type: 'string', mutability: 'READ_WRITE', ...over },
});

const profileMastered = described('department', { master: { type: 'PROFILE_MASTER' } });
const login = described('login');
const source = (id: string, label: string) => ({ id, label, isProfileSource: true });

describe('readModeLock', () => {
  it('names the one profile source that owns a field', () => {
    const mastering = profileMastering([source('0oaFAKE1', 'Workday')], true);
    expect(readModeLock(attributeEditability(profileMastered, OKTA_USER, mastering))).toBe(
      'Locked · Workday',
    );
  });

  it('names every profile source when several reach the user', () => {
    const mastering = profileMastering(
      [source('0oaFAKE1', 'Workday'), source('0oaFAKE2', 'BambooHR')],
      true,
    );
    expect(readModeLock(attributeEditability(profileMastered, OKTA_USER, mastering))).toBe(
      'Locked · Workday or BambooHR',
    );
  });

  it('names nothing while the profile sources are unread, settled or not', () => {
    expect(readModeLock(attributeEditability(profileMastered, OKTA_USER, {}))).toBeUndefined();
    expect(
      readModeLock(attributeEditability(profileMastered, OKTA_USER, profileMastering([], false))),
    ).toBeUndefined();
  });

  it.each(['OVERRIDE', 'SOME_FUTURE_MODE'])(
    'names nothing for a field locked by its %s master type alone',
    (type) => {
      const verdict = attributeEditability(
        described('department', { master: { type } }),
        OKTA_USER,
        profileMastering([], true),
      );
      expect(verdict).toMatchObject({ editable: false, reason: 'externally-mastered' });
      expect(readModeLock(verdict)).toBeUndefined();
    },
  );

  it('names the directory on a directory user’s sign-in name, without repeating the row', () => {
    const verdict = attributeEditability(
      login,
      user({ type: 'ACTIVE_DIRECTORY', name: 'corp.example.com' }),
    );
    expect(readModeLock(verdict)).toBe('Locked · corp.example.com');
  });

  it('says an identity provider without naming it', () => {
    const verdict = attributeEditability(login, user({ type: 'FEDERATION', name: 'FEDERATION' }));
    expect(readModeLock(verdict)).toBe('Locked · an identity provider');
  });

  it('names nothing for an imported hash, which Okta checks', () => {
    const verdict = attributeEditability(login, user({ type: 'IMPORT' }));
    expect(verdict).toMatchObject({ editable: false, reason: 'account-mastered' });
    expect(readModeLock(verdict)).toBeUndefined();
  });

  it('names nothing when no password provider was reported', () => {
    const verdict = attributeEditability(login, user());
    expect(verdict).toMatchObject({ editable: false, reason: 'account-mastered' });
    expect(readModeLock(verdict)).toBeUndefined();
  });

  it('names nothing for an Okta-owned user', () => {
    const mastering = profileMastering([], true);
    expect(
      readModeLock(attributeEditability(profileMastered, OKTA_USER, mastering)),
    ).toBeUndefined();
    expect(readModeLock(attributeEditability(login, OKTA_USER, mastering))).toBeUndefined();
  });

  it.each(['system', 'read-only', 'write-only', 'unsupported-type', 'not-in-schema'] as const)(
    'names nothing for a %s lock, whatever its label says',
    (reason) => {
      expect(
        readModeLock({ editable: false, reason, explanation: 'Locked · Workday' }),
      ).toBeUndefined();
    },
  );
});
