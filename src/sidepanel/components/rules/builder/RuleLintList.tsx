/**
 * @module sidepanel/components/rules/builder/RuleLintList
 * @description The builder's findings beneath the condition editor: its problems, then its notes
 * behind an **N notes** disclosure.
 *
 * @remarks
 * - Each row states the finding in plain words ({@link lintCopy}), offers its location as
 *   `line:column` (selecting the span in the editor), names any other rule it is about as an
 *   openable chip, and carries its fix as one button.
 * - The region is static: rows are not announced per keystroke. A single polite status line says
 *   how many issues (problems) and notes there are, "N issues, M notes", leaving out a part that
 *   is zero, and says nothing when there are none. The issue count matches the card's badge. A
 *   lint whose input has not loaded is silent, so zero findings is not asserted as a clean draft.
 * - Which list a finding joins is its code's (`lintPlacement.LINT_PLACEMENT`), and severity drives the
 *   glyph colour through a `Record`, never a string branch. The words come from `lintCopy`, so
 *   nothing here gates on copy.
 */
import React, { useId, useState } from 'react';
import { Button, EntityLink, ListRow, type GroupNameResolver } from '../../shared';
import Icon, { type IconType } from '../../shared/Icon';
import type { Finding, LintSeverity } from '../../../../shared/rules/builder/lint';
import { lineColOf } from '../../../../shared/rules/builder/document';
import { pluralize } from '../../../../shared/utils/plural';
import { fixLabel, lintCopy } from './lintCopy';
import { isNote } from './lintPlacement';

/** Props for {@link RuleLintList}. */
export interface RuleLintListProps {
  /** The findings to show, in the lint's order. */
  findings: readonly Finding[];
  /** The text the findings were computed from; their spans point into it. */
  source: string;
  /**
   * Whether {@link RuleLintListProps.source} is still the editor's text. While it
   * is not (the reader is mid-typing), locations and fixes wait.
   */
  current: boolean;
  /** Select a finding's span in the editor. */
  onLocate: (finding: Finding) => void;
  /** Apply a finding's fix. */
  onFix: (finding: Finding) => void;
  /** Names a group id a sentence mentions. */
  resolveGroupName?: GroupNameResolver;
  /** Names a rule id a finding points at; an unnamed id is shown as an id. */
  ruleNameById?: (ruleId: string) => string | undefined;
}

const SEVERITY_ICON: Record<LintSeverity, IconType> = {
  danger: 'alert',
  warning: 'alert',
  info: 'book',
};

const SEVERITY_TONE: Record<LintSeverity, string> = {
  danger: 'text-danger',
  warning: 'text-warning',
  info: 'text-primary-text',
};

/** The other rules a finding is about, or none. */
function ruleIdsOf(finding: Finding): readonly string[] {
  switch (finding.code) {
    case 'cascade-upstream':
    case 'cascade-downstream':
    case 'duplicate-condition':
    case 'name-taken':
      return finding.data.ruleIds;
    default:
      return [];
  }
}

/** Props for {@link LintRow}. */
interface LintRowProps extends Omit<RuleLintListProps, 'findings'> {
  /** The finding this row states. */
  finding: Finding;
}

/** One finding: its sentence, its location, the rules it names and its fix. */
const LintRow: React.FC<LintRowProps> = ({
  finding,
  source,
  current,
  onLocate,
  onFix,
  resolveGroupName,
  ruleNameById,
}) => {
  const location =
    finding.span && finding.span[0] <= source.length ? lineColOf(source, finding.span[0]) : null;
  const label = fixLabel(finding);
  const ruleIds = ruleIdsOf(finding);
  return (
    <ListRow as="li" density="row">
      <div className="flex items-start gap-2">
        <Icon
          type={SEVERITY_ICON[finding.severity]}
          size="sm"
          className={`mt-0.5 shrink-0 ${SEVERITY_TONE[finding.severity]}`}
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm break-words text-neutral-900">
            {lintCopy(finding, resolveGroupName)}
          </p>
          {(location || label || ruleIds.length > 0) && (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {location && (
                <Button
                  variant="link"
                  size="sm"
                  disabled={!current}
                  onClick={() => onLocate(finding)}
                  ariaLabel={`Select line ${location.line}, column ${location.column} in the editor`}
                  className="font-mono"
                >
                  {`${location.line}:${location.column}`}
                </Button>
              )}
              {ruleIds.map((ruleId) => (
                <EntityLink key={ruleId} type="rule" id={ruleId} name={ruleNameById?.(ruleId)} />
              ))}
              {label && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!current}
                  onClick={() => onFix(finding)}
                >
                  {label}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </ListRow>
  );
};

/** The findings list. */
const RuleLintList: React.FC<RuleLintListProps> = ({ findings, ...rowProps }) => {
  const [open, setOpen] = useState(false);
  const notesId = useId();
  const problems = findings.filter((finding) => !isNote(finding));
  const notes = findings.filter(isNote);
  const rows = (list: readonly Finding[]) =>
    list.map((finding, index) => (
      <LintRow
        key={`${finding.code}-${finding.span?.[0] ?? 'rule'}-${index}`}
        finding={finding}
        {...rowProps}
      />
    ));

  return (
    // The status line stays mounted at zero so the next count is announced; the margin does not.
    <div className={findings.length > 0 ? 'mt-(--sp-card) space-y-2' : undefined}>
      <p role="status" className="sr-only">
        {[
          problems.length > 0 ? pluralize(problems.length, 'issue') : '',
          notes.length > 0 ? pluralize(notes.length, 'note') : '',
        ]
          .filter(Boolean)
          .join(', ')}
      </p>
      {problems.length > 0 && (
        <ul className="space-y-2" aria-label="Problems">
          {rows(problems)}
        </ul>
      )}
      {notes.length > 0 && (
        <div>
          <Button
            variant="ghost"
            size="xs"
            icon={open ? 'chevron-down' : 'chevron-right'}
            expanded={open}
            controls={notesId}
            onClick={() => setOpen((was) => !was)}
          >
            {pluralize(notes.length, 'note')}
          </Button>
          <ul id={notesId} hidden={!open} className="mt-1 space-y-2" aria-label="Notes">
            {open && rows(notes)}
          </ul>
        </div>
      )}
    </div>
  );
};

export default RuleLintList;
