/**
 * @module shared/contextRequest
 * @description The one-shot hand-off from a right-click to the side panel of the same window:
 * what was asked, held in memory until that panel takes it.
 *
 * @see docs/architecture.md
 */
import { z } from 'zod';
import { createLogger } from './utils/logger';
import { oktaIdKind, type OktaIdKind } from './utils/oktaId';

const log = createLogger('contextRequest');

/** `chrome.storage.session` keys are this plus a window id. */
const KEY_PREFIX = 'context_request_';

/** How long an untaken request stays good. */
export const CONTEXT_REQUEST_TTL_MS = 60_000;

/** The longest text a request carries: an Okta login is at most 100 characters. */
const MAX_TEXT_LENGTH = 100;

/** The shortest text the Users search sends. */
const MIN_TEXT_LENGTH = 2;

/** The most highlighted text read when looking for an email in it. */
const MAX_SELECTION_LENGTH = 2_000;

const EMAIL_RE = /[^\s<>()[\]{},;:"@]+@[^\s<>()[\]{},;:"@]+\.[^\s<>()[\]{},;:"@]+/g;

const idOf = (kind: OktaIdKind) => z.string().refine((id) => oktaIdKind(id) === kind);
const userId = idOf('user');
const groupId = idOf('group');
/** The org the ids belong to, from `oktaOrgKeyOf`. */
const orgKey = z.string().min(1);

const actionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('find-user'),
    text: z.string().trim().min(1).max(MAX_TEXT_LENGTH),
    destination: z.enum(['unbound', 'okta-admin']),
  }),
  z.object({ kind: z.literal('open-user'), userId, orgKey }),
  z.object({ kind: z.literal('open-group'), groupId, orgKey }),
  /** Without `withUserId`, the panel asks who to compare against. */
  z.object({
    kind: z.literal('compare-users'),
    userId,
    withUserId: userId.optional(),
    orgKey,
  }),
  z.object({ kind: z.literal('check-membership'), userId, groupId, orgKey }),
]);

const contextRequestSchema = actionSchema.and(z.object({ at: z.number() }));

/** What a right-click asks for. Highlighted text is PII: never log it. */
export type ContextAction = z.infer<typeof actionSchema>;

/** A right-click's request, as the panel receives it. */
export type ContextRequest = z.infer<typeof contextRequestSchema>;

const keyFor = (windowId: number) => `${KEY_PREFIX}${windowId}`;

function parseFresh(value: unknown): ContextRequest | null {
  const parsed = contextRequestSchema.safeParse(value);
  if (!parsed.success) return null;
  const age = Date.now() - parsed.data.at;
  return age >= 0 && age <= CONTEXT_REQUEST_TTL_MS ? parsed.data : null;
}

/**
 * The text to look up from what was highlighted: the one email in it when there is exactly
 * one, so `Ada <ada@example.com>.` works, else the text itself. `null` when too little is left to search for.
 */
export function lookupTextOf(selection: string | undefined): string | null {
  const whole = selection ?? '';
  const text = whole.slice(0, MAX_SELECTION_LENGTH).replace(/\s+/g, ' ').trim();
  // Past the limit the rest is unread, so "exactly one email" cannot be claimed.
  const searched = whole.length > MAX_SELECTION_LENGTH ? '' : text;
  const emails = new Set(
    (searched.match(EMAIL_RE) ?? []).map((email) => email.replace(/^['‘“]+|['’”.!?]+$/g, '')),
  );
  const [only] = emails;
  const found = emails.size === 1 ? only : text;
  // The cut must not leave half an emoji: a lone surrogate cannot be URL-encoded.
  const cut = found
    .slice(0, MAX_TEXT_LENGTH)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trim();
  return cut.length >= MIN_TEXT_LENGTH ? cut : null;
}

/** Leave a request for one window's panel, replacing any it has not taken. */
export async function putContextRequest(windowId: number, request: ContextAction): Promise<void> {
  try {
    await chrome.storage.session.set({ [keyFor(windowId)]: { ...request, at: Date.now() } });
  } catch {
    // Fixed string only: the request can hold highlighted text.
    log.error('Failed to store a right-click request');
  }
}

/** Take this window's request, deleting it. `null` when there is none, or it is stale. */
export async function takeContextRequest(windowId: number): Promise<ContextRequest | null> {
  try {
    const key = keyFor(windowId);
    const stored = await chrome.storage.session.get(key);
    if (stored?.[key] === undefined) return null;
    await chrome.storage.session.remove(key);
    return parseFresh(stored[key]);
  } catch {
    log.error('Failed to read a right-click request');
    return null;
  }
}

/** Call `listener` when a request is left for this window. Returns the unsubscribe. */
export function onContextRequest(windowId: number, listener: () => void): () => void {
  const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'session' && changes[keyFor(windowId)]?.newValue !== undefined) listener();
  };
  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}

/** Delete requests no panel took in time. */
export async function clearStaleContextRequests(): Promise<void> {
  try {
    const all = await chrome.storage.session.get(null);
    const stale = Object.keys(all).filter(
      (key) => key.startsWith(KEY_PREFIX) && parseFresh(all[key]) === null,
    );
    if (stale.length > 0) await chrome.storage.session.remove(stale);
  } catch {
    log.error('Failed to clear stale right-click requests');
  }
}
