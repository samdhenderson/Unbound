/**
 * @module shared/rules/csvList
 * @description The lists comma-separated text reads as in an `Arrays.*` list slot, one per
 * reading Okta's reference leaves open. See docs/rule-expression.md, "Readings".
 */

/** One list item as a reading types it. */
export type CsvItem = string | number | boolean | null;

/** Decimal text every number parse reads the same way: no leading zero, at most 15 digits. */
const NUMBER_TEXT = /^-?(0|[1-9]\d{0,14})(\.\d{1,15})?$/;

/**
 * Text some Java number parse accepts that {@link NUMBER_TEXT} does not settle: a sign,
 * exponent, `d`/`f`/`l` suffix, hex, a leading zero, a bare point, `NaN` or `Infinity`.
 */
const LOOSE_NUMBER_TEXT =
  /^[+-]?(NaN|Infinity|0[xX][\da-fA-F]*(\.[\da-fA-F]*)?([pP][+-]?\d+)?[fFdDlL]?|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[fFdDlL]?)$/;

/** Whether a Java parse may read the item as a number this module cannot type for certain. */
function unsettledNumber(item: string): boolean {
  // `-0` is an Integer 0 or a Double -0.0, which Java's `equals` tells apart.
  return (LOOSE_NUMBER_TEXT.test(item) && !NUMBER_TEXT.test(item)) || /^-0(\.0+)?$/.test(item);
}

/** An item read as a number, boolean or null where its text is one. */
function typed(item: string): CsvItem {
  if (NUMBER_TEXT.test(item)) return Number(item);
  const lower = item.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (lower === 'null') return null;
  return item;
}

/**
 * The lists `text` reads as. Okta documents that comma-separated values are "converted into
 * arrays", not whether an item is trimmed or typed, so each list is one way of reading that:
 * split as written, trimmed, and either of those with number, boolean and null text typed.
 *
 * @param text - The text in the list slot. **Untrusted.**
 * @returns The lists, possibly identical, or `undefined` when a quote, an empty item or a number
 *   in a form Java may parse (`1e3`, `10d`, `0x1A`, `007`, `NaN`) leaves the list open.
 */
export function csvListReadings(text: string): readonly (readonly CsvItem[])[] | undefined {
  if (text.includes('"') || text.includes("'")) return undefined;
  const raw = text.split(',');
  const trimmed = raw.map((item) => item.trim());
  if (trimmed.some((item) => item === '' || unsettledNumber(item))) return undefined;
  return [raw, trimmed, raw.map(typed), trimmed.map(typed)];
}

/**
 * The items of comma-separated text every reading agrees on: no item is padded with spaces or
 * reads as a number, boolean or null, so all four {@link csvListReadings} lists are this one.
 *
 * @param text - The text in the list slot. **Untrusted.**
 * @returns The items, or `undefined` when the readings differ or leave the list open.
 */
export function settledCsvItems(text: string): readonly string[] | undefined {
  if (!csvListReadings(text)) return undefined;
  const items = text.split(',');
  return items.every((item) => item === item.trim() && typeof typed(item) === 'string')
    ? items
    : undefined;
}

/**
 * The texts a number or boolean joined to text with `+` reads as: SpEL's `String.valueOf`,
 * where a whole number may be an `Integer` (`5`) or a `Double` (`5.0`).
 *
 * @param value - The number or boolean joined.
 * @returns Its renderings, or `undefined` past the range where Java's `Double` prints the
 *   same digits as JavaScript.
 */
export function textRenderings(value: number | boolean): readonly string[] | undefined {
  if (typeof value === 'boolean') return [String(value)];
  const magnitude = Math.abs(value);
  if (!Number.isFinite(value) || magnitude >= 1e7) return undefined;
  if (Number.isInteger(value))
    return Object.is(value, -0) ? undefined : [String(value), `${value}.0`];
  return magnitude < 1e-3 ? undefined : [String(value)];
}
