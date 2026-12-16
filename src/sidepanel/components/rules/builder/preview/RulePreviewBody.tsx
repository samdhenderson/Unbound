/**
 * @module sidepanel/components/rules/builder/preview/RulePreviewBody
 * @description The builder's preview as two cards, a pure render of {@link BuilderPreviewView}:
 * "Who this catches" (scope, the answer, one row per target group, the breakdown, the test
 * user) and "On the target groups" (what rides on each target group).
 *
 * @remarks
 * - Fixed slots, top to bottom: the header's read button, the scope pills, the group band, the
 *   answer, the target rows, the breakdown. A state fills the slots; it does not add sentences,
 *   so the card holds its shape from idle through reading to the answer.
 * - The header button is **Preview** before a read, **Re-read** after, **Retry** after a failure,
 *   each with its cost as the second line; **Cancel** while reading; stood down with its reason
 *   when nothing can be read. `previewPresentation` decides it.
 * - Pressing Org-wide over a held group offers **Preview** for the org and keeps the group held;
 *   Within a group returns to it.
 *
 * @see docs/rule-builder.md
 */
import React, { useState } from 'react';
import { Button, DetailSection, Eyebrow, type GroupNameResolver } from '../../../shared';
import { costPhrase, costSentence } from '../../../../selection/verbs/costSentence';
import type { GroupHit } from '../../RuleTargetPicker';
import type { ScopeGroup } from '../../../../hooks/useGroupScopedPreview';
import type { BuilderPreviewView } from './useBuilderPreview';
import type { PreviewImpact as PreviewImpactModel } from './impactModel';
import type { PinnedUserView } from './usePinnedUserCheck';
import type { AppsReadView } from './usePreviewAppsRead';
import { presentPreview, type ReadButton } from './previewPresentation';
import { ScopeBand, ScopePills } from './PreviewScope';
import PreviewAnswer from './PreviewAnswer';
import PreviewTargets from './PreviewTargets';
import PreviewStepDown from './PreviewStepDown';
import PreviewImpact from './PreviewImpact';
import PinnedUserCheck from './PinnedUserCheck';
import ReasonHover from './ReasonHover';

/** The preview card's title. */
export const PREVIEW_TITLE = 'Who this catches';

/** Props for {@link RulePreviewBody}. */
export interface RulePreviewBodyProps {
  /** Where the preview stands. */
  view: BuilderPreviewView;
  /** The one-hop impact on the target groups; its groups are the rule's targets. */
  impact: PreviewImpactModel;
  /** The test user; `null` (no Okta tab) omits the block. */
  pinned: PinnedUserView;
  /** Run the armed preview, or retry a failed one. */
  onRun: () => void;
  /** Search the org's groups by name, for the scope picker; absent omits the picker. */
  searchGroups?: (query: string) => Promise<GroupHit[]>;
  /** Pick the group to preview within. */
  onPickScope: (group: ScopeGroup) => void;
  /** Walk the picked group, or re-read the held one. */
  onWalkScope: () => void;
  /** Back to the group picker. */
  onClearScope: () => void;
  /** Stop whatever is running. */
  onCancel: () => void;
  /** Open the test user's picker. */
  onChoosePinned: () => void;
  /** Read the chosen test user. Absent omits Check. */
  onCheckPinned?: () => void;
  /** Read a failed test user again. */
  onRetryPinned?: () => void;
  /** Names group ids throughout. */
  resolveGroupName?: GroupNameResolver;
  /** The target-groups card's full app list: its offer, progress or completion. */
  appsRead?: AppsReadView;
  /** Read every assigned app. */
  onReadApps?: () => void;
}

/**
 * The header's button, at one width and height in every state: two lines with the cost when it
 * reads, one line for Cancel, and stood down with its reason when nothing can be read.
 */
const ReadAction: React.FC<{ read: ReadButton; onPress: () => void }> = ({ read, onPress }) => {
  const common = { size: 'sm', className: 'min-w-24', onClick: onPress } as const;
  let button: React.ReactNode;
  if ('quote' in read) {
    button = (
      <Button
        {...common}
        variant="primary"
        sublabel={costPhrase(read.quote)}
        title={costSentence(read.quote)}
      >
        {read.label}
      </Button>
    );
  } else if ('unavailable' in read) {
    button = (
      <Button {...common} variant="primary" unavailableReason={read.unavailable}>
        {read.label}
      </Button>
    );
  } else {
    button = (
      <Button {...common} variant="secondary">
        {read.label}
      </Button>
    );
  }
  // A flex box, so the header holds the button's own height and adds no line box.
  return (
    <div className="flex">
      <ReasonHover reason={'unavailable' in read ? read.unavailable : undefined}>
        {button}
      </ReasonHover>
    </div>
  );
};

/** The id of the held group the reader set aside for Org-wide, if any. */
function heldGroupId(view: BuilderPreviewView): string | null {
  return view.kind === 'done' ? (view.outcome.coverage.scope?.group.id ?? null) : null;
}

/**
 * The preview's cards.
 */
const RulePreviewBody: React.FC<RulePreviewBodyProps> = ({
  view,
  impact,
  pinned,
  onRun,
  searchGroups,
  onPickScope,
  onWalkScope,
  onClearScope,
  onCancel,
  onChoosePinned,
  onCheckPinned,
  onRetryPinned,
  resolveGroupName,
  appsRead,
  onReadApps,
}) => {
  // Keyed by group, so a newly held group shows its own answer first.
  const [orgOver, setOrgOver] = useState<string | null>(null);
  const held = heldGroupId(view);
  const slots = presentPreview(view, held !== null && orgOver === held, Boolean(searchGroups));
  const press = () => {
    const { read } = slots;
    if (!('spend' in read)) return;
    if (read.spend === 'run') onRun();
    else if (read.spend === 'walk') onWalkScope();
    else onCancel();
  };
  const outcome = view.kind === 'done' && !slots.orgOffer ? view.outcome : null;
  return (
    <div className="flex flex-col gap-(--sp-rung)">
      <DetailSection
        title={PREVIEW_TITLE}
        actions={<ReadAction read={slots.read} onPress={press} />}
      >
        <div className="space-y-(--sp-card)">
          <div className="space-y-2">
            <ScopePills
              mode={slots.mode}
              org={slots.orgPill}
              group={slots.groupPill}
              onOrg={() => setOrgOver(held)}
              onGroup={() => setOrgOver(null)}
            />
            {slots.mode === 'group' && (
              <ScopeBand
                view={view}
                searchGroups={searchGroups}
                onPick={onPickScope}
                onClear={onClearScope}
              />
            )}
          </div>
          <PreviewAnswer view={view} orgOffer={slots.orgOffer} />
          <PreviewTargets
            groupIds={impact.groups.map((group) => group.groupId)}
            outcome={outcome}
            reading={view.kind === 'running'}
            stale={view.kind === 'done' && view.stale}
            expression={view.kind === 'done' ? view.expression : ''}
            resolveGroupName={resolveGroupName}
          />
          {outcome && <PreviewStepDown outcome={outcome} />}
          {pinned && (
            <div className="space-y-1 border-t border-neutral-100 pt-(--sp-card)">
              <Eyebrow as="h3">Test against</Eyebrow>
              <PinnedUserCheck
                view={pinned}
                onChoose={onChoosePinned}
                onCheck={onCheckPinned}
                onRetry={onRetryPinned}
                resolveGroupName={resolveGroupName}
              />
            </div>
          )}
        </div>
      </DetailSection>
      <PreviewImpact
        impact={impact}
        resolveGroupName={resolveGroupName}
        appsRead={appsRead}
        onReadApps={onReadApps}
      />
    </div>
  );
};

export default RulePreviewBody;
