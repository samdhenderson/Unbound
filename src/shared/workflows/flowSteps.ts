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
import { combineFields, withoutTyped } from './combineFields';
import { fieldNamesOf, isRandomId, layoutOf } from './fieldNames';
import {
  filterValue,
  isFlowReference,
  isLeftover,
  itemValue,
  ownValue,
  unrecognised,
} from './fieldValue';
import { flowOrder } from './flowOrder';
import { resolvePins, type CardFields, type PinSource } from './flowPins';
import { flowsInFields, onError, unreadHandler, type InnerFlow } from './innerFlows';
import { holdsSecret, isRequest, isSecretPlace, textHoldsSecret } from './secretFields';
import {
  ERROR_OUTPUT,
  type FlowField,
  type FlowFieldValue,
  type FlowReturn,
  type FlowStep,
  type FlowStepNode,
} from './types';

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

/** A card's outputs by the random ids its pins name. */
const outputsOf = (card: RawFlow['methods'][number]): Record<string, RawOutput> =>
  rawOutputsSchema.safeParse(card).data?.node.model.outputs.data ?? {};

function outputName({ key, metadata }: RawOutput): string {
  if (metadata?.displayname) return metadata.displayname;
  return typeof key === 'string' && key && !isRandomId(key) ? key : 'Value';
}

/** What a card hands on, in the console's order. `used` waits for the whole flow to be read. */
const returnsOf = (outputs: Record<string, RawOutput>): FlowReturn[] =>
  Object.entries(outputs)
    .filter(([, { metadata }]) => {
      return !metadata?.hidden && !metadata?.forceHide && !metadata?.wormholeMethodId;
    })
    .sort(([, a], [, b]) => (a.metadata?.index ?? 0) - (b.metadata?.index ?? 0))
    .map(([key, output]) => ({ key, name: outputName(output), used: false }));

/** The same source, further into the value it hands on. */
function within(source: Source, path: string): Source {
  if (!path) return source;
  return { ...source, path: source.path ? `${source.path}.${path}` : path };
}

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
  const outputs = cards.map(outputsOf);

  /** What a card's output stands for, through any hidden cards, or `null` when not settled. */
  const sourceBehind = (pin: PinSource | null | undefined): Source | null => {
    const passed = new Set<number>();
    let at = pin;
    let path = '';
    while (at && roles[at.card] === 'expand') {
      if (passed.has(at.card) || fields[at.card].size !== 1) return null;
      passed.add(at.card);
      const inside = at.output === null ? null : outputs[at.card][at.output]?.metadata?.path;
      if (inside?.length) path = path ? `${inside.join('.')}.${path}` : inside.join('.');
      const [input] = fields[at.card].keys();
      at = sources.get(`${at.card}:${input}`);
    }
    if (!at) return null;
    const output = at.output === null ? undefined : outputs[at.card][at.output];
    if (starts[at.card]) {
      const source = output && enclosing?.sourceOf(output);
      return source ? within(source, path) : null;
    }
    if (roles[at.card] !== 'step') return null;
    const source: Source = {
      kind: 'mapped',
      fromStep: prefix + keys[at.card],
      ...(at.output !== null && { output: at.output }),
      ...(output && { name: outputName(output) }),
    };
    return within(source, path);
  };

  /** A table filter's link names a card's output, and a hidden field of the card holds the pin. */
  const filterSource =
    (index: number) =>
    ({ methodId, outputId }: { methodId: string; outputId: string }): FlowFieldValue | null => {
      const filled = [...fields[index]].find(
        ([, { group, key, metadata }]) =>
          group === '_expr' && key === outputId && (metadata?.method ?? methodId) === methodId,
      );
      const card = keys.indexOf(methodId);
      return (
        sourceBehind(filled && sources.get(`${index}:${filled[0]}`)) ??
        (card === -1 ? null : sourceBehind({ card, output: outputId }))
      );
    };

  const valueOf = (index: number, fieldKey: string, field: RawField): FlowFieldValue => {
    const filter = filterValue(field, filterSource(index));
    if (filter && filter.kind !== 'blank') return filter;
    const own = filter ?? ownValue(field);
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
      if (when === 'Each item' && output.group === 'Output') {
        const path = typeof output.key === 'string' ? output.key : '';
        return { kind: 'item', ...(path && { path }) };
      }
      const isError = when === 'If error' && output.key === 'error';
      return isError
        ? { kind: 'mapped', fromStep: hostKey, output: ERROR_OUTPUT, name: 'Error' }
        : null;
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
    const branches: { group: string | null; branch: FlowStepNode['branches'][number] }[] = [];
    const kept = flowsInFields(address, fields[index]);
    if (handler.inner) kept.push(handler.inner);
    kept.forEach((inner, at) => {
      const read = openInner(index, inner, at);
      if (!read) return;
      opened.add(inner.fieldKey);
      for (const step of read.steps) inside.push(step);
      branches.push({
        group: inner.group,
        branch: read.order
          ? { when: inner.when, steps: read.order }
          : { when: inner.when, steps: read.unordered, unordered: true },
      });
    });

    const layout =
      layoutOf(address) ?? (isRequest(address, fields[index].values()) ? 'request' : undefined);
    const readable = fieldNamesOf(address, fields[index]).filter(
      ({ fieldKey, field }) => !opened.has(fieldKey) && !isHandover(field),
    );
    // The hidden fields behind a table filter's links are read as part of that filter.
    const inFilter = readable.some(
      ({ field }) => filterValue(field, filterSource(index))?.kind === 'filter',
    );
    const tests = new Map<string, string>();
    const usedKeys = new Map<string, number>();
    const stepFields = combineFields(
      readable
        .filter(({ field }) => !(inFilter && field.group === '_expr'))
        .map((named) => {
          const value = valueOf(index, named.fieldKey, named.field);
          // What a flow is given is not stored. What is there was typed to try it out.
          if (layout === 'takes' && value.kind !== 'mapped') {
            return { ...named, value: { kind: 'blank' as const } };
          }
          const field = fields[index].get(named.fieldKey) ?? named.field;
          // A filter keeps what is around a secret, so each side is looked at by itself.
          const isSecret =
            isSecretPlace(address, field, layout !== 'lookup') ||
            (value.kind !== 'filter' && holdsSecret(field.value?.data));
          return { ...named, value: withoutTyped(value, isSecret ? undefined : textHoldsSecret) };
        }),
    ).map(({ field, name, label, rowName, value }): FlowField => {
      const count = (usedKeys.get(name) ?? 0) + 1;
      usedKeys.set(name, count);
      const key = count === 1 ? name : `${name}#${count}`;
      if (value.kind === 'condition' && field.group) tests.set(field.group, key);
      return { key, label, ...(rowName !== undefined && { rowName }), value };
    });
    branchesOf.set(
      keys[index],
      branches.map(({ group, branch }) => {
        const test = group === null ? undefined : tests.get(group);
        return test === undefined ? branch : { ...branch, test };
      }),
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
        returns: returnsOf(outputs[index]),
        ...(layout && { layout }),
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
