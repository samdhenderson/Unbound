/**
 * @module sidepanel/flows/searchContent
 * @description Finds which steps and fields of a read flow hold something. Returns names only:
 * a field's text can hold a secret, so it never leaves this file.
 */
import { valuesInside } from '../../shared/workflows/fieldValue';
import type { FlowContent, FlowField, FlowFieldValue } from '../../shared/workflows/types';
import type { FlowMatchPlace } from './flowModel';
import type { FlowsCatalog } from './flowsStore';
import { memoByIdentity } from './memoByIdentity';
import { flattenSteps, numberSteps } from './numberSteps';

const OKTA_ID = /^00[A-Za-z0-9]{18}$/;
const WORD_CHARACTER = /[\p{L}\p{N}]/u;

/** The typed text in a value and in anything set inside it. A menu's own words are not typed. */
const valueTexts = (value: FlowFieldValue): readonly string[] =>
  valuesInside(value).flatMap((inside) =>
    inside.kind === 'text' ? [inside.text] : inside.kind === 'texts' ? inside.texts : [],
  );

/** Everything typed into a field: its value, and its name where that was typed too. */
const textsOf = ({ rowName, value }: FlowField): readonly string[] =>
  rowName ? [rowName, ...valueTexts(value)] : valueTexts(value);

const textStepsOf = memoByIdentity((content: FlowContent) =>
  flattenSteps(numberSteps(content)).map(({ step }) => ({
    name: step.name,
    connectionId: step.connectionId,
    fields: step.fields.flatMap((field) =>
      textsOf(field).map((text) => ({ label: field.label, text, lower: text.toLowerCase() })),
    ),
  })),
);

/** Whether `text` holds `wanted` whole and in the same case, not as part of a longer id or word. */
function holdsWhole(text: string, wanted: string): boolean {
  for (let at = text.indexOf(wanted); at !== -1; at = text.indexOf(wanted, at + 1)) {
    const around = [text.charAt(at - 1), text.charAt(at + wanted.length)];
    if (!around.some((character) => WORD_CHARACTER.test(character))) return true;
  }
  return false;
}

/** Each place once, in the order given. */
export function distinctPlaces(places: FlowMatchPlace[]): FlowMatchPlace[] {
  const seen = new Set<string>();
  return places.filter(({ step, field }) => {
    const key = JSON.stringify([step, field]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Fields whose typed text holds a group's id, or its name. A name inside longer text has to match
 * its case, so a group called `IT` is not found in every "it"; one that is the whole value need not.
 */
export function placesMentioning(
  content: FlowContent,
  group: { id: string; name: string },
): FlowMatchPlace[] {
  const name = group.name.trim();
  const mentions = (text: string, lower: string) =>
    (group.id !== '' && holdsWhole(text, group.id)) ||
    (name !== '' && (lower.trim() === name.toLowerCase() || holdsWhole(text, name)));
  return distinctPlaces(
    textStepsOf(content).flatMap(({ name, fields }) =>
      fields
        .filter(({ text, lower }) => mentions(text, lower))
        .map(({ label }) => ({ step: name, field: label })),
    ),
  );
}

/**
 * Steps whose name, connection or typed text matches. A whole Okta id has to match exactly, since
 * two ids can differ only by case.
 */
export function placesMatching(
  content: FlowContent,
  connections: FlowsCatalog['connections'],
  query: string,
): FlowMatchPlace[] {
  const lower = query.toLowerCase();
  const exactId = OKTA_ID.test(query);
  const places: FlowMatchPlace[] = [];
  for (const { name, connectionId, fields } of textStepsOf(content)) {
    if (name.toLowerCase().includes(lower)) places.push({ step: name, field: null });
    const connection = connectionId === null ? undefined : connections.get(connectionId);
    if (connection?.name.toLowerCase().includes(lower)) {
      places.push({ step: name, field: 'Connection' });
    }
    for (const field of fields) {
      if (exactId ? holdsWhole(field.text, query) : field.lower.includes(lower)) {
        places.push({ step: name, field: field.label });
      }
    }
  }
  return places;
}
