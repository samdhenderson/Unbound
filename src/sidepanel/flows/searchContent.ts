/**
 * @module sidepanel/flows/searchContent
 * @description Finds which steps and fields of a read flow hold something. Returns names only:
 * a field's text can hold a secret, so it never leaves this file.
 */
import type { FlowContent } from '../../shared/workflows/types';
import type { FlowMatchPlace } from './flowModel';
import type { FlowsCatalog } from './flowsStore';
import { memoByIdentity } from './memoByIdentity';
import { flattenSteps, numberSteps } from './numberSteps';

const OKTA_ID = /^00[A-Za-z0-9]{18}$/;
const ID_CHARACTER = /[A-Za-z0-9]/;

const textStepsOf = memoByIdentity((content: FlowContent) =>
  flattenSteps(numberSteps(content)).map(({ step }) => ({
    name: step.name,
    connectionId: step.connectionId,
    fields: step.fields.flatMap(({ label, value }) =>
      value.kind === 'text' ? [{ label, text: value.text, lower: value.text.toLowerCase() }] : [],
    ),
  })),
);

/** Whether `text` holds `id` whole and in the same case, not as part of a longer id. */
function holdsId(text: string, id: string): boolean {
  for (let at = text.indexOf(id); at !== -1; at = text.indexOf(id, at + 1)) {
    const around = [text.charAt(at - 1), text.charAt(at + id.length)];
    if (!around.some((character) => ID_CHARACTER.test(character))) return true;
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

/** Fields whose typed text holds this exact id. */
export function placesHoldingId(content: FlowContent, id: string): FlowMatchPlace[] {
  if (id === '') return [];
  return distinctPlaces(
    textStepsOf(content).flatMap(({ name, fields }) =>
      fields
        .filter(({ text }) => holdsId(text, id))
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
      if (exactId ? holdsId(field.text, query) : field.lower.includes(lower)) {
        places.push({ step: name, field: field.label });
      }
    }
  }
  return places;
}
