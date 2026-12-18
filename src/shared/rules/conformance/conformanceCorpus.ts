/**
 * @module shared/rules/conformance/conformanceCorpus
 * @description Every conformance row, operators first, then functions. See
 * docs/rule-expression.md, "Conformance corpus".
 */
import { FUNCTION_ROWS } from './conformanceFunctionRows';
import { OPERATOR_ROWS } from './conformanceOperatorRows';
import type { ConformanceRow } from './conformanceTypes';

/** The whole corpus. */
export const CONFORMANCE_ROWS: readonly ConformanceRow[] = [...OPERATOR_ROWS, ...FUNCTION_ROWS];
