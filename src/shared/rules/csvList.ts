/**
 * @module shared/rules/csvList
 * @description The lists comma-separated text reads as in an `Arrays.*` list slot, and the texts
 * a number joined to text reads as. See docs/rule-expression.md, "Readings".
 */

/**
 * The items comma-separated text reads as in an `Arrays.*` list slot: split at each comma,
 * each item trimmed and kept as text. A live org showed `'us, uk'` holding `"uk"` and
 * `'10, 20, 30'` not holding the number `10` (ADR 0039).
 *
 * @param text - The text in the list slot. **Untrusted.**
 * @returns The items, or `undefined` when a quote or an empty item leaves the list open: no
 *   observation covers either.
 */
export function csvItems(text: string): readonly string[] | undefined {
  if (text.includes('"') || text.includes("'")) return undefined;
  const items = text.split(',').map((item) => item.trim());
  return items.some((item) => item === '') ? undefined : items;
}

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
function typed(item: string): string | number | boolean | null {
  if (NUMBER_TEXT.test(item)) return Number(item);
  const lower = item.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (lower === 'null') return null;
  return item;
}

/**
 * The lists comma-separated text reads as in an `Arrays.*` slot other than
 * `Arrays.contains`: its trimmed items as text, and the same items with number, boolean and
 * null text typed. Okta's reference prints `Arrays.flatten('10, 20, 30, 40')` as a list of
 * numbers, and a live org kept the items text only in `Arrays.contains` (ADR 0039).
 *
 * @param text - The text in the list slot. **Untrusted.**
 * @returns The two lists, possibly identical, or `undefined` when a quote, an empty item or a
 *   number in a form Java may parse another way (`1e3`, `10d`, `0x1A`, `007`) leaves it open.
 */
export function csvListReadings(
  text: string,
): readonly (readonly (string | number | boolean | null)[])[] | undefined {
  const items = csvItems(text);
  if (!items || items.some(unsettledNumber)) return undefined;
  return [items, items.map(typed)];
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
