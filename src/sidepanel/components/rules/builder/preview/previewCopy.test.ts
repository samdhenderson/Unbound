/**
 * The preview's copy (and the group scope's, `scopeCopy`): every reason code reaches a
 * sentence, and no word or sentence hedges (`docs/claims.md` — assert or withhold, never
 * qualify).
 */
import { describe, expect, it } from 'vitest';
import type { MemberLossUndeterminedReason } from '../../../../../shared/rules/builder/preview/stepDown';
import {
  ASSIGNED_APPS_TEXT,
  CANDIDATE_WITHHELD_TEXT,
  COUNT_WITHHELD_TEXT,
  FAILURE_TEXT,
  IDLE_TEXT,
  IMPACT_NONE,
  IMPACT_WITHHELD_TEXT,
  listedText,
  LOSS_UNDETERMINED_TEXT,
  matchSummary,
  needsScopeText,
  NOT_CONNECTED_TEXT,
  notEvaluatedLine,
  progressText,
  SNAPSHOT_NEVER_TEXT,
  snapshotReadText,
  STALE_TEXT,
  TILE_WITHHELD_TEXT,
  tileMark,
  ONE_HOP_TEXT,
  progressCount,
  READING_WORD,
  SEARCH_OVER_CAP_NEXT,
  SEARCH_OVER_CAP_TEXT,
  UNAVAILABLE_TEXT,
  undecidedLossLine,
  undeterminedCountText,
  WITHHELD_WORD,
} from './previewCopy';
import type { TileWithheldReason } from './previewOutcome';
import {
  memberCountText,
  readOfText,
  sizeFailedText,
  STOP_WORD,
  stopReasonText,
  TOO_LARGE_WORD,
  staleAttributesText,
  tooLargeText,
  unreportedCountText,
} from './scopeCopy';

/** Words and marks that qualify a claim instead of stating or withholding it. */
const HEDGE =
  /\b(probably|likely|unlikely|approximately|approx|roughly|around|about|maybe|perhaps|possibly|might|may|estimated?|seems?|appears?)\b|~|\?/i;

/** Every sentence the module can produce, labelled for a readable failure. */
const sentences: Array<[string, string]> = [
  ...Object.entries(COUNT_WITHHELD_TEXT).map(([k, v]) => [`count:${k}`, v] as [string, string]),
  ...Object.entries(TILE_WITHHELD_TEXT).map(([k, v]) => [`tile:${k}`, v] as [string, string]),
  ...Object.entries(LOSS_UNDETERMINED_TEXT).map(([k, v]) => [`loss:${k}`, v] as [string, string]),
  ...Object.keys(CANDIDATE_WITHHELD_TEXT).map(
    (k) =>
      [`candidate:${k}`, needsScopeText(k as keyof typeof CANDIDATE_WITHHELD_TEXT)] as [
        string,
        string,
      ],
  ),
  ...Object.entries(FAILURE_TEXT).map(([k, v]) => [`failure:${k}`, v] as [string, string]),
  ...Object.entries(IMPACT_WITHHELD_TEXT).map(([k, v]) => [`impact:${k}`, v] as [string, string]),
  ...Object.entries(WITHHELD_WORD).map(([k, v]) => [`word:${k}`, v] as [string, string]),
  ...Object.entries(ASSIGNED_APPS_TEXT).map(([k, v]) => [`apps:${k}`, v] as [string, string]),
  ...(Object.keys(TILE_WITHHELD_TEXT) as TileWithheldReason[]).flatMap((k) => {
    const mark = tileMark(k);
    return mark.kind === 'withheld' ? [[`tile-word:${k}`, mark.word] as [string, string]] : [];
  }),
  ...(Object.keys(STOP_WORD) as Array<keyof typeof STOP_WORD>).flatMap((stop) => [
    [`stop-word:${stop}`, STOP_WORD[stop]] as [string, string],
    ...(['full', 'projected'] as const).map(
      (mode) => [`stop:${stop}:${mode}`, stopReasonText(stop, mode)] as [string, string],
    ),
  ]),
  ['too-large-word', TOO_LARGE_WORD],
  ['impact-none', IMPACT_NONE],
  ['idle', IDLE_TEXT],
  ['not-connected', NOT_CONNECTED_TEXT],
  ['stale', STALE_TEXT],
  ['scope:size-failed', sizeFailedText('Sales')],
  ['scope:too-large', tooLargeText('Everyone', 140_000)],
  ['scope:size', memberCountText(1240)],
  ['scope:size-unread', unreportedCountText('Sales')],
  ['scope:read-of', readOfText(600, 1240)],
  ['scope:read-unsized', readOfText(600, null)],
  ['scope:stale-one', staleAttributesText('Sales', ['costCenter'])],
  ['scope:stale-many', staleAttributesText('Sales', ['costCenter', 'title'])],
  ['not-evaluated', notEvaluatedLine(3, 'group-membership-fn')],
  ['match-summary', matchSummary(12, 3)],
  [
    'progress:start',
    progressText({ kind: 'reads', progress: { legsDone: 0, legsTotal: 0, rowsRead: 0 } }),
  ],
  [
    'progress:reads',
    progressText({ kind: 'reads', progress: { legsDone: 2, legsTotal: 5, rowsRead: 400 } }),
  ],
  [
    'progress:scope',
    progressText({ kind: 'scope', groupName: 'Sales', read: 600, memberCount: 1240 }),
  ],
  [
    'progress:scope-unsized',
    progressText({ kind: 'scope', groupName: 'Sales', read: 600, memberCount: null }),
  ],
  ['undetermined-count', undeterminedCountText(1)],
  ...Object.entries(UNAVAILABLE_TEXT).map(([k, v]) => [`unavailable:${k}`, v] as [string, string]),
  ['one-hop', ONE_HOP_TEXT],
  ['reading', READING_WORD],
  ['progress-count', progressCount(600, 1240)],
  ['progress-count:unsized', progressCount(600, null)],
  [
    'undecided',
    undecidedLossLine(['membership-attribution-unknown'] as MemberLossUndeterminedReason[]),
  ],
  ['search-over-cap', SEARCH_OVER_CAP_TEXT],
  ['search-over-cap:next', SEARCH_OVER_CAP_NEXT],
  ['snapshot:age', snapshotReadText('3 days ago')],
  ['snapshot:never', SNAPSHOT_NEVER_TEXT],
];

describe('undecidedLossLine', () => {
  it('gives each reason its own count', () => {
    const line = undecidedLossLine([
      'membership-attribution-unknown',
      'rule-unevaluable-after',
      'membership-attribution-unknown',
    ]);
    expect(line).toMatch(
      /^2 members: .*which rule added them\. 1 member: .*could not be evaluated/,
    );
  });
});

describe('previewCopy', () => {
  it.each(sentences)('%s is a non-empty sentence with no hedge', (_label, text) => {
    expect(text.trim().length).toBeGreaterThan(0);
    expect(text).not.toMatch(HEDGE);
  });

  it('states the total only when it is known', () => {
    expect(listedText(20, 312)).toBe('20 of 312');
    const withheld = listedText(20, null);
    expect(withheld).toBe('20 listed');
    expect(withheld).not.toMatch(/of \d/);
  });

  it('prints no count for a list that is whole or empty', () => {
    expect(listedText(45, 45)).toBeNull();
    expect(listedText(0, null)).toBeNull();
    expect(listedText(0, 12)).toBeNull();
  });

  it('counts undetermined leavers in the verdict word', () => {
    expect(undeterminedCountText(1)).toBe('1 cannot be determined');
  });

  it('says a scoped group by its member count', () => {
    expect(memberCountText(1240)).toBe('1,240 members');
  });

  it('states exactly how far a stopped walk got, and no total', () => {
    expect(readOfText(10_000, 18_400)).toBe('10,000 of 18,400 read');
    expect(stopReasonText('capped', 'full')).toBe(
      'The read stopped at the 10,000-member limit, so no total is stated.',
    );
  });

  it('marks a withheld leaver as not predicted, and Okta keeping members as a stated zero', () => {
    expect(tileMark('removal-unverified')).toEqual({ kind: 'withheld', word: 'Not predicted' });
    expect(tileMark('members-not-read')).toEqual({ kind: 'withheld', word: 'Not stated' });
    expect(tileMark('okta-keeps-members')).toEqual({ kind: 'zero' });
  });
});
