/**
 * @module sidepanel/components/rules/builder/preview/PreviewAnswer
 * @description The preview's answer: one large number of would-be members in one fixed slot, and
 * under it one progress slot. Every state fills the same two slots: a quiet word before a read,
 * a skeleton and a bar while reading, the failure as a danger mark, or the number, withheld in
 * place when it cannot be stated.
 *
 * @remarks
 * - A withheld answer is never `0`: its word holds the number's place, its reason rides on the
 *   mark, and the unit is dropped, since no count stands in front of it.
 * - One live region, always mounted, says what is reading and when held members are re-checked.
 *   It is on screen only to say the search passed the people cap, and what to do instead.
 *
 * @see docs/claims.md
 */
import React from 'react';
import type { BuilderPreviewView, PreviewProgress } from './useBuilderPreview';
import {
  COUNT_WITHHELD_TEXT,
  FAILURE_TEXT,
  progressCount,
  progressText,
  READING_WORD,
  SEARCH_OVER_CAP_NEXT,
  SEARCH_OVER_CAP_TEXT,
  STALE_TEXT,
  WITHHELD_WORD,
} from './previewCopy';
import { staleAttributesText } from './scopeCopy';
import { UNDETERMINED_WORD } from '../../../shared/verdictWords';
import WithheldMark from './WithheldMark';

/** Props for {@link PreviewAnswer}. */
export interface PreviewAnswerProps {
  view: BuilderPreviewView;
  /** The reader chose Org-wide over a held group: nothing is counted until **Preview**. */
  orgOffer: boolean;
}

const UNIT = 'would be members';

/** How far a read has got, as a fraction and its count. */
function progressOf(progress: PreviewProgress): { fraction: number | null; count: string } {
  if (progress.kind === 'scope') {
    const { read, memberCount } = progress;
    return {
      fraction: memberCount ? Math.min(read / memberCount, 1) : null,
      count: progressCount(read, memberCount),
    };
  }
  const { legsDone, legsTotal } = progress.progress;
  return {
    fraction: legsTotal === 0 ? 0 : legsDone / legsTotal,
    count: progressCount(legsDone, legsTotal === 0 ? null : legsTotal),
  };
}

/** The thin determinate bar and its count. Decorative: the live region says it in words. */
const ProgressLine: React.FC<{ progress: PreviewProgress }> = ({ progress }) => {
  const { fraction, count } = progressOf(progress);
  return (
    <div aria-hidden="true" className="flex h-4 items-center gap-(--sp-inline)">
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-neutral-100">
        {fraction !== null && (
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-(--dur-quick) ease-standard"
            style={{ width: `${Math.round(fraction * 100)}%` }}
          />
        )}
      </div>
      <span className="text-xs text-neutral-600 tabular-nums">{count}</span>
    </div>
  );
};

/** What the card says when the org-wide search passed the people cap; `null` when it did not. */
function overCapText(view: BuilderPreviewView): string | null {
  if (view.kind === 'needs-scope' && view.reason === 'search-over-cap') {
    return view.scope.phase === 'unpicked'
      ? `${SEARCH_OVER_CAP_TEXT} ${SEARCH_OVER_CAP_NEXT}`
      : SEARCH_OVER_CAP_TEXT;
  }
  return view.kind === 'done' && view.searchWithheld === 'search-over-cap'
    ? SEARCH_OVER_CAP_TEXT
    : null;
}

/** The number slot's content for a view. */
function answerOf(view: BuilderPreviewView, orgOffer: boolean): React.ReactNode {
  if (orgOffer) return <WithheldMark word={WITHHELD_WORD.notRun} size="lg" />;
  switch (view.kind) {
    case 'idle':
      return <WithheldMark word={WITHHELD_WORD.idle} size="lg" />;
    case 'withheld':
      return <WithheldMark word={WITHHELD_WORD.notConnected} size="lg" />;
    case 'armed':
      return <WithheldMark word={WITHHELD_WORD.notRun} size="lg" />;
    case 'needs-scope':
      return (
        <WithheldMark
          word={overCapText(view) === null ? WITHHELD_WORD.notRun : WITHHELD_WORD.stated}
          size="lg"
        />
      );
    case 'stale-attributes':
      return (
        <WithheldMark
          word={UNDETERMINED_WORD}
          reason={staleAttributesText(view.group.name, view.missing)}
          size="lg"
        />
      );
    case 'running':
      return (
        <>
          <span aria-hidden="true" className="skeleton block h-7 w-20 rounded" />
          <span className="sr-only">{READING_WORD}</span>
        </>
      );
    case 'failed':
      return (
        <WithheldMark
          word={WITHHELD_WORD.notRead}
          reason={FAILURE_TEXT[view.reason]}
          size="lg"
          tone="danger"
        />
      );
    case 'done': {
      const { wouldBe } = view.outcome.stepDown;
      if (wouldBe.state !== 'known') {
        return (
          <WithheldMark
            word={WITHHELD_WORD.stated}
            reason={COUNT_WITHHELD_TEXT[wouldBe.reason]}
            size="lg"
          />
        );
      }
      return (
        <span
          className={`flex items-baseline gap-x-(--sp-inline) transition-opacity duration-(--dur-quick) ${
            view.stale ? 'opacity-50' : ''
          }`}
        >
          <span className="text-2xl leading-8 font-semibold text-neutral-900 tabular-nums">
            {wouldBe.n.toLocaleString()}
          </span>
          <span className="text-sm text-neutral-600">{UNIT}</span>
        </span>
      );
    }
  }
}

/** What the live region says for a view: the read's progress, the re-check, or nothing. */
function statusOf(view: BuilderPreviewView): string {
  if (view.kind === 'running') return progressText(view.progress);
  if (view.kind === 'done' && view.stale) return STALE_TEXT;
  return '';
}

/** The answer slot and the progress slot under it. */
const PreviewAnswer: React.FC<PreviewAnswerProps> = ({ view, orgOffer }) => {
  const overCap = overCapText(view);
  return (
    <div>
      <div className="flex h-9 items-center">{answerOf(view, orgOffer)}</div>
      <div className="h-4">
        {view.kind === 'running' && <ProgressLine progress={view.progress} />}
      </div>
      <p role="status" className={overCap === null ? 'sr-only' : 'text-sm text-neutral-700'}>
        {statusOf(view) || overCap}
      </p>
    </div>
  );
};

export default PreviewAnswer;
