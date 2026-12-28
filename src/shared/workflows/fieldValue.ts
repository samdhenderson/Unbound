/**
 * @module shared/workflows/fieldValue
 * @description What one field of a card holds, read from the field alone.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import { z } from 'zod';
import type { RawField } from '../schemas/workflows';
import type { FlowFieldValue } from './types';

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

/** A table filter's columns and typed values, or `null` for anything else. */
function filterTexts(data: object): string[] | null {
  const parsed = filterSchema.safeParse(data);
  if (!parsed.success) return null;
  return textsInside(parsed.data.expr.flatMap(({ lhs, rhs }) => [lhs, rhs]));
}

const holdsTests = (data: object): boolean =>
  (filterSchema.safeParse(data).data?.expr.length ?? 0) > 0;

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
    const texts = filterTexts(data) ?? textsInside(data);
    if (texts === null) return { kind: 'unrecognised', flowReference: true };
    // A filter that only compares values from other cards holds a test, and no text.
    const isBlank = texts.length === 0 && !holdsTests(data);
    return isBlank ? { kind: 'blank' } : { kind: 'texts', texts };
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
    if (proxy.dynamic === true) return { kind: 'item' };
    if (proxy.dynamic === false) return null;
  }
  return unrecognised(field);
}
