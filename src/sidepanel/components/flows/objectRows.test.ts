/** @module sidepanel/components/flows/objectRows.test */
import { describe, expect, it } from 'vitest';
import { objectRows, type ObjectRow } from './objectRows';

const outline = (rows: ObjectRow[]): unknown[] =>
  rows.map(({ name, value, rows: inside }) => [
    name,
    value?.kind === 'text' ? value.text : null,
    ...outline(inside),
  ]);
const rowsOf = (...names: string[]) =>
  outline(
    objectRows(
      names.map((rowName, at) => ({
        key: `k${at}`,
        label: rowName,
        rowName,
        value: { kind: 'text', text: String(at) },
      })),
    ),
  );

describe('objectRows', () => {
  it('gathers dotted names under one parent, where the first of them was', () => {
    expect(rowsOf('profile.team', 'id', 'profile.manager.email')).toEqual([
      ['profile', null, ['team', '0'], ['manager', null, ['email', '2']]],
      ['id', '1'],
    ]);
  });

  it('loses no value when a name is also a parent, or is typed twice', () => {
    expect(rowsOf('a.b', 'a', 'a')).toEqual([
      ['a', '1', ['b', '0']],
      ['a', '2'],
    ]);
    expect(rowsOf('a', 'a.b')).toEqual([['a', '0', ['b', '1']]]);
  });

  it('leaves a name with an empty part as typed', () => {
    expect(rowsOf('.team', 'a..b', '')).toEqual([
      ['.team', '0'],
      ['a..b', '1'],
      ['', '2'],
    ]);
  });
});
