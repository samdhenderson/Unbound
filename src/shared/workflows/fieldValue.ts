/**
 * @module shared/workflows/fieldValue
 * @description What one field of a card holds, read from the field alone.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import { z } from 'zod';
import type { RawField } from '../schemas/workflows';
import { filterWord } from './comparisonWords';
import type { FlowFieldValue, FlowMappedValue } from './types';

const flowIdText = /^[1-9]\d{0,15}$/;

export const isEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === 'object' && Object.keys(value).length === 0);

export const isFlowReference = ({ key, value }: RawField): boolean =>
  value?.type === 'flo' || key === 'flo';

export const unrecognised = (field: RawField): FlowFieldValue =>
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

/** One test of a table filter. `lhd` and `rhd` point at another card, whose pin says which. */
const filterSchema = z
  .object({
    expr: z.array(
      z
        .object({
          lhs: z.unknown(),
          rhs: z.unknown(),
          lhd: z.unknown(),
          rhd: z.unknown(),
          op: z.string(),
          join: z.string().nullish(),
          functionRole: z.unknown(),
        })
        .strict(),
    ),
  })
  .strict();

const linkSchema = z.object({ methodId: z.string(), outputId: z.string() });

/** What stands behind a filter's link to another card, or `null` when not settled. */
export type FilterSource = (link: z.infer<typeof linkSchema>) => FlowFieldValue | null;

/** One side of a test: typed, or a link whose hidden field says what fills it. */
function filterSide(typed: unknown, link: unknown, sourceOf: FilterSource): FlowFieldValue {
  const parsed = linkSchema.safeParse(link).data;
  if (parsed) return sourceOf(parsed) ?? { kind: 'unrecognised' };
  if (link !== undefined && link !== null) return { kind: 'unrecognised' };
  if (isEmpty(typed) || typed === '') return { kind: 'blank' };
  if (typeof typed === 'object') {
    const texts = textsInside(typed as object);
    return texts ? { kind: 'texts', texts } : { kind: 'unrecognised' };
  }
  return { kind: 'text', text: String(typed) };
}

/** A table filter's tests, or `null` for anything else. */
export function filterValue({ value }: RawField, sourceOf: FilterSource): FlowFieldValue | null {
  const parsed = filterSchema.safeParse(value?.data);
  if (!parsed.success) return null;
  if (parsed.data.expr.length === 0) return { kind: 'blank' };
  return {
    kind: 'filter',
    tests: parsed.data.expr.map(({ lhs, lhd, op, rhs, rhd, join }, at) => ({
      left: filterSide(lhs, lhd, sourceOf),
      word: filterWord(op),
      right: filterSide(rhs, rhd, sourceOf),
      join: at === 0 ? null : (join ?? null),
    })),
  };
}

/**
 * What a field holds, read from the field alone. One left empty holds `''`, `null`, `[]` or
 * `{}`, by its type.
 */
export function ownValue(field: RawField): FlowFieldValue {
  if (!field.value) return unrecognised(field);
  const { data } = field.value;
  if (data === '') return { kind: 'blank' };
  if (data !== undefined && isEmpty(data) && !isFlowReference(field)) return { kind: 'blank' };
  if (typeof data === 'object' && data !== null && !isFlowReference(field)) {
    const texts = textsInside(data);
    if (texts === null) return { kind: 'unrecognised', flowReference: true };
    return texts.length === 0 ? { kind: 'blank' } : { kind: 'texts', texts };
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
  const choice = field.metadata?.choices?.find(
    (option) => String(typeof option === 'string' ? option : option.value) === text,
  );
  return choice === undefined
    ? { kind: 'text', text }
    : { kind: 'text', text, choice: typeof choice === 'string' ? choice : choice.label };
}

/**
 * Whether the stored value may be what was there before a link filled the field. A number, a
 * true or false, and an object held as text all keep one.
 */
export function isLeftover({ value }: RawField): boolean {
  const data = value?.data;
  return typeof data === 'number' || typeof data === 'boolean' || data === '{}';
}

/** The value of a field filled from the list item in hand, or `null` when it is not one. */
export function itemValue(field: RawField): FlowFieldValue | null {
  const proxy = field.value?.proxy;
  if (!proxy) return null;
  if (typeof proxy === 'object' && 'dynamic' in proxy) {
    if (proxy.dynamic === true) {
      const path = 'path' in proxy && typeof proxy.path === 'string' ? proxy.path : '';
      return { kind: 'item', ...(path && { path }) };
    }
    if (proxy.dynamic === false) return null;
  }
  return unrecognised(field);
}

/** A value and every value inside it: a slot's, or either side of a test. */
export function valuesInside(value: FlowFieldValue): FlowFieldValue[] {
  switch (value.kind) {
    case 'slots':
      return [value, ...value.parts.flatMap(valuesInside)];
    case 'condition':
      return [value, value.left, ...(value.right ? [value.right] : [])];
    case 'filter':
      return [value, ...value.tests.flatMap(({ left, right }) => [left, right])];
    default:
      return [value];
  }
}

export const isMapped = (value: FlowFieldValue): value is FlowMappedValue =>
  value.kind === 'mapped';
