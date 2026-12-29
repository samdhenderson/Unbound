/**
 * @module shared/workflows/flowPins
 * @description Reads the links that carry values between cards. A field filled from another card
 * is stored empty, and the link sits on the source card's `pins`.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import { z } from 'zod';
import type { RawCard, RawField } from '../schemas/workflows';
import { isEmpty } from './fieldValue';
import { cardRefSchema } from './flowOrder';

/** `pins.<output>.<target card>[].input`, where `input` is the target field's key. */
const pinsSchema = z.record(z.record(z.array(z.object({ input: cardRefSchema }))));

interface Pin {
  source: number;
  /** The source card's output, by its random id. */
  output: string;
  target: string;
  input: string;
}

/** Every pin in the flow, and whether all of them were in the tested shape. */
function readPins(cards: readonly RawCard[]): { pins: Pin[]; allRead: boolean } {
  const pins: Pin[] = [];
  let allRead = true;
  cards.forEach((card, source) => {
    if (isEmpty(card.pins)) return;
    const parsed = pinsSchema.safeParse(card.pins);
    if (!parsed.success) {
      allRead = false;
      return;
    }
    for (const [output, targets] of Object.entries(parsed.data)) {
      for (const [target, entries] of Object.entries(targets)) {
        for (const { input } of entries) pins.push({ source, output, target, input });
      }
    }
  });
  return { pins, allRead };
}

export type CardFields = ReadonlyMap<string, RawField>;

/** A card's output. `output` is `null` when a field takes more than one of them. */
export interface PinSource {
  card: number;
  output: string | null;
}

/** Which card fills each field, and which blanks cannot be trusted. */
interface Mappings {
  /** Source card by `<card index>:<field key>`; `null` when more than one card fills it. */
  sources: Map<string, PinSource | null>;
  isDoubtful: (cardIndex: number) => boolean;
}

export function resolvePins(
  cards: readonly RawCard[],
  keys: readonly string[],
  fields: readonly CardFields[],
): Mappings {
  const { pins, allRead } = readPins(cards);
  const indexByKey = new Map(keys.map((key, index) => [key, index]));
  const sources: Mappings['sources'] = new Map();
  const doubtfulCards = new Set<number>();
  let allDoubtful = !allRead;

  for (const { source, output, target, input } of pins) {
    const known = indexByKey.get(target);
    let matches: [number, string][];
    if (known === undefined) {
      // A field's own key is random, so one match across the flow is the field.
      matches = fields.flatMap((card, index) => (card.has(input) ? [[index, input]] : []));
    } else {
      matches = fields[known].has(input) ? [[known, input]] : [];
    }
    if (matches.length !== 1) {
      if (known === undefined) allDoubtful = true;
      else doubtfulCards.add(known);
      continue;
    }
    const place = `${matches[0][0]}:${matches[0][1]}`;
    const already = sources.get(place);
    if (already === undefined) sources.set(place, { card: source, output });
    else if (already?.card !== source) sources.set(place, null);
    else if (already.output !== output) sources.set(place, { card: source, output: null });
  }

  const isDoubtful = (index: number) => allDoubtful || doubtfulCards.has(index);
  return { sources, isDoubtful };
}
