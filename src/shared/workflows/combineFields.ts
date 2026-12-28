/**
 * @module shared/workflows/combineFields
 * @description Joins fields that say one thing together: the three parts of a condition, and text
 * with the values set into it.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import type { RawField } from '../schemas/workflows';
import { comparisonWord, isOneSided } from './comparisonWords';
import type { NamedField } from './fieldNames';
import type { FlowFieldValue } from './types';

export interface ReadField extends NamedField {
  value: FlowFieldValue;
}

const partOf = (fields: readonly ReadField[], group: RawField['group'], key: string) =>
  fields.find(({ field }) => (field.group ?? null) === (group ?? null) && field.key === key);

/** The condition an operator makes with its neighbours, or `null` when it is not whole. */
function conditionAt(
  operator: ReadField,
  fields: readonly ReadField[],
): { value: FlowFieldValue; parts: ReadField[] } | null {
  const { field, value } = operator;
  if (field.key !== 'operator' || value.kind !== 'text') return null;
  const word = comparisonWord(value.text) ?? value.choice;
  if (!word) return null;
  const at = (key: string) => partOf(fields, field.group, key);
  // Find and Filter test a part of each item, named by its path.
  const left = at('left-operand') ?? at('path');
  const right = at('right-operand') ?? at('comparison');
  if (!left || !right) return null;
  return {
    value: {
      kind: 'condition',
      left: left.value,
      word,
      right: isOneSided(value.text) ? null : right.value,
    },
    parts: [left, operator, right],
  };
}

function joinConditions(fields: ReadField[]): ReadField[] {
  const joined = new Map<ReadField, ReadField | null>();
  for (const operator of fields) {
    const condition = conditionAt(operator, fields);
    if (!condition) continue;
    for (const part of condition.parts) joined.set(part, null);
    joined.set(operator, {
      ...operator,
      name: 'condition',
      label: 'Condition',
      value: condition.value,
    });
  }
  return fields.flatMap((field) => joined.get(field) ?? (joined.has(field) ? [] : [field]));
}

const SLOT = /\{\{\{?\s*([^{}]+?)\s*\}?\}\}/g;

/** Text with slots, when every slot names another field of the card. */
function joinSlots(fields: ReadField[]): ReadField[] {
  const byKey = new Map(fields.map((field) => [field.name, field]));
  const set = new Set<ReadField>();
  const read = fields.map((field) => {
    const data = field.field.value?.data;
    if (typeof data !== 'string') return field;
    const slots = [...data.matchAll(SLOT)].map(([whole, key], at, all) => ({
      filledBy: byKey.get(key),
      from: at === 0 ? 0 : all[at - 1].index + all[at - 1][0].length,
      to: all[at].index,
      end: all[at].index + whole.length,
    }));
    if (slots.length === 0 || !slots.every(({ filledBy }) => filledBy && filledBy !== field)) {
      return field;
    }
    const isKeptBack = field.value.kind === 'withheld';
    const parts: FlowFieldValue[] = isKeptBack ? [{ kind: 'withheld' }] : [];
    const type = (text: string) => {
      if (text && !isKeptBack) parts.push({ kind: 'text', text });
    };
    for (const { filledBy, from, to } of slots) {
      type(data.slice(from, to));
      if (!filledBy) continue;
      set.add(filledBy);
      parts.push(filledBy.value);
    }
    type(data.slice(slots[slots.length - 1].end));
    return { ...field, value: { kind: 'slots' as const, parts } };
  });
  return read.filter((_, at) => !set.has(fields[at]));
}

export const combineFields = (fields: ReadField[]): ReadField[] =>
  joinSlots(joinConditions(fields));
