/**
 * @module sidepanel/components/rules/builder/preview/PreviewTargets
 * @description One row per target group: its name, then who would join (`+N`) and leave (`−N`)
 * in two fixed columns. A row with listed changes is itself the disclosure: it expands to the
 * people, each with the clause ledger behind it.
 *
 * @remarks
 * - The columns hold their place in every state: dashes before a read, skeletons while
 *   reading, counts or withheld marks after. A withheld cell is a word whose reason rides on the
 *   mark; both cells withheld for one reason merge into one mark across the columns.
 * - Leavers whose departure cannot be determined are counted on the row, under the name.
 * - A list is never presented as a population: a truncated list says "3 of 45", and one with
 *   no known total says how many are listed.
 *
 * @see docs/rule-builder.md
 */
import React, { useId, useState } from 'react';
import { Badge, ReasonMark, StretchedButton, type GroupNameResolver } from '../../../shared';
import Icon from '../../../shared/Icon';
import type { MembershipChange } from '../../../../../shared/rules/builder/preview/previewInputs';
import type { OktaUser } from '../../../../../shared/types';
import type {
  LoseShown,
  PreviewOutcome,
  Shown,
  TargetTiles,
  TileWithheldReason,
} from './previewOutcome';
import {
  listedText,
  TILE_WITHHELD_TEXT,
  tileMark,
  undecidedLossLine,
  undeterminedCountText,
  WITHHELD_WORD,
} from './previewCopy';
import PreviewChangedPerson from './PreviewChangedPerson';
import WithheldMark from './WithheldMark';

/** Props for {@link PreviewTargets}. */
export interface PreviewTargetsProps {
  /** The rule's target groups, in its order. */
  groupIds: readonly string[];
  /** The finished outcome; `null` before one. */
  outcome: PreviewOutcome | null;
  /** A read is running: the cells show skeletons. */
  reading: boolean;
  /** The edit has moved past the outcome: the counts dim until it is re-decided. */
  stale?: boolean;
  /** The draft condition the outcome was decided against. Untrusted. */
  expression: string;
  resolveGroupName?: GroupNameResolver;
}

/** The two columns: one track each, right-aligned, so counts line up from row to row. */
const COLUMNS = 'grid grid-cols-[repeat(2,6rem)] items-center justify-items-end gap-x-1';

const Skel = () => <span aria-hidden="true" className="skeleton block h-5 w-9 rounded-md" />;
const Dash = () => (
  <span aria-hidden="true" className="text-sm text-neutral-400">
    –
  </span>
);

/** A signed count badge, read by a screen reader as "41 join". */
const CountBadge: React.FC<{ n: number; sign: '+' | '−' }> = ({ n, sign }) => (
  <Badge variant={n === 0 ? 'neutral' : sign === '+' ? 'success' : 'warning'}>
    <span aria-hidden="true">
      {sign}
      {n.toLocaleString()}
    </span>
    <span className="sr-only">
      {n.toLocaleString()} {sign === '+' ? 'join' : 'leave'}
    </span>
  </Badge>
);

/** A tile reason's mark: a stated zero, or a withheld word with its reason. */
const TileMarkCell: React.FC<{ reason: TileWithheldReason; sign: '+' | '−' }> = ({
  reason,
  sign,
}) => {
  const mark = tileMark(reason);
  const text = TILE_WITHHELD_TEXT[reason];
  return mark.kind === 'zero' ? (
    <ReasonMark reason={text} tone="plain" glyph={false}>
      <CountBadge n={0} sign={sign} />
    </ReasonMark>
  ) : (
    <WithheldMark word={mark.word} reason={text} />
  );
};

const GainCell: React.FC<{ gain: Shown<TileWithheldReason> }> = ({ gain }) =>
  gain.state === 'known' ? (
    <CountBadge n={gain.n} sign="+" />
  ) : (
    <TileMarkCell reason={gain.reason} sign="+" />
  );

const LoseCell: React.FC<{ lose: LoseShown }> = ({ lose }) =>
  lose.state === 'known' && lose.n === 0 && lose.undetermined.length > 0 ? (
    // No count: "0 leave" beside members nobody could decide would read as an answer.
    <WithheldMark word={WITHHELD_WORD.predicted} reason={undecidedLossLine(lose.undetermined)} />
  ) : lose.state === 'known' ? (
    <CountBadge n={lose.n} sign="−" />
  ) : (
    <TileMarkCell reason={lose.reason} sign="−" />
  );

/** The reason both cells share, when both are withheld for it; such cells merge into one mark. */
function sharedWithheld(target: TargetTiles): TileWithheldReason | null {
  const { gain, lose } = target;
  if (gain.state !== 'withheld' || lose.state !== 'withheld') return null;
  if (gain.reason !== lose.reason) return null;
  return tileMark(gain.reason).kind === 'withheld' ? gain.reason : null;
}

/** The row's two columns for its state. */
const Cells: React.FC<{ target: TargetTiles | null; reading: boolean }> = ({ target, reading }) => {
  if (reading) {
    return (
      <>
        <Skel />
        <Skel />
      </>
    );
  }
  if (target === null) {
    return (
      <>
        <Dash />
        <Dash />
        <span className="sr-only">{WITHHELD_WORD.notRun}</span>
      </>
    );
  }
  const shared = sharedWithheld(target);
  if (shared !== null) {
    return (
      <span className="col-span-2">
        <TileMarkCell reason={shared} sign="+" />
      </span>
    );
  }
  return (
    <>
      <GainCell gain={target.gain} />
      <LoseCell lose={target.lose} />
    </>
  );
};

/** One target group's row. */
const TargetRow: React.FC<{
  groupId: string;
  target: TargetTiles | null;
  reading: boolean;
  stale: boolean;
  changes: readonly MembershipChange[];
  sampleUsers: ReadonlyMap<string, OktaUser>;
  expression: string;
  resolveGroupName?: GroupNameResolver;
}> = ({ groupId, target, reading, stale, changes, sampleUsers, expression, resolveGroupName }) => {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const name = resolveGroupName?.(groupId);
  const undetermined =
    target?.lose.state === 'known' && target.lose.undetermined.length > 0
      ? target.lose.undetermined
      : null;
  const discloses = changes.length > 0;
  const total =
    target &&
    target.gain.state === 'known' &&
    target.lose.state === 'known' &&
    undetermined === null
      ? target.gain.n + target.lose.n
      : null;
  const listed = listedText(changes.length, total);
  return (
    <li>
      <div className="relative flex min-h-8 flex-wrap items-center gap-x-(--sp-inline) gap-y-1 py-1">
        {discloses && (
          <StretchedButton
            label={name ?? groupId}
            expanded={open}
            controls={bodyId}
            title=""
            onClick={() => setOpen((v) => !v)}
          />
        )}
        <span className="flex min-w-0 flex-1 basis-32 items-start gap-1">
          <span aria-hidden="true" className="flex h-5 w-4 shrink-0 items-center">
            {discloses && (
              <Icon
                type="chevron-right"
                size="sm"
                className={`text-neutral-400 transition-transform duration-(--dur-quick) ease-standard ${
                  open ? 'rotate-90' : ''
                }`}
              />
            )}
          </span>
          <span className="flex min-w-0 flex-col items-start">
            {name === undefined ? (
              <span className="text-sm italic text-neutral-600" title={groupId}>
                Group name not loaded
              </span>
            ) : (
              <span className="line-clamp-2 break-words text-sm font-medium text-neutral-900">
                {name}
              </span>
            )}
            {undetermined && (
              <span className="relative z-10">
                <WithheldMark
                  word={undeterminedCountText(undetermined.length)}
                  reason={undecidedLossLine(undetermined)}
                />
              </span>
            )}
          </span>
        </span>
        <span
          className={`relative z-10 ms-auto ${COLUMNS} transition-opacity duration-(--dur-quick) ${
            stale ? 'opacity-50' : ''
          }`}
        >
          <Cells target={target} reading={reading} />
        </span>
      </div>
      {discloses && (
        <div id={bodyId} className="disclose" data-open={open} inert={!open || undefined}>
          <div>
            <div className="space-y-1 ps-5 pb-(--sp-row-y)">
              <ul className="space-y-1">
                {changes.map((change) => (
                  <PreviewChangedPerson
                    key={`${change.userId}:${change.change}`}
                    change={change}
                    user={sampleUsers.get(change.userId)}
                    expression={expression}
                    resolveGroupName={resolveGroupName}
                  />
                ))}
              </ul>
              {listed !== null && <p className="text-xs text-neutral-600 tabular-nums">{listed}</p>}
            </div>
          </div>
        </div>
      )}
    </li>
  );
};

/** The per-target rows; nothing when the rule has no target group. */
const PreviewTargets: React.FC<PreviewTargetsProps> = ({
  groupIds,
  outcome,
  reading,
  stale = false,
  expression,
  resolveGroupName,
}) => {
  const ids = outcome ? outcome.targets.map((t) => t.groupId) : groupIds;
  if (ids.length === 0) return null;
  return (
    <ul aria-label="Target groups" className="divide-y divide-neutral-100">
      {ids.map((groupId) => (
        <TargetRow
          key={groupId}
          groupId={groupId}
          target={outcome?.targets.find((t) => t.groupId === groupId) ?? null}
          reading={reading}
          stale={stale}
          changes={outcome?.changed.sample.filter((c) => c.groupId === groupId) ?? []}
          sampleUsers={outcome?.sampleUsers ?? new Map()}
          expression={expression}
          resolveGroupName={resolveGroupName}
        />
      ))}
    </ul>
  );
};

export default PreviewTargets;
