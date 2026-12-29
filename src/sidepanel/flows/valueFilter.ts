/**
 * @module sidepanel/flows/valueFilter
 * @description Which of a flow's steps use one value. A passed value is its step and output; a
 * typed one is its whole text.
 */
import { oktaIdKind } from '../../shared/utils/oktaId';
import { valuesInside } from '../../shared/workflows/fieldValue';
import type { FlowField, FlowFieldValue } from '../../shared/workflows/types';
import type { NumberedStep } from './flowModel';

/** A value a card shows. */
export type FlowValue =
  | { kind: 'passed'; fromStep: string; output: string; name?: string; path?: string }
  | { kind: 'typed'; text: string };

/** What is left of one card. A `whole` card uses the value; a `heading` only holds one that does. */
export interface KeptCard {
  show: 'whole' | 'heading';
  /** The branches left, by their place in the card. */
  branches: ReadonlySet<number>;
}

/** The cards left, by step key. */
export type KeptCards = ReadonlyMap<string, KeptCard>;

/** Typed text as a value, or `null` for a menu's. An id is one wherever it came from. */
export function typedValue(text: string, choice?: string): FlowValue | null {
  if (oktaIdKind(text) === 'group') return { kind: 'typed', text: text.trim() };
  return choice === undefined && text.trim() !== '' ? { kind: 'typed', text } : null;
}

/** A value from another step, or `null` when which output it is was not read. */
export function passedValue(value: {
  fromStep: string;
  output?: string;
  name?: string;
  path?: string;
}): FlowValue | null {
  const { fromStep, output, name, path } = value;
  return output === undefined ? null : { kind: 'passed', fromStep, output, name, path };
}

function asValue(value: FlowFieldValue): FlowValue | null {
  if (value.kind === 'text') return typedValue(value.text, value.choice);
  return value.kind === 'mapped' ? passedValue(value) : null;
}

/** Whether `held` is the value picked, or part of it. */
export function isUseOf(picked: FlowValue | null, held: FlowValue | null): boolean {
  if (picked === null || held === null) return false;
  if (picked.kind === 'typed') return held.kind === 'typed' && held.text === picked.text;
  if (held.kind === 'typed') return false;
  if (held.fromStep !== picked.fromStep || held.output !== picked.output) return false;
  return !picked.path || held.path === picked.path || !!held.path?.startsWith(`${picked.path}.`);
}

export const isSameValue = (a: FlowValue | null, b: FlowValue | null): boolean =>
  isUseOf(a, b) && isUseOf(b, a);

function fieldUses(picked: FlowValue, { rowName, value }: FlowField): boolean {
  if (rowName && isUseOf(picked, typedValue(rowName))) return true;
  return valuesInside(value).some((held) =>
    held.kind === 'texts'
      ? held.texts.some((text) => isUseOf(picked, typedValue(text)))
      : isUseOf(picked, asValue(held)),
  );
}

/** The cards that use a value, the step it came from, and the cards around them. */
export function cardsWith(picked: FlowValue, steps: readonly NumberedStep[]): KeptCards {
  const kept = new Map<string, KeptCard>();
  /** Whether anything in this list is left. */
  const keepIn = (list: readonly NumberedStep[]): boolean => {
    let any = false;
    for (const { step, branches } of list) {
      const using = new Set(
        step.fields.filter((field) => fieldUses(picked, field)).map(({ key }) => key),
      );
      const left = new Set<number>();
      branches.forEach(({ test, steps: inside }, at) => {
        const holds = keepIn(inside);
        if (holds || (test !== undefined && using.has(test))) left.add(at);
      });
      for (const { test } of branches) if (test !== undefined) using.delete(test);
      const isSource = picked.kind === 'passed' && picked.fromStep === step.key;
      const isWhole = isSource || using.size > 0;
      if (isWhole || left.size > 0) {
        kept.set(step.key, { show: isWhole ? 'whole' : 'heading', branches: left });
        any = true;
      }
    }
    return any;
  };
  keepIn(steps);
  return kept;
}
