/**
 * @module sidepanel/components/rules/builder/preview/previewPresentation
 * @description What the "Who this catches" card's fixed slots hold for a {@link BuilderPreviewView}:
 * which scope pill is on and whether each can be pressed, and the header's read button.
 *
 * @remarks
 * - Pure, so every state's slots are pinned by `previewPresentation.test.ts`.
 * - The header always holds one button of one height, so the card does not move between states.
 * - Every read button carries its quote. One that cannot read stands down with its reason,
 *   focusable; none is natively disabled or hidden.
 * - A pill that cannot be chosen carries its reason the same way.
 *
 * @see docs/rule-builder.md
 */
import type { VerbCost } from '../../../../selection/verbs/types';
import { GROUP_SCOPE_QUOTE } from '../../../../hooks/useGroupScopedPreview';
import type { BuilderPreviewView } from './useBuilderPreview';
import { IDLE_TEXT, needsScopeText, NOT_CONNECTED_TEXT, UNAVAILABLE_TEXT } from './previewCopy';

/** One scope pill: pressable, or standing down with its reason. */
export type PillState =
  { readonly kind: 'enabled' } | { readonly kind: 'unavailable'; readonly reason: string };

/** The header's button. */
export type ReadButton =
  | {
      readonly label: 'Preview' | 'Re-read' | 'Retry';
      /** What pressing it spends. */
      readonly quote: VerbCost;
      readonly spend: 'run' | 'walk';
    }
  | { readonly label: 'Cancel'; readonly spend: 'cancel' }
  /** Stands down, focusable, with why. */
  | { readonly label: 'Preview' | 'Re-read' | 'Retry'; readonly unavailable: string };

/** The card's slots for one view. */
export interface PreviewPresentation {
  /** Which population the answer is about. */
  readonly mode: 'org' | 'group';
  readonly orgPill: PillState;
  readonly groupPill: PillState;
  readonly read: ReadButton;
  /** The reader chose Org-wide over a held group: the answer slot waits for **Preview**. */
  readonly orgOffer: boolean;
}

const ENABLED: PillState = { kind: 'enabled' };
const off = (reason: string): PillState => ({ kind: 'unavailable', reason });
const CANCEL: ReadButton = { label: 'Cancel', spend: 'cancel' };

/** A read that spends `quote`, or stands down with `reason` when there is none. */
function spend(
  label: 'Preview' | 'Re-read' | 'Retry',
  quote: VerbCost | null | undefined,
  how: 'run' | 'walk',
  reason: string,
): ReadButton {
  return quote ? { label, quote, spend: how } : { label, unavailable: reason };
}

/** Why a picked group's walk is not on offer yet. */
function scopeOffReason(phase: 'unpicked' | 'sizing' | 'size-failed' | 'too-large'): string {
  switch (phase) {
    case 'unpicked':
      return UNAVAILABLE_TEXT.pickGroup;
    case 'sizing':
      return UNAVAILABLE_TEXT.sizing;
    default:
      return UNAVAILABLE_TEXT.pickAnother;
  }
}

/**
 * The slots for a view.
 *
 * @param view - Where the preview stands.
 * @param preferOrg - The reader pressed Org-wide while a group scope is held.
 * @param canPickGroup - A group search is wired, so the picker can open.
 */
export function presentPreview(
  view: BuilderPreviewView,
  preferOrg: boolean,
  canPickGroup: boolean,
): PreviewPresentation {
  const groupOff = canPickGroup ? null : off(UNAVAILABLE_TEXT.noGroupSearch);
  const org = (read: ReadButton, groupPill: PillState): PreviewPresentation => ({
    mode: 'org',
    orgPill: ENABLED,
    groupPill: groupOff ?? groupPill,
    read,
    orgOffer: false,
  });
  const group = (read: ReadButton, orgPill: PillState): PreviewPresentation => ({
    mode: 'group',
    orgPill,
    groupPill: ENABLED,
    read,
    orgOffer: false,
  });
  const searchBounds = off(UNAVAILABLE_TEXT.searchBounds);
  switch (view.kind) {
    case 'idle':
      return org({ label: 'Preview', unavailable: IDLE_TEXT }, off(IDLE_TEXT));
    case 'withheld':
      return org({ label: 'Preview', unavailable: NOT_CONNECTED_TEXT }, off(NOT_CONNECTED_TEXT));
    case 'armed':
      return org({ label: 'Preview', quote: view.quote, spend: 'run' }, searchBounds);
    case 'needs-scope': {
      const scope = view.scope;
      const read: ReadButton =
        scope.phase === 'sized'
          ? { label: 'Preview', quote: scope.quote, spend: 'walk' }
          : { label: 'Preview', unavailable: scopeOffReason(scope.phase) };
      return group(read, off(needsScopeText(view.reason)));
    }
    case 'stale-attributes':
      return group(
        { label: 'Re-read', quote: view.quote, spend: 'walk' },
        off(UNAVAILABLE_TEXT.noOrgRead),
      );
    case 'running': {
      const busy = off(UNAVAILABLE_TEXT.running);
      return {
        mode: view.progress.kind === 'scope' ? 'group' : 'org',
        orgPill: busy,
        groupPill: busy,
        read: CANCEL,
        orgOffer: false,
      };
    }
    case 'failed':
      return view.reason === 'scope-failed'
        ? group(
            spend('Retry', view.quote ?? GROUP_SCOPE_QUOTE, 'walk', UNAVAILABLE_TEXT.noRead),
            off(UNAVAILABLE_TEXT.noOrgRead),
          )
        : org(spend('Retry', view.quote, 'run', UNAVAILABLE_TEXT.noRead), searchBounds);
    case 'done': {
      const scope = view.outcome.coverage.scope;
      if (scope === null) {
        return org(
          spend('Re-read', view.previewQuote, 'run', UNAVAILABLE_TEXT.noRead),
          searchBounds,
        );
      }
      if (preferOrg && view.previewQuote) {
        return {
          ...org({ label: 'Preview', quote: view.previewQuote, spend: 'run' }, ENABLED),
          orgOffer: true,
        };
      }
      const orgPill: PillState = view.previewQuote
        ? ENABLED
        : off(
            view.searchWithheld ? needsScopeText(view.searchWithheld) : UNAVAILABLE_TEXT.noOrgRead,
          );
      return group(
        { label: 'Re-read', quote: view.scopeQuote ?? GROUP_SCOPE_QUOTE, spend: 'walk' },
        orgPill,
      );
    }
  }
}
