/**
 * The preview card's slots per state: which scope pill is on, whether each can be pressed, and
 * what the header's button spends. Every read the header offers carries its quote.
 */
import { describe, expect, it } from 'vitest';
import { presentPreview } from './previewPresentation';
import {
  IDLE_TEXT,
  NOT_CONNECTED_TEXT,
  SEARCH_OVER_CAP_TEXT,
  UNAVAILABLE_TEXT,
} from './previewCopy';
import type { BuilderPreviewView } from './useBuilderPreview';
import {
  FAKE_EXPRESSION,
  fakePreviewQuote,
  fakeScopeGroup,
  fakeScopeQuote,
  outcomeScopeCancelled,
  outcomeScoped,
  outcomeVerified,
} from './previewFixtures';

const done = (
  over: Partial<Extract<BuilderPreviewView, { kind: 'done' }>>,
): BuilderPreviewView => ({
  kind: 'done',
  outcome: outcomeVerified,
  expression: FAKE_EXPRESSION,
  stale: false,
  previewQuote: null,
  ...over,
});

describe('presentPreview', () => {
  it('offers Preview with its quote when armed, org-wide', () => {
    const slots = presentPreview({ kind: 'armed', quote: fakePreviewQuote }, false, true);
    expect(slots.mode).toBe('org');
    expect(slots.read).toEqual({ label: 'Preview', quote: fakePreviewQuote, spend: 'run' });
    expect(slots.groupPill).toEqual({ kind: 'unavailable', reason: UNAVAILABLE_TEXT.searchBounds });
  });

  it('stands Preview down with its reason when nothing can be read', () => {
    expect(presentPreview({ kind: 'idle' }, false, true).read).toEqual({
      label: 'Preview',
      unavailable: IDLE_TEXT,
    });
    expect(presentPreview({ kind: 'withheld', reason: 'not-connected' }, false, true).read).toEqual(
      { label: 'Preview', unavailable: NOT_CONNECTED_TEXT },
    );
  });

  it('says why Within a group cannot be chosen without a group search', () => {
    const slots = presentPreview({ kind: 'armed', quote: fakePreviewQuote }, false, false);
    expect(slots.groupPill).toEqual({
      kind: 'unavailable',
      reason: UNAVAILABLE_TEXT.noGroupSearch,
    });
  });

  it('stands Org-wide down with the reason when no search bounds the condition', () => {
    const slots = presentPreview(
      { kind: 'needs-scope', reason: 'negation', scope: { phase: 'unpicked' } },
      false,
      true,
    );
    expect(slots.mode).toBe('group');
    expect(slots.orgPill).toMatchObject({ kind: 'unavailable' });
    expect(slots.read).toEqual({ label: 'Preview', unavailable: UNAVAILABLE_TEXT.pickGroup });
  });

  it('opens the group scope and offers no org read after a search over the cap', () => {
    const slots = presentPreview(
      { kind: 'needs-scope', reason: 'search-over-cap', scope: { phase: 'unpicked' } },
      false,
      true,
    );
    expect(slots.mode).toBe('group');
    expect(slots.groupPill).toEqual({ kind: 'enabled' });
    expect(slots.orgPill).toEqual({ kind: 'unavailable', reason: SEARCH_OVER_CAP_TEXT });
    expect(slots.read).toEqual({ label: 'Preview', unavailable: UNAVAILABLE_TEXT.pickGroup });
  });

  it('walks a sized group for its quote', () => {
    const slots = presentPreview(
      {
        kind: 'needs-scope',
        reason: 'negation',
        scope: {
          phase: 'sized',
          group: fakeScopeGroup,
          memberCount: 9,
          mode: 'full',
          quote: fakeScopeQuote,
        },
      },
      false,
      true,
    );
    expect(slots.read).toEqual({ label: 'Preview', quote: fakeScopeQuote, spend: 'walk' });
  });

  it('turns the header button into Cancel while reading, and stands both pills down', () => {
    const slots = presentPreview(
      {
        kind: 'running',
        progress: { kind: 'reads', progress: { legsDone: 0, legsTotal: 1, rowsRead: 0 } },
      },
      false,
      true,
    );
    expect(slots.read).toEqual({ label: 'Cancel', spend: 'cancel' });
    const busy = { kind: 'unavailable', reason: UNAVAILABLE_TEXT.running };
    expect(slots.orgPill).toEqual(busy);
    expect(slots.groupPill).toEqual(busy);
  });

  it('offers Retry with its quote after a failure', () => {
    expect(
      presentPreview(
        { kind: 'failed', reason: 'preview-failed', quote: fakePreviewQuote },
        false,
        true,
      ).read,
    ).toEqual({ label: 'Retry', quote: fakePreviewQuote, spend: 'run' });
  });

  it('re-reads a finished org-wide preview for its quote', () => {
    expect(presentPreview(done({ previewQuote: fakePreviewQuote }), false, true).read).toEqual({
      label: 'Re-read',
      quote: fakePreviewQuote,
      spend: 'run',
    });
  });

  it('re-reads a held group for its quote, stopped or finished', () => {
    expect(
      presentPreview(done({ outcome: outcomeScopeCancelled }), false, true).read,
    ).toMatchObject({
      label: 'Re-read',
      spend: 'walk',
    });
    expect(presentPreview(done({ outcome: outcomeScoped }), false, true).read).toMatchObject({
      label: 'Re-read',
      spend: 'walk',
    });
  });

  it('offers the org-wide Preview over a held group only when the reader chose Org-wide', () => {
    const view = done({ outcome: outcomeScoped, previewQuote: fakePreviewQuote });
    expect(presentPreview(view, false, true)).toMatchObject({ mode: 'group', orgOffer: false });
    expect(presentPreview(view, true, true)).toMatchObject({
      mode: 'org',
      orgOffer: true,
      read: { label: 'Preview', quote: fakePreviewQuote, spend: 'run' },
    });
  });

  it('never offers a read without its quote', () => {
    const views: BuilderPreviewView[] = [
      { kind: 'armed', quote: fakePreviewQuote },
      {
        kind: 'stale-attributes',
        group: fakeScopeGroup,
        memberCount: null,
        missing: ['x'],
        quote: fakeScopeQuote,
      },
      done({ outcome: outcomeScopeCancelled }),
      done({ outcome: outcomeScoped, previewQuote: fakePreviewQuote }),
    ];
    for (const view of views) {
      for (const preferOrg of [false, true]) {
        const { read } = presentPreview(view, preferOrg, true);
        if ('quote' in read) expect(read.quote).toBeTruthy();
      }
    }
  });
});
