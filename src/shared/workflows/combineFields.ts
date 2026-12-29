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
import { textHoldsSecret } from './secretFields';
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

const SLOT = /\{\{\{?([^{}]*)\}?\}\}/g;

/** Each `{{{name}}}` in some text, with the field of the card that fills it. */
const slotsIn = (text: string, byName: ReadonlyMap<string, ReadField>) =>
  [...text.matchAll(SLOT)].map((match) => ({
    whole: match[0],
    filledBy: byName.get(match[1].trim()),
    from: match.index,
    end: match.index + match[0].length,
  }));

const byNameOf = (fields: readonly ReadField[]) =>
  new Map(fields.map((field) => [field.name, field]));

/** A value with its typed text kept back, all of it or what is secret. Links into it are left. */
export function withoutTyped(
  value: FlowFieldValue,
  isSecret: (text: string) => boolean = () => true,
): FlowFieldValue {
  switch (value.kind) {
    case 'text':
      return value.choice || !isSecret(value.text) ? value : { kind: 'withheld' };
    case 'texts':
      return value.texts.some(isSecret) ? { kind: 'withheld' } : value;
    case 'filter':
      return {
        ...value,
        tests: value.tests.map((test) => ({
          ...test,
          left: withoutTyped(test.left, isSecret),
          right: withoutTyped(test.right, isSecret),
        })),
      };
    default:
      return value;
  }
}

function typedIn(value: FlowFieldValue): string | null {
  if (value.kind === 'text') return value.text;
  return value.kind === 'texts' ? value.texts.join(' ') : null;
}

/** Keeps back what was typed for the slots of a secret, or of text that is one once it is filled. */
function withholdFillers(fields: ReadField[]): ReadField[] {
  const byName = byNameOf(fields);
  const secret = new Set<ReadField>();
  for (const field of fields) {
    if (field.value.kind !== 'withheld' && typedIn(field.value) === null) continue;
    const data = field.field.value?.data;
    const text = typeof data === 'string' ? data : (JSON.stringify(data) ?? '');
    const slots = slotsIn(text, byName).filter(({ filledBy }) => filledBy && filledBy !== field);
    if (slots.length === 0) continue;
    let filled = '';
    let at = 0;
    for (const { whole, filledBy, from, end } of slots) {
      filled += text.slice(at, from) + ((filledBy && typedIn(filledBy.value)) ?? whole);
      at = end;
    }
    filled += text.slice(at);
    if (field.value.kind !== 'withheld') {
      if (!textHoldsSecret(filled)) continue;
      secret.add(field);
    }
    for (const { filledBy } of slots) if (filledBy) secret.add(filledBy);
  }
  return fields.map((field) =>
    secret.has(field) ? { ...field, value: withoutTyped(field.value) } : field,
  );
}

/** Text with slots, when every slot names another field of the card. */
function joinSlots(fields: ReadField[]): ReadField[] {
  const byName = byNameOf(fields);
  const set = new Set<ReadField>();
  const read = fields.map((field): ReadField => {
    const data = field.field.value?.data;
    const isKeptBack = field.value.kind === 'withheld';
    // Text the panel does not show, as in a table or a flow's test values, is not put back.
    if (typeof data !== 'string' || (field.value.kind !== 'text' && !isKeptBack)) return field;
    const slots = slotsIn(data, byName);
    if (slots.length === 0 || !slots.every(({ filledBy }) => filledBy && filledBy !== field)) {
      return field;
    }
    const parts: FlowFieldValue[] = isKeptBack ? [{ kind: 'withheld' }] : [];
    const type = (text: string) => {
      if (text && !isKeptBack) parts.push({ kind: 'text', text });
    };
    let at = 0;
    for (const { filledBy, from, end } of slots) {
      type(data.slice(at, from));
      at = end;
      if (!filledBy) continue;
      set.add(filledBy);
      const wasWithheld = parts[parts.length - 1]?.kind === 'withheld';
      if (!(wasWithheld && filledBy.value.kind === 'withheld')) parts.push(filledBy.value);
    }
    type(data.slice(at));
    const isAllWithheld = parts.every(({ kind }) => kind === 'withheld');
    return { ...field, value: isAllWithheld ? { kind: 'withheld' } : { kind: 'slots', parts } };
  });
  return read.filter((_, at) => !set.has(fields[at]));
}

export const combineFields = (fields: ReadField[]): ReadField[] =>
  joinSlots(joinConditions(withholdFillers(fields)));
