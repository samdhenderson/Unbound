/** Tests for the right-click hand-off: what text it carries, and that it is taken once. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONTEXT_REQUEST_TTL_MS,
  clearStaleContextRequests,
  lookupTextOf,
  onContextRequest,
  putContextRequest,
  takeContextRequest,
} from './contextRequest';

let stored: Record<string, unknown>;

beforeEach(() => {
  stored = {};
  vi.useRealTimers();
  vi.mocked(chrome.storage.session.get).mockImplementation((async (key: string | null) =>
    key === null ? { ...stored } : key in stored ? { [key]: stored[key] } : {}) as never);
  vi.mocked(chrome.storage.session.set).mockImplementation((async (items: object) => {
    Object.assign(stored, items);
  }) as never);
  vi.mocked(chrome.storage.session.remove).mockImplementation((async (keys: string | string[]) => {
    for (const key of [keys].flat()) delete stored[key];
  }) as never);
});

const REQUEST = { kind: 'find-user', text: 'ada@example.com', destination: 'unbound' } as const;

describe('lookupTextOf', () => {
  it.each([
    ['ada@example.com', 'ada@example.com'],
    ['  ada@example.com\n', 'ada@example.com'],
    ['Ada Lovelace <ada@example.com>.', 'ada@example.com'],
    ['Email: ada@example.com, thanks', 'ada@example.com'],
    ['mailto:ada@example.com.', 'ada@example.com'],
    ["o'brien@example.com", "o'brien@example.com"],
    ['ada@example.com ada@example.com', 'ada@example.com'],
    ['Ada\n Lovelace', 'Ada Lovelace'],
    ['ada@example.com or grace@example.com', 'ada@example.com or grace@example.com'],
  ])('reads %j as %j', (selection, text) => {
    expect(lookupTextOf(selection)).toBe(text);
  });

  it('has nothing to look up in an empty selection', () => {
    expect(lookupTextOf(undefined)).toBeNull();
    expect(lookupTextOf(' \n ')).toBeNull();
  });

  it('has nothing to look up in one character', () => {
    expect(lookupTextOf('a')).toBeNull();
  });

  it('picks no email out of a selection too long to read whole', () => {
    const long = `Hello ada@example.com ${'x'.repeat(2_000)} grace@example.com`;
    expect(lookupTextOf(long)).not.toBe('ada@example.com');
  });

  it('does not cut an emoji in half', () => {
    expect(lookupTextOf(`${'a'.repeat(99)}😀`)).toBe('a'.repeat(99));
  });

  it('caps text at 100 characters', () => {
    expect(lookupTextOf('a'.repeat(500))).toHaveLength(100);
  });
});

describe('the hand-off', () => {
  it('is taken once, by the window it was left for', async () => {
    await putContextRequest(3, REQUEST);

    expect(await takeContextRequest(4)).toBeNull();
    expect(await takeContextRequest(3)).toMatchObject(REQUEST);
    expect(await takeContextRequest(3)).toBeNull();
    expect(stored).toEqual({});
  });

  it('refuses and deletes a stale request', async () => {
    vi.useFakeTimers();
    await putContextRequest(3, REQUEST);
    vi.advanceTimersByTime(CONTEXT_REQUEST_TTL_MS + 1);

    expect(await takeContextRequest(3)).toBeNull();
    expect(stored).toEqual({});
  });

  it('refuses a malformed request', async () => {
    await putContextRequest(3, { ...REQUEST, destination: 'elsewhere' as never });
    expect(await takeContextRequest(3)).toBeNull();
  });

  it('refuses an id of the wrong kind', async () => {
    await putContextRequest(3, {
      kind: 'open-user',
      userId: '00gFAKE0000000000001',
      orgKey: 'https://example.okta.com',
    });
    expect(await takeContextRequest(3)).toBeNull();
  });

  it('sweeps only the stale requests', async () => {
    vi.useFakeTimers();
    await putContextRequest(3, REQUEST);
    vi.advanceTimersByTime(CONTEXT_REQUEST_TTL_MS + 1);
    await putContextRequest(4, REQUEST);
    stored.tab_state_rules = {};

    await clearStaleContextRequests();

    expect(Object.keys(stored)).toEqual(['context_request_4', 'tab_state_rules']);
  });

  it('tells a listener about its own window only, and not about the deletion', () => {
    const listener = vi.fn();
    vi.mocked(chrome.storage.onChanged.addListener).mockClear();
    onContextRequest(3, listener);
    const fire = vi.mocked(chrome.storage.onChanged.addListener).mock.calls[0][0];

    fire({ context_request_4: { newValue: REQUEST } }, 'session');
    fire({ context_request_3: { oldValue: REQUEST } }, 'session');
    fire({ context_request_3: { newValue: REQUEST } }, 'local');
    expect(listener).not.toHaveBeenCalled();

    fire({ context_request_3: { newValue: REQUEST } }, 'session');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
