/**
 * @module shared/workflows/flowContent
 * @description Turns one flow, as Workflows answers it, into the steps the panel keeps.
 *
 * @remarks
 * - A field filled from another card is stored empty; the link sits on the source card's
 *   `pins`. Every card's pins are read before any field is called blank, and a pin that leads
 *   nowhere we can name turns the blanks it could mean into `unrecognised`.
 * - A value from inside an object passes through a hidden `expand` card, which is followed to
 *   the step it stands for and never shown.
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
import { fieldNamesOf } from './fieldNames';
import {
  isEmpty,
  isFlowReference,
  isLeftover,
  itemValue,
  ownValue,
  unrecognised,
} from './fieldValue';
import { cardRefSchema, flowOrder } from './flowOrder';
import type { FlowContent, FlowFieldValue, FlowStep } from './types';

type RawCard = z.infer<typeof rawFlowSchema>['flo']['methods'][number];

/** `pins.<output>.<target card>[].input`, where `input` is the target field's key. */
const pinsSchema = z.record(z.record(z.array(z.object({ input: cardRefSchema }))));

interface Pin {
  source: number;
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

/** Parse `GET /publisher/flo/<id>`. Throws a `ZodError` when a step is not in the tested shape. */
export function parseFlowContent(flowId: number, data: unknown): FlowContent {
  const { methods: cards, orderings, group } = rawFlowSchema.parse(data).flo;
  const identities = cards.map((card) => cardOfAddress(card.address));
  const keys = cards.map((card) => card.uuid);

  const parsedSteps = cards.map((card, index) =>
    identities[index].role === 'step' ? rawStepSchema.parse(card).node : null,
  );
  const fields: CardFields[] = cards.map((card, index) => {
    // An odd hidden card costs only the fields it fills, not the flow.
    const hidden =
      identities[index].role === 'expand' ? rawStepSchema.safeParse(card).data?.node : null;
    return new Map(Object.entries((parsedSteps[index] ?? hidden)?.model.inputs?.data ?? {}));
  });
  const { sources, isDoubtful } = resolvePins(cards, keys, fields);

  /** The step a card's output comes from, through any hidden cards, or `null` when not settled. */
  const stepBehind = (source: number | null): number | null => {
    const passed = new Set<number>();
    let at = source;
    while (at !== null && identities[at].role === 'expand') {
      if (passed.has(at) || fields[at].size !== 1) return null;
      passed.add(at);
      const [input] = fields[at].keys();
      at = sources.get(`${at}:${input}`) ?? null;
    }
    return at !== null && identities[at].role === 'step' ? at : null;
  };

  const valueOf = (index: number, fieldKey: string, field: RawField): FlowFieldValue => {
    const own = ownValue(field);
    // Text typed around a value from another card is still text the flow holds.
    if (own.kind !== 'blank' && own.kind !== 'unrecognised' && !isLeftover(field)) return own;
    const source = sources.get(`${index}:${fieldKey}`);
    // A flow chosen while this one runs could be any flow, so its callers are not all known.
    if (isFlowReference(field) && (source !== undefined || itemValue(field))) {
      return unrecognised(field);
    }
    if (source !== undefined) {
      const step = stepBehind(source);
      return step === null ? unrecognised(field) : { kind: 'mapped', fromStep: keys[step] };
    }
    const item = itemValue(field);
    if (item) return item;
    if (own.kind !== 'blank') return own;
    return isDoubtful(index) ? unrecognised(field) : own;
  };

  const steps: FlowStep[] = parsedSteps.flatMap((node, index) => {
    if (!node) return [];
    const usedKeys = new Map<string, number>();
    const stepFields = fieldNamesOf(cards[index].address, fields[index]).map(
      ({ fieldKey, field, name, label, rowName }) => {
        const count = (usedKeys.get(name) ?? 0) + 1;
        usedKeys.set(name, count);
        return {
          key: count === 1 ? name : `${name}#${count}`,
          label,
          ...(rowName !== undefined && { rowName }),
          value: valueOf(index, fieldKey, field),
        };
      },
    );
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
