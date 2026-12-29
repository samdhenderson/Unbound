/** @module sidepanel/flows/matchText.test */
import { describe, expect, it } from 'vitest';
import { cutAround, findAnyCase } from './matchText';

const hitOf = (text: string, wanted: string) => {
  const span = findAnyCase(text, text.toLowerCase(), wanted);
  return span && text.slice(...span);
};

describe('findAnyCase', () => {
  it('gives the text as it was typed', () => {
    expect(hitOf('Add to Finance Team', 'finance')).toBe('Finance');
    expect(hitOf('Add to Finance Team', 'payroll')).toBeNull();
  });

  it('marks the right letters after one that lower-cases to more than one', () => {
    expect(hitOf('\u0130\u0130 Finance Team', 'finance')).toBe('Finance');
    expect(hitOf('\u0130\u0130 Finance', 'finance')).toBe('Finance');
  });
});

describe('cutAround', () => {
  const long = 'x'.repeat(50);

  it('keeps short text whole', () => {
    expect(cutAround('to Finance now', [3, 10])).toEqual({
      before: 'to ',
      hit: 'Finance',
      after: ' now',
    });
  });

  it.each([
    ['before', `${long}hit`, 50, [true, false]],
    ['after', `hit${long}`, 0, [false, true]],
    ['both', `${long}hit${long}`, 50, [true, true]],
  ])('puts an ellipsis only on the side it cut: %s', (_side, text, at, cut) => {
    const { before, hit, after } = cutAround(text, [at, at + 3]);
    expect(hit).toBe('hit');
    expect([before.startsWith('…'), after.endsWith('…')]).toEqual(cut);
    expect(before.length + after.length).toBeLessThan(90);
  });
});
