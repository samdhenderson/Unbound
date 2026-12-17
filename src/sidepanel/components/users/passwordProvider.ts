/**
 * @module sidepanel/components/users/passwordProvider
 * @description Who checks a user's password, from Okta's `credentials.provider`. It is not who
 * owns the profile. See docs/claims.md.
 */
import type { OktaUser } from '../../../shared/types';

/** Which kind of provider checks the password; the lock label is built from it. */
export type PasswordProviderKind = 'okta' | 'directory' | 'identity-provider' | 'import' | 'other';

/** The fact the Profile pane shows and the sign-in-name lock label repeats. */
export interface PasswordProviderFact {
  readonly kind: PasswordProviderKind;
  /** The name of whoever checks the password. */
  readonly value: string;
  /** Smaller text after the value on the same line, present only when the value alone would mislead. */
  readonly note?: string;
}

/** `ACTIVE_DIRECTORY` → `Active Directory`; an unrecognized token still reads as prose. */
export function humanizeSource(token: string): string {
  const words = token
    .split(/[_\s-]+/)
    .filter((word) => word !== '')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
  return words.length > 0 ? words.join(' ') : token;
}

/**
 * The password-provider fact for a user, or `undefined` when Okta reported no type: absence is
 * not a claim. `name` is printed only for the two directory types, where Okta documents it.
 */
export function passwordProviderFact(
  user: Pick<OktaUser, 'credentials'>,
): PasswordProviderFact | undefined {
  const provider = user.credentials?.provider;
  const type = provider?.type?.trim();
  if (type === undefined || type === '') return undefined;
  const name = provider?.name?.trim();
  const named = (fallback: string): PasswordProviderFact => ({
    kind: 'directory',
    value: name !== undefined && name !== '' ? name : fallback,
  });

  switch (type) {
    case 'OKTA':
      return { kind: 'okta', value: 'Okta' };
    case 'ACTIVE_DIRECTORY':
      return named('Active Directory');
    case 'LDAP':
      return named('LDAP');
    case 'FEDERATION':
    case 'SOCIAL':
      return { kind: 'identity-provider', value: 'An identity provider' };
    case 'IMPORT':
      return { kind: 'import', value: 'Okta', note: 'Password imported as a hash' };
    default:
      return { kind: 'other', value: humanizeSource(type) };
  }
}
