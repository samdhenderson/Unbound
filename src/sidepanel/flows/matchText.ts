/**
 * @module sidepanel/flows/matchText
 * @description Finds a search in a piece of text, and cuts long text down to what is around it.
 */
import { ERROR_OUTPUT, type FlowFieldValue } from '../../shared/workflows/types';
import type { FlowMatchSide, FlowMatchText } from './flowModel';

/** Where a match starts and ends in its text. */
export type Span = [start: number, end: number];

const WORD_CHARACTER = /[\p{L}\p{N}]/u;
/** Characters kept on each side of a match. */
const AROUND = 40;
/** Characters kept of text that only stands beside a match. */
const BESIDE = 80;

/** `wanted` whole and in the same case, not as part of a longer id or word. */
export function findWhole(text: string, wanted: string): Span | null {
  for (let at = text.indexOf(wanted); at !== -1; at = text.indexOf(wanted, at + 1)) {
    const around = [text.charAt(at - 1), text.charAt(at + wanted.length)];
    if (!around.some((character) => WORD_CHARACTER.test(character)))
      return [at, at + wanted.length];
  }
  return null;
}

/** `wanted`, lower-cased, in any case. Lower-casing can lengthen text, so the ends are mapped back. */
export function findAnyCase(text: string, lower: string, wanted: string): Span | null {
  const from = lower.indexOf(wanted);
  if (from === -1) return null;
  const to = from + wanted.length;
  if (lower.length === text.length) return [from, to];
  let start = 0;
  let at = 0;
  let lowerAt = 0;
  for (const character of text) {
    if (lowerAt <= from) start = at;
    if (lowerAt >= to) break;
    at += character.length;
    lowerAt += character.toLowerCase().length;
  }
  return [start, at];
}

/** The match with a little of what is on each side, and an ellipsis on a side that was cut. */
export function cutAround(text: string, [start, end]: Span): FlowMatchText {
  const before = text.slice(0, start);
  const after = text.slice(end);
  return {
    before:
      before.length > AROUND ? `…${before.slice(-AROUND).replace(/^[\uDC00-\uDFFF]/, '')}` : before,
    hit: text.slice(start, end),
    after: cutEnd(after, AROUND),
  };
}

const cutEnd = (text: string, most: number) =>
  text.length > most ? `${text.slice(0, most).replace(/[\uD800-\uDBFF]$/, '')}…` : text;

const typed = (text: string): FlowMatchText => ({
  before: cutEnd(text, BESIDE),
  hit: '',
  after: '',
});

function wordsOf(side: FlowMatchSide): string {
  if (typeof side === 'string') return side;
  if (!('kind' in side)) return side.before;
  const name = [side.name ?? 'A value', side.path].filter(Boolean).join(' › ');
  return `${name} from ${side.place === null ? 'another step' : `step ${side.place}`}`;
}

/** The part of a card's error a step uses, as a heading would write it: `Message`. */
export const errorPart = (path = ''): string =>
  /^[a-z]+$/.test(path) ? path.charAt(0).toUpperCase() + path.slice(1) : path;

/** What stands beside a match. `placeOf` names the step a linked value comes from. */
export function besideText(
  value: FlowFieldValue,
  placeOf: (stepKey: string) => string | null,
): FlowMatchSide {
  switch (value.kind) {
    case 'text':
      return typed(value.choice ?? value.text);
    case 'texts':
      return typed(value.texts.join(', '));
    case 'slots':
      return typed(value.parts.map((part) => wordsOf(besideText(part, placeOf))).join(''));
    case 'mapped': {
      const { fromStep, output, name, path } = value;
      if (output === ERROR_OUTPUT) return path ? `${errorPart(path)} from the error` : 'The error';
      return {
        kind: 'passed',
        place: placeOf(fromStep),
        ...(name && { name }),
        ...(path && { path }),
      };
    }
    case 'item':
      return value.path ?? 'Each item';
    case 'flow':
      return 'A flow';
    case 'table':
      return 'A table';
    case 'blank':
      return 'Blank';
    case 'unrecognised':
      return 'Not read';
    case 'withheld':
    case 'condition':
    case 'filter':
      return 'Not shown';
  }
}
