/**
 * The version a draft began from: set once, kept through later edits and reloads, moved only on
 * request, and never invented for a draft that has none.
 */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { rebaseDraft, ruleDraftKey, useRuleDrafts, type RuleDraft } from './useRuleDrafts';
import type { RuleBaseline } from '../../../../shared/rules/ruleBaseline';

const KEY = ruleDraftKey('00rFAKE1');
const V1: RuleBaseline = {
  expression: 'a',
  name: 'Rule',
  groupIds: ['g1', 'g2'],
  excludedUserIds: [],
  excludedGroupIds: [],
  lastUpdated: 'v1',
};
const V2: RuleBaseline = { ...V1, expression: 'b', groupIds: ['g2', 'g3'], lastUpdated: 'v2' };

describe('useRuleDrafts', () => {
  it('keeps the version the draft began from through later writes', () => {
    const { result } = renderHook(() => useRuleDrafts());
    act(() => result.current.write(KEY, 'a1', 'a', V1));
    act(() => result.current.write(KEY, 'a2', 'b', V2));
    act(() => result.current.writeEnvelope(KEY, { name: 'New' }, 'b', V2));
    expect(result.current.get(KEY)).toMatchObject({ source: 'a2', baseline: V1 });
    act(() => result.current.rebase(KEY, V2));
    expect(result.current.get(KEY)?.baseline).toEqual(V2);
  });

  it('never gives a held draft without a version one it did not start from', () => {
    const { result } = renderHook(() => useRuleDrafts([[KEY, { source: 'x', mode: 'text' }]]));
    act(() => result.current.write(KEY, 'xy', 'b', V2));
    expect(result.current.get(KEY)?.baseline).toBeUndefined();
  });
});

describe('rebaseDraft', () => {
  const draft = (over: Partial<RuleDraft>): RuleDraft => ({
    source: 'a',
    mode: 'text',
    baseline: V1,
    ...over,
  });

  it('keeps an edited condition, and takes theirs when it was not edited', () => {
    expect(rebaseDraft(draft({ source: 'mine' }), V2)?.source).toBe('mine');
    expect(rebaseDraft(draft({ envelope: { name: 'New' } }), V2)).toMatchObject({
      source: 'b',
      envelope: { name: 'New' },
      baseline: V2,
    });
  });

  it('re-applies staged target changes to the targets Okta holds', () => {
    // Staged: g1 removed, g4 added. Theirs: g1 already gone, g3 added.
    const moved = rebaseDraft(draft({ envelope: { groupIds: ['g2', 'g4'] } }), V2);
    expect(moved?.envelope?.groupIds).toEqual(['g2', 'g3', 'g4']);
  });

  it('is nothing once Okta already holds every change', () => {
    expect(rebaseDraft(draft({ source: 'b' }), V2)).toBeNull();
    expect(rebaseDraft(draft({ envelope: { groupIds: ['g2'] } }), V2)).toBeNull();
  });
});
