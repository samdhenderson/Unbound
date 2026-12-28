/**
 * @module shared/workflows/flowSteps
 * @description Reads a flow's cards into steps, and the flows kept inside a card into branches
 * under it.
 *
 * @remarks
 * - Every card's pins are read before any field is called blank, and a pin that leads nowhere we
 *   can name turns the blanks it could mean into `unrecognised`.
 * - A value from inside an object passes through a hidden `expand` card, which is followed to
 *   the step it stands for and never shown.
 * - A value used inside an inner flow passes through a hidden field on the card that holds it,
 *   matched by `key` to an output of the inner flow's start.
 * - A step in another shape throws. A half-read flow must not pass for a short one. Inside a
 *   card, it leaves that card with a field that was not read.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import { ZodError } from 'zod';
import {
  rawOutputsSchema,
  rawStepSchema,
  type RawField,
  type RawFlow,
  type RawOutput,
} from '../schemas/workflows';
import { cardOfAddress, isIfElse, isInnerEnd, isInnerStart } from './cardIdentity';
import { fieldNamesOf } from './fieldNames';
import { isFlowReference, isLeftover, itemValue, ownValue, unrecognised } from './fieldValue';
import { flowOrder } from './flowOrder';
import { resolvePins, type CardFields, type PinSource } from './flowPins';
import { flowsInFields, onError, unreadHandler, type InnerFlow } from './innerFlows';
import type { FlowField, FlowFieldValue, FlowStep, FlowStepNode } from './types';

/** Inner flows are opened this many deep. The deepest seen is two. */
const MAX_DEPTH = 8;

type Source = Extract<FlowFieldValue, { kind: 'mapped' | 'item' }>;

/** The card an inner flow is kept in, as the inner flow sees it. */
interface Enclosing {
  /** Goes before each step's key, so a copied card's id is still unique in the whole flow. */
  prefix: string;
  depth: number;
  /** What stands behind an output of the inner flow's start, or `null` when not settled. */
  sourceOf: (output: RawOutput) => Source | null;
}

interface ReadSteps {
  steps: FlowStep[];
  order: FlowStepNode[] | null;
  /** The flow's own steps as the card list has them, for a branch whose order is not known. */
  unordered: FlowStepNode[];
}

/** A hidden field that only hands a value to a flow kept inside the card. */
const isHandover = (field: RawField): boolean =>
  Boolean(field.metadata?.wormholeMethodId) && ownValue(field).kind === 'blank';

export function readSteps(
  { methods: cards, orderings }: RawFlow,
  enclosing?: Enclosing,
): ReadSteps {
  const prefix = enclosing?.prefix ?? '';
  const depth = enclosing?.depth ?? 0;
  const keys = cards.map((card) => card.uuid);
  const starts = cards.map((card) => enclosing !== undefined && isInnerStart(card.address));
  const listed = cards.map((card, index) =>
    starts[index] ? 'noop' : cardOfAddress(card.address).role,
  );

  const parsed = cards.map((card, index) =>
    listed[index] === 'step' ? rawStepSchema.parse(card).node : null,
  );
  const fields: CardFields[] = cards.map((card, index) => {
    // An odd hidden card costs only the fields it fills, not the flow.
    const hidden = listed[index] === 'expand' ? rawStepSchema.safeParse(card).data?.node : null;
    return new Map(Object.entries((parsed[index] ?? hidden)?.model.inputs?.data ?? {}));
  });
  // Workflows ends every inner flow with a Return, which most leave empty.
  const roles = listed.map((role, index) =>
    enclosing && isInnerEnd(cards[index].address) && fields[index].size === 0 ? 'noop' : role,
  );
  const { sources, isDoubtful } = resolvePins(cards, keys, fields);

  /** What a card's output stands for, through any hidden cards, or `null` when not settled. */
  const sourceBehind = (pin: PinSource | null | undefined): Source | null => {
    const passed = new Set<number>();
    let at = pin;
    while (at && roles[at.card] === 'expand') {
      if (passed.has(at.card) || fields[at.card].size !== 1) return null;
      passed.add(at.card);
      const [input] = fields[at.card].keys();
      at = sources.get(`${at.card}:${input}`);
    }
    if (!at) return null;
    if (starts[at.card]) {
      const outputs = rawOutputsSchema.safeParse(cards[at.card]).data?.node.model.outputs.data;
      const output = at.output === null ? undefined : outputs?.[at.output];
      return output ? (enclosing?.sourceOf(output) ?? null) : null;
    }
    return roles[at.card] === 'step' ? { kind: 'mapped', fromStep: prefix + keys[at.card] } : null;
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
    if (source !== undefined) return sourceBehind(source) ?? unrecognised(field);
    const item = itemValue(field);
    if (item) return item;
    if (own.kind !== 'blank') return own;
    return isDoubtful(index) ? unrecognised(field) : own;
  };

  /** Read a flow kept inside a card, or `null` when it is too deep or in another shape. */
  const openInner = (index: number, { when, flo }: InnerFlow, at: number): ReadSteps | null => {
    if (depth >= MAX_DEPTH) return null;
    const hostKey = prefix + keys[index];
    const sourceOf = (output: RawOutput): Source | null => {
      if (output.metadata?.wormholeMethodId) {
        const matches = [...fields[index]].filter(
          ([, { key, metadata }]) => key === output.key && metadata?.wormholeMethodId,
        );
        if (matches.length !== 1) return null;
        return sourceBehind(sources.get(`${index}:${matches[0][0]}`));
      }
      if (when === 'Each item' && output.group === 'Output') return { kind: 'item' };
      const isError = when === 'If error' && output.key === 'error';
      return isError ? { kind: 'mapped', fromStep: hostKey } : null;
    };
    try {
      return readSteps(flo, { prefix: `${hostKey}/${at}/`, depth: depth + 1, sourceOf });
    } catch (error) {
      if (error instanceof ZodError) return null;
      throw error;
    }
  };

  const branchesOf = new Map<string, FlowStepNode['branches']>();

  const steps = parsed.flatMap((node, index): FlowStep[] => {
    if (!node || roles[index] !== 'step') return [];
    const { address } = cards[index];
    const handler = onError(node.model.policy);
    const inside: FlowStep[] = [];
    const opened = new Set<string | null>();
    const branches: FlowStepNode['branches'] = [];
    const kept = flowsInFields(address, fields[index]);
    if (handler.inner) kept.push(handler.inner);
    kept.forEach((inner, at) => {
      const read = openInner(index, inner, at);
      if (!read) return;
      opened.add(inner.fieldKey);
      for (const step of read.steps) inside.push(step);
      branches.push(
        read.order
          ? { when: inner.when, steps: read.order }
          : { when: inner.when, steps: read.unordered, unordered: true },
      );
    });
    branchesOf.set(keys[index], branches);

    const usedKeys = new Map<string, number>();
    const stepFields = fieldNamesOf(address, fields[index]).flatMap(
      ({ fieldKey, field, name, label, rowName }): FlowField[] => {
        if (opened.has(fieldKey) || isHandover(field)) return [];
        const count = (usedKeys.get(name) ?? 0) + 1;
        usedKeys.set(name, count);
        return [
          {
            key: count === 1 ? name : `${name}#${count}`,
            label,
            ...(rowName !== undefined && { rowName }),
            value: valueOf(index, fieldKey, field),
          },
        ];
      },
    );
    if (handler.field) stepFields.push(handler.field);
    else if (handler.inner && !opened.has(null)) stepFields.push(unreadHandler(handler.inner.flo));
    return [
      {
        key: prefix + keys[index],
        name: node.data.name || (address.split(':').pop() ?? ''),
        app: cardOfAddress(address).app,
        connectionId: node.model.config,
        fields: stepFields,
      },
      ...inside,
    ];
  });

  const order = flowOrder(
    cards.map((card, index) => ({
      key: keys[index],
      role: roles[index],
      branches: card.branches,
      isIfElse: isIfElse(card.address),
    })),
    orderings,
  );
  const withInner = (nodes: FlowStepNode[]): FlowStepNode[] =>
    nodes.map(({ stepKey, branches }) => ({
      stepKey: prefix + stepKey,
      branches: [
        ...branches.map((branch) => ({ ...branch, steps: withInner(branch.steps) })),
        ...(branchesOf.get(stepKey) ?? []),
      ],
    }));
  const ownSteps = keys.filter((_, index) => roles[index] === 'step');
  return {
    steps,
    order: order && withInner(order),
    unordered: withInner(ownSteps.map((stepKey) => ({ stepKey, branches: [] }))),
  };
}
