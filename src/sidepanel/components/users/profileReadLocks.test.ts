/**
 * Tests for {@link readModeLock}: which verdicts the Profile pane names outside edit mode.
 */
import { describe, it, expect } from 'vitest';
import { readModeLock } from './profileReadLocks';
import type { AttributeEditability } from './profileEditability';

const lock = (over: Partial<Extract<AttributeEditability, { editable: false }>>) =>
  ({ editable: false, reason: 'externally-mastered', explanation: 'Locked · X', ...over }) as const;

describe('readModeLock', () => {
  it('names a lock an outside source holds', () => {
    const verdict = lock({ explanation: 'Locked · Workday', source: 'Workday' });
    expect(readModeLock(verdict, false)).toEqual(verdict);
  });

  it('names an imported password hash on the sign-in name', () => {
    const verdict = lock({
      reason: 'account-mastered',
      explanation: 'Password imported as a hash',
    });
    expect(readModeLock(verdict, true)).toEqual(verdict);
  });

  it('names nothing for an editable attribute', () => {
    expect(
      readModeLock({ editable: true, control: 'text', required: false }, true),
    ).toBeUndefined();
  });

  it.each(['system', 'read-only', 'write-only', 'unsupported-type', 'not-in-schema'] as const)(
    'names nothing for a %s lock, whatever its label says',
    (reason) => {
      expect(readModeLock(lock({ reason, explanation: 'Locked · Workday' }), true)).toBeUndefined();
    },
  );

  it('withholds a lock held for unread profile sources until the read settles', () => {
    const verdict = lock({ missing: 'profile-sources' });
    expect(readModeLock(verdict, false)).toBeUndefined();
    expect(readModeLock(verdict, true)).toEqual(verdict);
  });

  it('never names a lock held for an unreported password provider', () => {
    const verdict = lock({ reason: 'account-mastered', missing: 'password-provider' });
    expect(readModeLock(verdict, true)).toBeUndefined();
  });
});
