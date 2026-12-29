/**
 * @module sidepanel/flows/searchContent
 * @description Finds which steps and fields of a read flow hold something, and the text they hold
 * it in. Each flow's text is gathered once; a match is described only when there is one.
 */
import { valuesInside } from '../../shared/workflows/fieldValue';
import type { FlowContent, FlowField, FlowFieldValue } from '../../shared/workflows/types';
import type { FlowMatchPlace } from './flowModel';
import type { FlowsCatalog } from './flowsStore';
import type { TypedStep } from './groupMentions';
import { besideText, cutAround, findAnyCase, findWhole, type Span } from './matchText';
import { memoByIdentity } from './memoByIdentity';
import { flattenSteps, numberSteps } from './numberSteps';

const OKTA_ID = /^00[A-Za-z0-9]{18}$/;

interface SearchText {
  text: string;
  lower: string;
}

interface SearchField {
  field: FlowField;
  /** The field's name, where that was typed. */
  name: SearchText | null;
  /** Each piece of typed text, with the part of the value that holds it. */
  texts: (SearchText & { inside: FlowFieldValue })[];
}

interface SearchStep {
  place: string | null;
  name: SearchText;
  connectionId: number | null;
  isLookup: boolean;
  fields: SearchField[];
}

type Find = (text: SearchText) => Span | null;

const searchText = (text: string): SearchText => ({ text, lower: text.toLowerCase() });

/** The typed text in a value and in anything set inside it. A menu's own words are not typed. */
const typedIn = (value: FlowFieldValue): SearchField['texts'] =>
  valuesInside(value).flatMap((inside) =>
    (inside.kind === 'text' ? [inside.text] : inside.kind === 'texts' ? inside.texts : []).map(
      (text) => ({ ...searchText(text), inside }),
    ),
  );

const indexOf = memoByIdentity((content: FlowContent) => {
  const numbered = flattenSteps(numberSteps(content));
  return {
    places: new Map(numbered.map(({ step, place }) => [step.key, place])),
    steps: numbered.map(({ step, place }): SearchStep => ({
      place,
      name: searchText(step.name),
      connectionId: step.connectionId,
      isLookup: step.layout === 'lookup',
      fields: step.fields.flatMap((field) => {
        const name = field.rowName ? searchText(field.rowName) : null;
        const texts = typedIn(field.value);
        return name || texts.length > 0 ? [{ field, name, texts }] : [];
      }),
    })),
  };
});

/** Each step's typed text, for finding every group a flow mentions at once. */
export const typedStepsOf = (content: FlowContent): TypedStep[] =>
  indexOf(content).steps.map(({ place, name, fields }) => ({
    place,
    card: name.text,
    texts: fields.flatMap((field) => [
      ...(field.name ? [field.name.text] : []),
      ...field.texts.map(({ text }) => text),
    ]),
  }));

/** The match in one field, or `null`. A field holding it more than once is one place. */
function matchIn(
  { place, name: { text: step }, isLookup }: SearchStep,
  { field, name, texts }: SearchField,
  find: Find,
  placeOf: (stepKey: string) => string | null,
): FlowMatchPlace | null {
  const nameSpan = name && find(name);
  let value: { text: SearchField['texts'][number]; span: Span } | null = null;
  for (const text of texts) {
    const span = find(text);
    if (!span) continue;
    value = { text, span };
    break;
  }
  const inName = name && nameSpan ? cutAround(name.text, nameSpan) : null;
  const inValue = value && cutAround(value.text.text, value.span);
  const text = inValue ?? inName;
  if (!text) return null;
  const found: FlowMatchPlace = {
    place,
    step,
    part: inValue ? 'value' : 'name',
    field: field.label,
    text,
  };
  if (isLookup && name) {
    found.within = {
      kind: 'lookup',
      when: inName ?? besideText({ kind: 'text', text: name.text }, placeOf),
      returns: inValue ?? besideText(field.value, placeOf),
    };
  } else if (inValue && field.value.kind === 'condition') {
    const { left, word, right } = field.value;
    const side = (part: FlowFieldValue) =>
      part === value?.text.inside ? inValue : besideText(part, placeOf);
    found.within = { kind: 'condition', left: side(left), word, right: right && side(right) };
  }
  return found;
}

/** Each place once, in the order given. */
export function distinctPlaces(places: FlowMatchPlace[]): FlowMatchPlace[] {
  const seen = new Set<string>();
  return places.filter((match) => {
    const key = JSON.stringify(match);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Fields whose typed text holds a group's id, or else its name. A name inside longer text has to
 * match its case, so a group called `IT` is not found in every "it"; one that is the whole value
 * need not.
 */
export function placesMentioning(
  content: FlowContent,
  group: { id: string; name: string },
): FlowMatchPlace[] {
  const name = group.name.trim();
  const lowerName = name.toLowerCase();
  const byId: Find = ({ text }) => (group.id === '' ? null : findWhole(text, group.id));
  const byName: Find = ({ text, lower }) => {
    if (name === '') return null;
    if (lower.trim() !== lowerName) return findWhole(text, name);
    const start = text.length - text.trimStart().length;
    return [start, start + text.trim().length];
  };
  const { places, steps } = indexOf(content);
  const placeOf = (stepKey: string) => places.get(stepKey) ?? null;
  return distinctPlaces(
    steps.flatMap((step) =>
      step.fields.flatMap((field): FlowMatchPlace[] => {
        const id = matchIn(step, field, byId, placeOf);
        if (id) return [{ ...id, by: 'id' }];
        const named = matchIn(step, field, byName, placeOf);
        return named ? [{ ...named, by: 'name' }] : [];
      }),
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
  const find: Find = OKTA_ID.test(query)
    ? ({ text }) => findWhole(text, query)
    : (text) => findAnyCase(text.text, text.lower, lower);
  const { places: known, steps } = indexOf(content);
  const placeOf = (stepKey: string) => known.get(stepKey) ?? null;
  const found: FlowMatchPlace[] = [];
  for (const step of steps) {
    const card = { place: step.place, step: step.name.text, field: null, text: null };
    if (step.name.lower.includes(lower)) found.push({ ...card, part: 'card' });
    const connection = step.connectionId === null ? undefined : connections.get(step.connectionId);
    if (connection?.name.toLowerCase().includes(lower)) {
      found.push({ ...card, part: 'connection' });
    }
    for (const field of step.fields) {
      const match = matchIn(step, field, find, placeOf);
      if (match) found.push(match);
    }
  }
  return found;
}
