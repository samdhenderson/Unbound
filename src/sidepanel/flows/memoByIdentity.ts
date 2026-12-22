/**
 * @module sidepanel/flows/memoByIdentity
 * @description Works something out once per object, so typing in the search box rescans nothing.
 * The key must be replaced, never mutated, when its contents change.
 */
export function memoByIdentity<K extends object, V extends object>(
  compute: (key: K) => V,
): (key: K) => V {
  const known = new WeakMap<K, V>();
  return (key) => {
    const found = known.get(key);
    if (found) return found;
    const value = compute(key);
    known.set(key, value);
    return value;
  };
}
