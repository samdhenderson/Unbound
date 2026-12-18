import { describe, expect, it } from 'vitest';

import { csvListReadings, textRenderings } from './csvList';

describe('csvListReadings', () => {
  it('reads text as written, trimmed, and each typed', () => {
    expect(csvListReadings('10, 20,x')).toEqual([
      ['10', ' 20', 'x'],
      ['10', '20', 'x'],
      [10, ' 20', 'x'],
      [10, 20, 'x'],
    ]);
  });

  it('gives four equal lists when nothing is open', () => {
    const readings = csvListReadings('us,uk');
    expect(new Set(readings?.map((list) => JSON.stringify(list)))).toEqual(
      new Set(['["us","uk"]']),
    );
  });

  it('types true, false and null in any case', () => {
    expect(csvListReadings('TRUE,false,Null')?.[3]).toEqual([true, false, null]);
  });

  it.each([['a,,b'], [''], ['a, '], ['"a,b",c']])('leaves %j open', (text) => {
    expect(csvListReadings(text)).toBeUndefined();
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
