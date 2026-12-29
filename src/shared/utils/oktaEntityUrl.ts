/**
 * @module shared/utils/oktaEntityUrl
 * @description Reads which user or group an Okta admin URL is about. Reach for it when all
 * there is to go on is a link or a page address.
 *
 * @see docs/architecture.md
 */
import { oktaIdKind } from './oktaId';
import { oktaOrgKeyOf } from './oktaUrl';

/** A user or group named by a URL, and the org it belongs to. */
export interface OktaUrlEntity {
  kind: 'user' | 'group';
  id: string;
  /** From `oktaOrgKeyOf`: the admin and plain hosts are one org. */
  orgKey: string;
}

/** Each kind's admin routes; the id is the first segment after one. */
const ROUTES = [
  ['user', /^\/admin\/(?:user\/profile\/view|user\/profile|users?|directory\/people)\/([^/]+)/],
  ['group', /^\/admin\/groups?\/([^/]+)/],
] as const;

/**
 * The user or group an Okta admin URL is about. The host is parsed, never substring-matched,
 * and the id must be well formed and of the route's own kind; anything else is `null`.
 */
export function oktaEntityOf(url: string | null | undefined): OktaUrlEntity | null {
  const orgKey = oktaOrgKeyOf(url);
  if (!url || orgKey === null) return null;
  const { pathname } = new URL(url);
  for (const [kind, route] of ROUTES) {
    const id = route.exec(pathname)?.[1];
    if (id && oktaIdKind(id) === kind) return { kind, id, orgKey };
  }
  return null;
}
