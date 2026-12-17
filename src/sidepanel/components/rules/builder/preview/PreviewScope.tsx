/**
 * @module sidepanel/components/rules/builder/preview/PreviewScope
 * @description The preview's population, stated once: the Org-wide and Within a group pills,
 * and, within a group, one band naming the group, its member count and Change.
 *
 * @remarks
 * - A pill that cannot be chosen stands down, focusable, with its reason on hover and focus.
 * - A badge that marks a stopped or refused read carries its reason the same way (`ReasonMark`).
 * - The band holds the group picker until a group is picked, then the group and its count in
 *   every later state, so the band keeps its place from sizing to the held answer.
 * - The picker is the rules surface's own `RuleTargetPicker`, labelled for this use.
 *
 * @see docs/rule-builder.md
 */
import React from 'react';
import { Badge, Button, EntityLink, FilterPill, ReasonMark } from '../../../shared';
import RuleTargetPicker, { type GroupHit } from '../../RuleTargetPicker';
import type { ScopeGroup } from '../../../../hooks/useGroupScopedPreview';
import type { BuilderPreviewView } from './useBuilderPreview';
import type { PillState } from './previewPresentation';
import { UNAVAILABLE_TEXT, WITHHELD_WORD } from './previewCopy';
import {
  memberCountText,
  readOfText,
  SCOPE_PICKER_LABEL,
  sizeFailedText,
  STOP_WORD,
  stopReasonText,
  TOO_LARGE_WORD,
  tooLargeText,
  unreportedCountText,
} from './scopeCopy';
import WithheldMark from './WithheldMark';
import ReasonHover from './ReasonHover';

const NONE_TAKEN: ReadonlySet<string> = new Set();

/** Props for {@link ScopePills}. */
export interface ScopePillsProps {
  mode: 'org' | 'group';
  org: PillState;
  group: PillState;
  onOrg: () => void;
  onGroup: () => void;
}

const Pill: React.FC<{
  label: string;
  active: boolean;
  state: PillState;
  onClick: () => void;
}> = ({ label, active, state, onClick }) => (
  <ReasonHover reason={state.kind === 'unavailable' ? state.reason : undefined}>
    <FilterPill
      active={active}
      onClick={onClick}
      unavailableReason={state.kind === 'unavailable' ? state.reason : undefined}
    >
      {label}
    </FilterPill>
  </ReasonHover>
);

/** The two populations a preview can count. */
export const ScopePills: React.FC<ScopePillsProps> = ({ mode, org, group, onOrg, onGroup }) => (
  <div role="group" aria-label="Scope" className="flex flex-wrap gap-(--sp-inline)">
    <Pill label="Org-wide" active={mode === 'org'} state={org} onClick={onOrg} />
    <Pill label="Within a group" active={mode === 'group'} state={group} onClick={onGroup} />
  </div>
);

/** Props for {@link ScopeBand}. */
export interface ScopeBandProps {
  view: BuilderPreviewView;
  searchGroups?: (query: string) => Promise<GroupHit[]>;
  onPick: (group: ScopeGroup) => void;
  onClear: () => void;
}

/** The band's frame: "Within", the group, its count, and Change. */
const Band: React.FC<{
  group: { id?: string; name: string };
  count: React.ReactNode;
  onClear: (() => void) | { readonly unavailable: string };
}> = ({ group, count, onClear }) => (
  <div className="flex items-start gap-(--sp-inline) rounded-md bg-canvas px-(--sp-row-x) py-(--sp-row-y)">
    <div className="flex min-h-7 min-w-0 flex-1 flex-wrap items-center gap-x-(--sp-inline) gap-y-1">
      <span className="text-xs text-neutral-600">Within</span>
      <span className="min-w-0 max-w-full">
        <EntityLink type="group" id={group.id} name={group.name} />
      </span>
      <span className="flex items-center gap-(--sp-inline) whitespace-nowrap text-xs text-neutral-700 tabular-nums">
        {count}
      </span>
    </div>
    <ReasonHover reason={typeof onClear === 'function' ? undefined : onClear.unavailable}>
      <Button
        variant="link"
        size="xs"
        className="min-h-7"
        onClick={typeof onClear === 'function' ? onClear : undefined}
        unavailableReason={typeof onClear === 'function' ? undefined : onClear.unavailable}
        ariaLabel="Change group"
      >
        Change
      </Button>
    </ReasonHover>
  </div>
);

const countOrUnreported = (name: string, n: number | null) =>
  n === null ? (
    <WithheldMark word={WITHHELD_WORD.unreported} reason={unreportedCountText(name)} />
  ) : (
    memberCountText(n)
  );

/**
 * The group band, or `null` when the answer is org-wide.
 */
export const ScopeBand: React.FC<ScopeBandProps> = ({ view, searchGroups, onPick, onClear }) => {
  switch (view.kind) {
    case 'needs-scope': {
      const { scope } = view;
      if (scope.phase === 'unpicked') {
        if (!searchGroups) return null;
        return (
          <div className="rounded-md bg-canvas px-(--sp-row-x) py-(--sp-row-y)">
            <RuleTargetPicker
              label={SCOPE_PICKER_LABEL}
              searchGroups={searchGroups}
              takenIds={NONE_TAKEN}
              // The sizing read replaces the name with Okta's own; the id stands in until then.
              onPick={(group) => onPick({ id: group.id, name: group.name ?? group.id })}
            />
          </div>
        );
      }
      const { group } = scope;
      const count =
        scope.phase === 'sizing' ? (
          <span aria-hidden="true" className="skeleton block h-3 w-16 rounded" />
        ) : scope.phase === 'size-failed' ? (
          <WithheldMark word={WITHHELD_WORD.notRead} reason={sizeFailedText(group.name)} />
        ) : scope.phase === 'too-large' ? (
          <>
            {memberCountText(scope.memberCount)}
            <ReasonMark
              reason={tooLargeText(group.name, scope.memberCount)}
              tone="plain"
              glyph={false}
            >
              <Badge variant="warning">{TOO_LARGE_WORD}</Badge>
            </ReasonMark>
          </>
        ) : (
          countOrUnreported(group.name, scope.memberCount)
        );
      return <Band group={group} count={count} onClear={onClear} />;
    }
    case 'stale-attributes':
      return (
        <Band
          group={view.group}
          count={countOrUnreported(view.group.name, view.memberCount)}
          onClear={onClear}
        />
      );
    case 'running':
      if (view.progress.kind !== 'scope') return null;
      return (
        <Band
          group={{ id: view.progress.groupId, name: view.progress.groupName }}
          count={countOrUnreported(view.progress.groupName, view.progress.memberCount)}
          onClear={{ unavailable: UNAVAILABLE_TEXT.running }}
        />
      );
    case 'done': {
      const scope = view.outcome.coverage.scope;
      if (scope === null) return null;
      const { stop } = scope;
      const count =
        stop === 'finished' ? (
          countOrUnreported(scope.group.name, scope.memberCount)
        ) : (
          <>
            {readOfText(view.outcome.coverage.checked, scope.memberCount)}
            <ReasonMark reason={stopReasonText(stop, scope.mode)} tone="plain" glyph={false}>
              <Badge variant={stop === 'failed' ? 'danger' : 'warning'}>{STOP_WORD[stop]}</Badge>
            </ReasonMark>
          </>
        );
      return <Band group={scope.group} count={count} onClear={onClear} />;
    }
    default:
      return null;
  }
};
