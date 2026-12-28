/**
 * @module shared/workflows/comparisonWords
 * @description The panel's words for the comparisons Workflows stores as symbols, written to read
 * between two values.
 */

const WORDS: ReadonlyMap<string, string> = new Map([
  ['==', 'is equal to'],
  ['=', 'is equal to'],
  ['===', 'is equal to, and the same type as'],
  ['!=', 'is not equal to'],
  ['!==', 'is not equal to, or not the same type as'],
  ['>=', 'is greater than or equal to'],
  ['<=', 'is less than or equal to'],
  ['>', 'is greater than'],
  ['<', 'is less than'],
  ['%', 'is a multiple of'],
  ['in', 'is in'],
  ['not in', 'is not in'],
  ['has', 'has key'],
  ["doesn't have", "doesn't have key"],
  ['is empty', 'is empty'],
  ['is not empty', 'is not empty'],
]);

/** Comparisons with nothing on their right. What is stored there is what was there before. */
export const isOneSided = (operator: string): boolean => /^is (not )?empty$/.test(operator);

/** A condition's words, or `null` for a comparison the panel does not know. */
export const comparisonWord = (operator: string): string | null => WORDS.get(operator) ?? null;

/** A table filter's words. One the panel does not know is shown as stored. */
export const filterWord = (operator: string): string => WORDS.get(operator) ?? operator;
