import { describe, expect, it } from 'vitest';

import { csvItems, textRenderings } from './csvList';

// ADR 0039 tests 21, 22 and 33: items are trimmed and stay text.
describe('csvItems', () => {
  it('splits at each comma and trims each item', () => {
    expect(csvItems('10, 20,x')).toEqual(['10', '20', 'x']);
    expect(csvItems('us, uk')).toEqual(['us', 'uk']);
  });

  it('keeps number, boolean and null text as text', () => {
    expect(csvItems('TRUE,false,Null,1e3')).toEqual(['TRUE', 'false', 'Null', '1e3']);
  });

  it.each([['a,,b'], [''], ['a, '], ['"a,b",c']])('leaves %j open', (text) => {
    expect(csvItems(text)).toBeUndefined();
  });
});

describe('textRenderings', () => {
  it('renders a whole number as an Integer and as a Double', () => {
    expect(textRenderings(42)).toEqual(['42', '42.0']);
    expect(textRenderings(-3)).toEqual(['-3', '-3.0']);
  });

  it('renders a fraction once, and a boolean as Java does', () => {
    expect(textRenderings(1.5)).toEqual(['1.5']);
    expect(textRenderings(true)).toEqual(['true']);
  });

  it.each([[1e7], [-0], [0.0001], [Number.NaN], [Number.POSITIVE_INFINITY]])(
    'withholds %s, where Java and JavaScript print different digits',
    (value) => {
      expect(textRenderings(value)).toBeUndefined();
    },
  );
});
