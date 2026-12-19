/**
 * @module sidepanel/components/rules/builder/lintPlacement
 * @description Where each lint finding shows in the builder, by its code: listed as a problem,
 * behind the notes disclosure, or not listed because it is said once elsewhere.
 *
 * @remarks
 * - Pure, so the guide's builder scenes can read it without the rung's snapshot reads.
 *
 * @see docs/rule-builder.md
 */
import type { Finding, LintCode } from '../../../../shared/rules/builder/lint';

/**
 * Where a finding shows, by its code. Severity is the code's, so the code decides:
 * - `problem`: the condition is wrong as written, whether or not the save gate withholds Save
 *   for it. Shown, and counted in the Condition card's **N issues**. Envelope codes show on
 *   their own card.
 * - `note`: advice. Behind the list's **N notes** disclosure.
 * - `unlisted`: said elsewhere, once. An empty editor is a starting state (the card's
 *   **Required**); a parse failure and an over-long text are the editor's own error, at
 *   their location, with the parse error's fix beside it (`useRuleLint`'s `fieldFix`).
 */
type LintPlacement = 'problem' | 'note' | 'unlisted';

export const LINT_PLACEMENT: Readonly<Record<LintCode, LintPlacement>> = {
  empty: 'unlisted',
  'parse-error': 'unlisted',
  'too-long': 'unlisted',
  'list-square-brackets': 'problem',
  'strict-equality': 'problem',
  semicolon: 'problem',
  'stray-comma': 'problem',
  'chained-comparison': 'problem',
  'mixed-connectives': 'note',
  'csv-attribute': 'note',
  'not-a-boolean': 'problem',
  'refused-function': 'problem',
  'arg-count': 'problem',
  'arg-type-mismatch': 'problem',
  'source-outside-surface': 'problem',
  'top-level-field': 'problem',
  'compare-type-mismatch': 'problem',
  'refused-at-save': 'problem',
  'unevaluable-here': 'note',
  'unknown-attribute': 'problem',
  'list-attribute-equality': 'problem',
  'boolean-string-mismatch': 'problem',
  'number-string-mismatch': 'problem',
  'name-based-group-reference': 'problem',
  'cascade-upstream': 'note',
  'cascade-downstream': 'note',
  'duplicate-condition': 'problem',
  'name-empty': 'problem',
  'name-too-long': 'problem',
  'name-taken': 'problem',
  'targets-none': 'problem',
  'targets-over-limit': 'problem',
  'case-variants': 'problem',
  'zero-matches': 'problem',
};

/** Whether a finding is advice, shown behind the notes disclosure. */
export const isNote = (finding: Finding): boolean => LINT_PLACEMENT[finding.code] === 'note';
