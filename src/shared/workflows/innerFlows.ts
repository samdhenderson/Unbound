/**
 * @module shared/workflows/innerFlows
 * @description Finds the whole flows a card keeps inside itself, and the flow it runs on an error.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import { z } from 'zod';
import { rawFlowSchema, type RawField, type RawFlow } from '../schemas/workflows';
import { ownValue } from './fieldValue';
import type { CardFields } from './flowPins';
import type { FlowBranchName, FlowField } from './types';

export interface InnerFlow {
  /** The field it is kept in, or `null` for the one run on an error. */
  fieldKey: string | null;
  when: FlowBranchName;
  /** The group its field is in, which its condition shares. */
  group: string | null;
  flo: RawFlow;
}

const LOOPS = /^root:kernel:(list|object):[^:]+:\w*each$/i;
const TRY = /^root:kernel:control:[^:]+:tryCatch$/;
const IF_ELSE_IF = /^root:kernel:control:[^:]+:branch$/;

const policySchema = z
  .object({ error: z.object({ type: z.string().nullish(), flo: z.unknown() }).nullish() })
  .nullish();

const holdsFlow = (data: unknown): boolean =>
  typeof data === 'object' && data !== null && 'methods' in data;

const innerFlowOf = (data: unknown): RawFlow | null =>
  holdsFlow(data) ? (rawFlowSchema.shape.flo.safeParse(data).data ?? null) : null;

function branchName(address: string, group: string | null | undefined): FlowBranchName {
  if (LOOPS.test(address)) return 'Each item';
  if (TRY.test(address)) return 'Try';
  if (!IF_ELSE_IF.test(address)) return 'Inside';
  if (group === 'if') return 'If';
  if (group === 'else') return 'Else';
  // An Else If's group is a random id. With none at all, which branch it is was not said.
  return group ? 'Else if' : 'Inside';
}

/** The flows kept in a card's fields, in the order the card shows them. */
export function flowsInFields(address: string, fields: CardFields): InnerFlow[] {
  const placeOf = ({ metadata }: RawField) => metadata?.index ?? 0;
  const rank: Partial<Record<FlowBranchName, number>> = { If: -1, Else: 1 };
  return [...fields]
    .sort(([, a], [, b]) => placeOf(a) - placeOf(b))
    .flatMap(([fieldKey, field]): InnerFlow[] => {
      // By its type alone: a row someone named `flo` is not a flow.
      const flo = field.value?.type === 'flo' ? innerFlowOf(field.value.data) : null;
      if (!flo) return [];
      return [
        { fieldKey, when: branchName(address, field.group), group: field.group ?? null, flo },
      ];
    })
    .sort((a, b) => (rank[a.when] ?? 0) - (rank[b.when] ?? 0));
}

/**
 * What a card runs on an error: a flow of its own, another flow named in a field, or nothing. A
 * setting in another shape gives a field that was not read, since it may name a flow.
 */
export function onError(policy: unknown): { inner?: InnerFlow; field?: FlowField } {
  const parsed = policySchema.safeParse(policy);
  const error = parsed.data?.error;
  const namesFlow =
    error && (error.flo !== undefined || error.type === 'flo' || error.type === 'handler');
  if (parsed.success && !namesFlow) return {};
  const flo = innerFlowOf(error?.flo);
  if (flo) return { inner: { fieldKey: null, when: 'If error', group: null, flo } };
  return { field: unreadHandler(error?.flo) };
}

/** The field for a flow run on an error, which the card keeps among its settings. */
export const unreadHandler = (data: unknown): FlowField => ({
  key: 'on-error',
  label: 'Flow run on an error',
  value: ownValue({ key: 'flo', value: { type: 'flo', data } }),
});
