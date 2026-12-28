/**
 * @module sidepanel/components/flows/listedFields
 * @description Which of a step's fields its card lists, and which are drawn another way.
 */
import type { FlowField, FlowFieldValue, FlowStep } from '../../../shared/workflows/types';
import { valuesInside } from '../../../shared/workflows/fieldValue';
import type { NumberedStep } from '../../flows/flowModel';

/** What a Lookup returns when no row matches. A row is keyed `row`, whatever was typed for it. */
export const isLookupOtherwise = ({ key, rowName }: FlowField): boolean =>
  key === 'else' && rowName === undefined;

/** Whether a request card has contents to say are not shown. */
export const isRequestKeptBack = ({ layout, fields }: FlowStep): boolean =>
  layout === 'request' &&
  fields.some(({ value }) => valuesInside(value).some(({ kind }) => kind === 'withheld'));

/** What a card says for itself: a blank, that a table is chosen, or its request's one line. */
const isUnlisted = (value: FlowFieldValue, layout: FlowStep['layout']): boolean =>
  value.kind === 'blank' ||
  value.kind === 'table' ||
  (value.kind === 'withheld' && layout === 'request');

/**
 * The fields a card lists by label. One with nothing to show is left out unless someone named it.
 * A condition that decides a branch is on that branch instead.
 */
export function listedFields({ step, branches }: NumberedStep): FlowField[] {
  const { layout, fields } = step;
  if (layout === 'takes') return [];
  const onBranches = new Set(branches.map(({ test }) => test));
  return fields.filter((field) => {
    if (onBranches.has(field.key)) return false;
    const isNamed = field.rowName !== undefined;
    if (layout === 'lookup' && (isNamed || isLookupOtherwise(field))) return false;
    if (layout === 'object' && isNamed) return false;
    return isNamed || !isUnlisted(field.value, layout);
  });
}
