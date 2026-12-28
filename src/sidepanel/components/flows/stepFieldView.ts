/**
 * @module sidepanel/components/flows/stepFieldView
 * @description What the page may show for one field of a step. Text an admin typed can hold a
 * secret, so only a group id and a comparison word pass; the rest is named and withheld.
 *
 * @see docs/claims.md
 */
import type { FlowField } from '../../../shared/workflows/types';
import { oktaIdKind } from '../../../shared/utils/oktaId';

/** What a field shows. `withheld` carries the page's own words, never the field's. */
export type StepFieldView =
  | { kind: 'step'; fromStep: string }
  | { kind: 'item' }
  | { kind: 'flow'; flowId: number }
  | { kind: 'group'; groupId: string }
  | { kind: 'comparison'; word: string }
  | { kind: 'withheld'; word: 'Table' | 'Not shown' | 'Not read' };

/**
 * The comparisons an If/Else or a Continue If stores, and the console's words for them. Matched
 * whole, so nothing typed can ride along with one.
 */
const COMPARISON_WORDS: ReadonlyMap<string, string> = new Map([
  ['==', 'equal to'],
  ['!=', 'not equal'],
  ['>=', 'greater than or equal'],
  ['<=', 'less than or equal'],
  ['>', 'greater than'],
  ['<', 'less than'],
  ['%', 'a multiple of'],
  ['in', 'in'],
  ['not in', 'not in'],
  ['has', 'has key'],
  ["doesn't have", "doesn't have key"],
  ['is empty', 'is empty'],
  ['is not empty', 'is not empty'],
]);

/** The field holding a comparison. The second in a card is `operator#2`. */
const OPERATOR_KEY = /^operator(#\d+)?$/;

/** @returns `null` for a field left blank, which the page leaves out. */
export function stepFieldView(field: FlowField): StepFieldView | null {
  const { value } = field;
  switch (value.kind) {
    case 'blank':
      return null;
    case 'mapped':
      return { kind: 'step', fromStep: value.fromStep };
    case 'item':
      return { kind: 'item' };
    case 'flow':
      return { kind: 'flow', flowId: value.flowId };
    case 'table':
      return { kind: 'withheld', word: 'Table' };
    case 'texts':
    case 'slots':
    case 'condition':
    case 'filter':
    case 'withheld':
      return { kind: 'withheld', word: 'Not shown' };
    case 'unrecognised':
      return { kind: 'withheld', word: 'Not read' };
    case 'text': {
      const text = value.text.trim();
      if (oktaIdKind(text) === 'group') return { kind: 'group', groupId: text };
      const word = OPERATOR_KEY.test(field.key) ? COMPARISON_WORDS.get(text) : undefined;
      if (word) return { kind: 'comparison', word };
      return { kind: 'withheld', word: 'Not shown' };
    }
  }
}
