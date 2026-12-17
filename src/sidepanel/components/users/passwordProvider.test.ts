/**
 * @module sidepanel/components/users/passwordProvider.test
 * @description Every branch of the password-provider mapping.
 */
import { describe, it, expect } from 'vitest';
import { passwordProviderFact } from './passwordProvider';

const fact = (provider?: { type?: string; name?: string }) =>
  passwordProviderFact(provider ? { credentials: { provider } } : {});

describe('passwordProviderFact', () => {
  it('says Okta for an Okta-checked password', () => {
    expect(fact({ type: 'OKTA' })).toEqual({ kind: 'okta', value: 'Okta' });
  });

  it('names an Active Directory or LDAP provider, else the directory kind', () => {
    expect(fact({ type: 'ACTIVE_DIRECTORY', name: 'corp.example.com' })).toEqual({
      kind: 'directory',
      value: 'corp.example.com',
    });
    expect(fact({ type: 'ACTIVE_DIRECTORY' })).toEqual({
      kind: 'directory',
      value: 'Active Directory',
    });
    expect(fact({ type: 'ACTIVE_DIRECTORY', name: '  ' })).toEqual({
      kind: 'directory',
      value: 'Active Directory',
    });
    expect(fact({ type: 'LDAP', name: 'ldap.example.com' })).toEqual({
      kind: 'directory',
      value: 'ldap.example.com',
    });
    expect(fact({ type: 'LDAP', name: '' })).toEqual({ kind: 'directory', value: 'LDAP' });
  });

  it('never prints the name of a federation or social provider', () => {
    expect(fact({ type: 'FEDERATION', name: 'FEDERATION' })).toEqual({
      kind: 'identity-provider',
      value: 'An identity provider',
    });
    expect(fact({ type: 'SOCIAL', name: 'GOOGLE' })).toEqual({
      kind: 'identity-provider',
      value: 'An identity provider',
    });
  });

  it('says Okta with a note for an imported hash', () => {
    expect(fact({ type: 'IMPORT' })).toEqual({
      kind: 'import',
      value: 'Okta',
      note: 'Password imported as a hash',
    });
  });

  it('makes no claim when the type is absent or blank', () => {
    expect(fact()).toBeUndefined();
    expect(passwordProviderFact({ credentials: {} })).toBeUndefined();
    expect(fact({ name: 'corp.example.com' })).toBeUndefined();
    expect(fact({ type: '' })).toBeUndefined();
    expect(fact({ type: '   ' })).toBeUndefined();
  });

  it('humanizes a type Okta adds later rather than dropping it', () => {
    expect(fact({ type: 'SOME_FUTURE_IDP' })).toEqual({ kind: 'other', value: 'Some Future Idp' });
  });
});
