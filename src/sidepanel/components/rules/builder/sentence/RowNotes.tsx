/**
 * @module sidepanel/components/rules/builder/sentence/RowNotes
 * @description What is said under a row: the refusal of an edit made on it, the lint findings
 * whose span lies in it, the unknown-attribute warning, and the mark on how an unset
 * attribute reads.
 *
 * @remarks
 * - The refusal is dismissable, and focus returns to the row.
 * - Each lint finding carries its fix as a link.
 * - The unknown-attribute warning offers **Choose another attribute**.
 * - An `unknown-attribute` finding on the row's subject says what the warning says, so its
 *   fix joins the warning's line instead of a second line.
 * - A `case-variants` finding is a compact strip: the spellings held, its sentence (with the
 *   counts) on the mark, and **Ignore case**.
 * - How an unset attribute reads is a small badge, its sentence on the mark. So is a clause the
 *   preview cannot answer (`unevaluable-here`): **Not previewed**, its reason on the mark.
 * - {@link OrderMark}, rendered inside the row's tile: **Order matters** on a group-rule row
 *   whose place can change the verdict.
 */
import React from 'react';
import { AlertMessage, Badge, ReasonMark, TextLink } from '../../../shared';
import Icon from '../../../shared/Icon';
import type { Finding, LintCode, LintSeverity } from '../../../../../shared/rules/builder/lint';
import { rowOrderMatters } from '../../../../../shared/rules/builder/sentence/orderMatters';
import type {
  SentenceGroup,
  SentenceItem,
  SentenceValue,
} from '../../../../../shared/rules/builder/sentence/types';
import { nodeAt } from '../../../../../shared/rules/builder/tree/navigate';
import { UNSET_MARK, UNSET_NOTE } from '../expression/expressionCopy';
import { unsetNoteOf } from '../expression/expressionModel';
import { caseVariantSpellings, fixLabel, lintCopy, rowMarkReason } from '../lintCopy';
import { useSentence } from './sentenceContext';
import { ORDER_MARK, ROW_WARNING } from './sentenceLabels';
import { pathKey, samePath } from './treePaths';

/** Props for {@link RowNotes}. */
interface RowNotesProps {
  /** The row. */
  item: SentenceItem;
  /** Open the subject's picker, for **Choose another attribute**. */
  onChooseSubject?: () => void;
}

/** A row finding that shows as a short badge, its sentence on the mark, by code. */
const ROW_MARK: Partial<Record<LintCode, string>> = { 'unevaluable-here': 'Not previewed' };

const SEVERITY_TONE: Record<LintSeverity, string> = {
  danger: 'text-danger',
  warning: 'text-warning-text',
  info: 'text-primary-text',
};

/** A condition's subject attribute, under any steps. */
function subjectAttribute(item: SentenceItem) {
  if (item.kind !== 'condition') return undefined;
  const base: SentenceValue = item.subject.kind === 'chain' ? item.subject.base : item.subject;
  return base.kind === 'attribute' ? base : undefined;
}

/** One line under a row: an icon toned by severity, the words, and links. */
const NoteLine: React.FC<{ severity: LintSeverity; children: React.ReactNode }> = ({
  severity,
  children,
}) => (
  <p className="flex min-w-0 items-start gap-1.5 text-xs text-neutral-700">
    <Icon
      type={severity === 'info' ? 'book' : 'alert'}
      size="xs"
      className={`mt-0.5 shrink-0 ${SEVERITY_TONE[severity]}`}
    />
    <span className="min-w-0">{children}</span>
  </p>
);

/** How an unset attribute reads, as a badge with its sentence on the mark. */
const UnsetMark: React.FC<{ code: keyof typeof UNSET_NOTE }> = ({ code }) => (
  <div>
    <ReasonMark tone="plain" reason={UNSET_NOTE[code]}>
      <Badge>{UNSET_MARK[code]}</Badge>
    </ReasonMark>
  </div>
);

/** The notes under a row. */
const RowNotes: React.FC<RowNotesProps> = ({ item, onChooseSubject }) => {
  const { editing, lint } = useSentence();
  const { notice } = editing;
  const findings = lint?.anchored.byRow.get(pathKey(item.path)) ?? [];
  const fixLink = (finding: Finding) => {
    const label = lint?.current && finding.fix ? fixLabel(finding) : null;
    return label && lint ? (
      <TextLink size="sm" className="ml-1.5" onClick={() => lint.onFix(finding)}>
        {label}
      </TextLink>
    ) : null;
  };
  const attribute = subjectAttribute(item);
  const unknown = attribute?.standing === 'unknown' ? attribute : undefined;
  const merged = unknown ? findings.find((f) => f.code === 'unknown-attribute') : undefined;
  const node = nodeAt(editing.tree, item.path);
  const unset = node ? unsetNoteOf(node) : undefined;
  return (
    <>
      {notice && samePath(notice.path, item.path) && (
        <AlertMessage
          message={{ text: notice.message, type: 'danger' }}
          onDismiss={editing.dismissNotice}
        />
      )}
      {unknown && (
        <NoteLine severity="warning">
          {ROW_WARNING.unknownAttribute(
            unknown.attribute ?? unknown.internal ?? '',
            unknown.source,
          )}
          {onChooseSubject && (
            <TextLink
              size="sm"
              className="ml-1.5 relative after:absolute after:inset-x-0 after:-inset-y-1"
              onClick={onChooseSubject}
            >
              {ROW_WARNING.chooseAnother}
            </TextLink>
          )}
          {merged && fixLink(merged)}
        </NoteLine>
      )}
      {findings
        .filter((finding) => finding !== merged)
        .map((finding, i) => {
          const sentence = lintCopy(finding, lint?.resolveGroupName);
          const mark = ROW_MARK[finding.code];
          if (mark) {
            return (
              <div key={`${finding.code}-${i}`}>
                <ReasonMark tone="plain" reason={rowMarkReason(finding, lint?.resolveGroupName)}>
                  <Badge>{mark}</Badge>
                </ReasonMark>
                {fixLink(finding)}
              </div>
            );
          }
          if (finding.code === 'case-variants') {
            const { shown, more } = caseVariantSpellings(finding.data);
            return (
              <NoteLine key={`${finding.code}-${i}`} severity={finding.severity}>
                <ReasonMark tone="plain" reason={sentence}>
                  <span className="truncate font-mono">
                    {[...shown, ...(more > 0 ? [`+${more}`] : [])].join(' · ')}
                  </span>
                </ReasonMark>
                {fixLink(finding)}
              </NoteLine>
            );
          }
          return (
            <NoteLine key={`${finding.code}-${i}`} severity={finding.severity}>
              {sentence}
              {fixLink(finding)}
            </NoteLine>
          );
        })}
      {unset && <UnsetMark code={unset} />}
    </>
  );
};

/**
 * The order mark, inside the row's tile so it reads as that row's: on a group rule, a row
 * that can stop Okta where its place can change the verdict (`orderMatters`).
 *
 * @param props - The row and the group holding it.
 */
export const OrderMark: React.FC<{ item: SentenceItem; parent?: SentenceGroup }> = ({
  item,
  parent,
}) => {
  const { editing, offer } = useSentence();
  // A group's own tile is not marked: the rows in it are.
  const marked =
    item.kind !== 'group' &&
    offer.surface === 'groupRule' &&
    rowOrderMatters(
      { sentence: editing.sentence, tree: editing.tree, source: editing.source },
      item,
      parent,
    );
  return marked ? (
    <div>
      <ReasonMark tone="plain" reason={ORDER_MARK.reason}>
        <Badge>{ORDER_MARK.mark}</Badge>
      </ReasonMark>
    </div>
  ) : null;
};

/**
 * The unset note under a condition's root line when the root is a `!` around
 * one attribute (`!user.isContractor`): the root has no row of its own, so
 * its note would otherwise go unsaid.
 *
 * @param props - The root group.
 */
export const RootNotes: React.FC<{ group: SentenceGroup }> = ({ group }) => {
  const { editing } = useSentence();
  const node =
    group.mode === 'none' && !group.implicit ? nodeAt(editing.tree, group.path) : undefined;
  const unset = node ? unsetNoteOf(node) : undefined;
  return unset ? <UnsetMark code={unset} /> : null;
};

export default RowNotes;
