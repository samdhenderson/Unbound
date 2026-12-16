/**
 * @module sidepanel/components/shared/clauseConnectiveLabel
 * @description The eyebrow over a clause-ledger connective group, naming both its meaning and
 * its operator. Shared by `ClauseLedgerBranch` and the ledger's root line.
 *
 * @see docs/components.md
 */
import type { ConnectiveNode } from '../../../shared/rules/explainExpression';

/** Connective kind → the eyebrow label naming both its meaning and its operator. */
export const CONNECTIVE_LABEL: Record<ConnectiveNode['kind'], string> = {
  and: 'All must match · AND',
  or: 'Any satisfies · OR',
};
