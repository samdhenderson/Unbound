/**
 * @module shared/workflows/flowContent
 * @description Turns one flow, as Workflows answers it, into the steps the panel keeps.
 *
 * @remarks
 * - A field filled from another card is stored empty; the link sits on the source card's
 *   `pins`. Every card's pins are read before any field is called blank, and a pin that leads
 *   nowhere we can name turns the blanks it could mean into `unrecognised`.
 * - A step in another shape throws. A half-read flow must not pass for a short one.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import { z } from 'zod';
import {
  HIDDEN_FOLDER_CODE,
  rawFlowSchema,
  rawStepSchema,
  type RawField,
} from '../schemas/workflows';
import { cardOfAddress, isIfElse } from './cardIdentity';
import { cardRefSchema, flowOrder } from './flowOrder';
import type { FlowContent, FlowField, FlowFieldValue, FlowStep } from './types';

type RawCard = z.infer<typeof rawFlowSchema>['flo']['methods'][number];

/** `pins.<output>.<target card>[].input`, where `input` is the target field's key. */
const pinsSchema = z.record(z.record(z.array(z.object({ input: cardRefSchema }))));
const flowIdText = /^[1-9]\d{0,15}$/;

interface Pin {
  source: number;
  target: string;
  input: string;
}

const isEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === 'object' && Object.keys(value).length === 0);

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
    for (const targets of Object.values(parsed.data)) {
      for (const [target, entries] of Object.entries(targets)) {
        for (const { input } of entries) pins.push({ source, target, input });
      }
    }
  });
  return { pins, allRead };
}

type CardFields = ReadonlyMap<string, RawField>;

/** Which card fills each field, and which blanks cannot be trusted. */
interface Mappings {
  /** Source card by `<card index>:<field key>`; `null` when more than one card fills it. */
  sources: Map<string, number | null>;
  isDoubtful: (cardIndex: number) => boolean;
}

function resolvePins(cards: readonly RawCard[], keys: readonly string[], fields: CardFields[]) {
  const { pins, allRead } = readPins(cards);
  const indexByKey = new Map(keys.map((key, index) => [key, index]));
  const sources: Mappings['sources'] = new Map();
  const doubtfulCards = new Set<number>();
  let allDoubtful = !allRead;

  for (const { source, target, input } of pins) {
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
    sources.set(place, already === undefined || already === source ? source : null);
  }

  const isDoubtful = (index: number) => allDoubtful || doubtfulCards.has(index);
  return { sources, isDoubtful } satisfies Mappings;
}

const isFlowReference = ({ key, value }: RawField): boolean =>
  value?.type === 'flo' || key === 'flo';

const unrecognised = (field: RawField): FlowFieldValue =>
  isFlowReference(field) ? { kind: 'unrecognised', flowReference: true } : { kind: 'unrecognised' };

/** Property names a list's rows use for their columns, which nobody typed. */
const COLUMN_NAMES: ReadonlySet<string> = new Set(['id', 'key', 'label', 'name', 'type', 'value']);

/**
 * Every name and value inside a list or a set of pairs, or `null` when it names a flow to call.
 * The layout differs by card, so none is assumed: a pair's id can be a name or a value.
 */
function textsInside(data: object): string[] | null {
  const texts = new Set<string>();
  const waiting: { value: unknown; inList: boolean }[] = [{ value: data, inList: false }];
  for (let next = waiting.pop(); next; next = waiting.pop()) {
    const { value, inList } = next;
    if (Array.isArray(value)) {
      for (let at = value.length - 1; at >= 0; at -= 1) {
        waiting.push({ value: value[at], inList: true });
      }
    } else if (typeof value === 'object' && value !== null) {
      const entries = Object.entries(value);
      if (entries.some(([key, held]) => key === 'flo' || (key === 'type' && held === 'flo'))) {
        return null;
      }
      for (const [key, held] of entries.reverse()) {
        waiting.push({ value: held, inList: false });
        if (!inList || !COLUMN_NAMES.has(key.toLowerCase())) {
          waiting.push({ value: key, inList: false });
        }
      }
    } else if (value !== null && value !== undefined && value !== '') texts.add(String(value));
  }
  return [...texts];
}

/**
 * What a field holds, read from the field alone. One left empty holds `''`, `null`, `[]` or
 * `{}`, by its type.
 */
function ownValue(field: RawField): FlowFieldValue {
  if (!field.value) return unrecognised(field);
  const { data } = field.value;
  if (data === '') return { kind: 'blank' };
  if (data !== undefined && isEmpty(data) && !isFlowReference(field)) return { kind: 'blank' };
  if (typeof data === 'object' && data !== null && !isFlowReference(field)) {
    const texts = textsInside(data);
    if (texts === null) return { kind: 'unrecognised', flowReference: true };
    return texts.length > 0 ? { kind: 'texts', texts } : { kind: 'blank' };
  }
  if (typeof data !== 'string' && typeof data !== 'number' && typeof data !== 'boolean') {
    return unrecognised(field);
  }
  const text = String(data);
  if (isFlowReference(field)) {
    const flowId = Number(text);
    return flowIdText.test(text) && Number.isSafeInteger(flowId)
      ? { kind: 'flow', flowId }
      : unrecognised(field);
  }
  if (field.key === 'stash' || field.metadata?.table) return { kind: 'table' };
  return { kind: 'text', text };
}

/** The console's label, or the panel's own for two fields whose stored name is an internal one. */
function labelOf({ key, group, metadata }: RawField): string {
  // A table filter's value is named by the random id of the output that fills it.
  if (group === '_expr') return 'Filter value';
  return metadata?.displayname || (key === 'flo' ? 'Flow' : key);
}

/** Parse `GET /publisher/flo/<id>`. Throws a `ZodError` when a step is not in the tested shape. */
export function parseFlowContent(flowId: number, data: unknown): FlowContent {
  const { methods: cards, orderings, group } = rawFlowSchema.parse(data).flo;
  const identities = cards.map((card) => cardOfAddress(card.address));
  const keys = cards.map((card) => card.uuid);

  const parsedSteps = cards.map((card, index) =>
    identities[index].role === 'step' ? rawStepSchema.parse(card).node : null,
  );
  const fields: CardFields[] = parsedSteps.map(
    (node) => new Map(Object.entries(node?.model.inputs?.data ?? {})),
  );
  const { sources, isDoubtful } = resolvePins(cards, keys, fields);

  const valueOf = (index: number, fieldKey: string, field: RawField): FlowFieldValue => {
    const own = ownValue(field);
    // Text typed around a value from another card is still text the flow holds.
    if (own.kind !== 'blank' && own.kind !== 'unrecognised') return own;
    const source = sources.get(`${index}:${fieldKey}`);
    if (source !== undefined) {
      return source !== null && identities[source].role === 'step'
        ? { kind: 'mapped', fromStep: keys[source] }
        : unrecognised(field);
    }
    return isDoubtful(index) ? unrecognised(field) : own;
  };

  const steps: FlowStep[] = parsedSteps.flatMap((node, index) => {
    if (!node) return [];
    const usedKeys = new Map<string, number>();
    const stepFields: FlowField[] = [...fields[index]].map(([fieldKey, field]) => {
      const name = field.key;
      const count = (usedKeys.get(name) ?? 0) + 1;
      usedKeys.set(name, count);
      return {
        key: count === 1 ? name : `${name}#${count}`,
        label: labelOf(field),
        value: valueOf(index, fieldKey, field),
      };
    });
    return [
      {
        key: keys[index],
        name: node.data.name || (cards[index].address.split(':').pop() ?? ''),
        app: identities[index].app,
        connectionId: node.model.config,
        fields: stepFields,
      },
    ];
  });

  const order = flowOrder(
    cards.map((_, index) => ({
      key: keys[index],
      role: identities[index].role,
      branches: cards[index].branches,
      isIfElse: isIfElse(cards[index].address),
    })),
    orderings,
  );
  return {
    flowId,
    ...(group &&
      group.code !== HIDDEN_FOLDER_CODE && {
        folder: {
          id: group.id,
          name: group.name ?? null,
          parentPath: group.path ? group.path.split('.').map(Number) : [],
        },
      }),
    steps,
    order,
  };
}
