/**
 * @module sidepanel/components/rules/builder/useRuleDrafts
 * @description The Rules tab's in-memory condition drafts, one per rule or new-rule slot.
 *
 * @remarks
 * - A draft is the text an admin typed into the builder rung that differs from where it
 *   started: the rule's live condition, or nothing for a new rule. A new rule seeded from
 *   another tab starts as a draft holding the seed.
 * - `RulesTab` owns the one instance, so a draft survives popping the builder and switching
 *   tabs (tabs stay mounted).
 * - Drafts are never persisted. A condition can name groups and attribute values, and nothing
 *   about it needs to outlive the panel.
 * - A draft that is edited back to its starting text is dropped, so "a draft exists" always
 *   means "there is text here Okta does not hold".
 * - A draft on an existing rule holds the version it began from ({@link RuleDraft.baseline}),
 *   set once and kept through later edits and list reloads. The save's drift check compares
 *   Okta with that, and only {@link RuleDrafts.rebase} moves it.
 *
 * @see docs/rule-builder.md
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { sameRuleVersion, type RuleBaseline } from '../../../../shared/rules/ruleBaseline';
import { diffGroupIds, sameGroupSet } from '../../../../shared/rules/ruleEdit';

/** The key a draft lives under: an existing rule's id, or a numbered new-rule slot. */
export type RuleDraftKey = `rule:${string}` | `new:${number}`;

/** The draft key for an existing rule. */
export const ruleDraftKey = (ruleId: string): RuleDraftKey => `rule:${ruleId}`;

/** A draft's envelope: the rule's name and target groups, as staged. */
export interface DraftEnvelope {
  /** The rule's name, as typed. Absent: unchanged (existing rule) or not set (new rule). */
  name?: string;
  /** The target group ids. Absent: unchanged (existing rule) or none (new rule). */
  groupIds?: readonly string[];
}

/** Which editor a draft's condition is shown in. Both edit the same text. */
export type RuleDraftMode = 'text' | 'visual';

/** One held draft. */
export interface RuleDraft {
  /** The condition text as typed. Untrusted tenant-shaped text; never logged. */
  source: string;
  /** Which editor the draft was last in. */
  mode: RuleDraftMode;
  /**
   * The staged name and targets, set by the builder's envelope section. A field that
   * is back where it started is dropped, so a present field is always a change.
   */
  envelope?: DraftEnvelope;
  /**
   * The version of the rule this draft began from. Absent for a new rule. A draft on an
   * existing rule without one is never saved (`no-start`).
   */
  baseline?: RuleBaseline;
}

/** The version a held draft keeps: its own, or `from` when both read the same version. */
function keptBaseline(
  held: RuleDraft | undefined,
  from: RuleBaseline | null | undefined,
): { baseline?: RuleBaseline } {
  if (!held) return from ? { baseline: from } : {};
  if (!held.baseline) return {};
  // The raw read can land after the draft began from the listed copy of the same version.
  const sameVersion = sameRuleVersion(from?.lastUpdated, held.baseline.lastUpdated);
  return { baseline: sameVersion && from ? from : held.baseline };
}

/**
 * A draft moved onto the version Okta holds now: the edits stay, everything the admin did not
 * edit becomes what Okta holds, and staged target changes re-apply as additions and removals.
 *
 * @returns The moved draft, or `null` when it no longer differs from `current`.
 */
export function rebaseDraft(draft: RuleDraft, current: RuleBaseline): RuleDraft | null {
  const { baseline: from, envelope } = draft;
  const text = current.expression ?? '';
  const edited = !from || draft.source !== (from.expression ?? '');
  const source = edited ? draft.source : text;
  const name = envelope?.name;
  let groupIds = envelope?.groupIds;
  if (groupIds && from) {
    const { added, removed } = diffGroupIds(from.groupIds, groupIds);
    const kept = current.groupIds.filter((id) => !removed.includes(id));
    groupIds = [...kept, ...added.filter((id) => !kept.includes(id))];
  }
  const next: DraftEnvelope = {
    ...(name !== undefined && name !== current.name ? { name } : {}),
    ...(groupIds && !sameGroupSet(groupIds, current.groupIds) ? { groupIds } : {}),
  };
  const staged = next.name !== undefined || next.groupIds !== undefined;
  if (source === text && !staged) return null;
  return { source, mode: draft.mode, ...(staged ? { envelope: next } : {}), baseline: current };
}

/** What {@link useRuleDrafts} returns. */
export interface RuleDrafts {
  /** The draft under `key`, or `undefined` when there is none. */
  get: (key: RuleDraftKey) => RuleDraft | undefined;
  /**
   * Store `source` under `key`, or drop the draft when `source` equals `baseline`,
   * the text the editor started from. `from` is the rule's version, kept when this begins
   * the draft.
   */
  write: (key: RuleDraftKey, source: string, baseline: string, from?: RuleBaseline | null) => void;
  /**
   * Stage `envelope` under `key` (`undefined` clears it), keeping the draft's text,
   * or `baseline` when there is no draft yet. A draft left with its baseline text and
   * no envelope is dropped. `from` as for {@link RuleDrafts.write}.
   */
  writeEnvelope: (
    key: RuleDraftKey,
    envelope: DraftEnvelope | undefined,
    baseline: string,
    from?: RuleBaseline | null,
  ) => void;
  /** Move the draft under `key` onto `current` ({@link rebaseDraft}). */
  rebase: (key: RuleDraftKey, current: RuleBaseline) => void;
  /** Drop the draft under `key`. A no-op when there is none. */
  discard: (key: RuleDraftKey) => void;
  /** Allocate a fresh new-rule slot. Never reuses a number within the panel's life. */
  nextNewKey: () => RuleDraftKey;
  /**
   * Which editor `key` shows: the last mode picked for `key` (or its starting
   * draft's), else `text`. A mode outlives the draft text: switching editors is not
   * an edit, so it neither creates a draft nor dies when the text returns to baseline.
   */
  modeOf: (key: RuleDraftKey) => RuleDraftMode;
  /** Switch `key`'s editor. A held draft records it as its `mode`. */
  setMode: (key: RuleDraftKey, mode: RuleDraftMode) => void;
}

/**
 * Hold the Rules tab's condition drafts in memory.
 *
 * @param initial - Drafts to start with. A story's seam; the tab starts empty.
 * @returns Read, write, discard and new-slot allocation over the draft map.
 */
export function useRuleDrafts(initial?: Iterable<readonly [RuleDraftKey, RuleDraft]>): RuleDrafts {
  const [drafts, setDrafts] = useState<ReadonlyMap<RuleDraftKey, RuleDraft>>(
    () => new Map(initial),
  );
  const newCounter = useRef(0);
  // The editor picked per key, kept apart from the drafts so it outlives one (a
  // discard, or text edited back to baseline). Seeded from the starting drafts; the
  // ref mirrors the state so `write` can stamp a new draft without re-binding.
  const [modes, setModes] = useState<ReadonlyMap<RuleDraftKey, RuleDraftMode>>(
    () => new Map([...drafts].map(([key, draft]) => [key, draft.mode])),
  );
  const modesRef = useRef(modes);

  const get = useCallback((key: RuleDraftKey) => drafts.get(key), [drafts]);

  const write = useCallback<RuleDrafts['write']>((key, source, baseline, from) => {
    setDrafts((prev) => {
      const next = new Map(prev);
      const held = prev.get(key);
      const envelope = held?.envelope;
      const mode = modesRef.current.get(key) ?? 'text';
      // A staged envelope is still a difference from Okta, so it keeps the draft alive.
      if (source === baseline && envelope === undefined) next.delete(key);
      else
        next.set(key, {
          source,
          mode,
          ...(envelope ? { envelope } : {}),
          ...keptBaseline(held, from),
        });
      return next;
    });
  }, []);

  const modeOf = useCallback(
    (key: RuleDraftKey): RuleDraftMode => modes.get(key) ?? 'text',
    [modes],
  );

  const setMode = useCallback((key: RuleDraftKey, mode: RuleDraftMode) => {
    const nextModes = new Map(modesRef.current).set(key, mode);
    modesRef.current = nextModes;
    setModes(nextModes);
    setDrafts((prev) => {
      const held = prev.get(key);
      if (!held || held.mode === mode) return prev;
      return new Map(prev).set(key, { ...held, mode });
    });
  }, []);

  const writeEnvelope = useCallback<RuleDrafts['writeEnvelope']>(
    (key, envelope, baseline, from) => {
      setDrafts((prev) => {
        const next = new Map(prev);
        const held = prev.get(key);
        const source = held?.source ?? baseline;
        if (source === baseline && envelope === undefined) next.delete(key);
        else
          next.set(key, {
            source,
            mode: modesRef.current.get(key) ?? 'text',
            ...(envelope ? { envelope } : {}),
            ...keptBaseline(held, from),
          });
        return next;
      });
    },
    [],
  );

  const rebase = useCallback((key: RuleDraftKey, current: RuleBaseline) => {
    setDrafts((prev) => {
      const held = prev.get(key);
      if (!held) return prev;
      const next = new Map(prev);
      const moved = rebaseDraft(held, current);
      if (moved) next.set(key, moved);
      else next.delete(key);
      return next;
    });
  }, []);

  const discard = useCallback((key: RuleDraftKey) => {
    setDrafts((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Map(prev);
      next.delete(key);
      return next;
    });
  }, []);

  const nextNewKey = useCallback((): RuleDraftKey => {
    newCounter.current += 1;
    return `new:${newCounter.current}`;
  }, []);

  return useMemo(
    () => ({ get, write, writeEnvelope, rebase, discard, nextNewKey, modeOf, setMode }),
    [get, write, writeEnvelope, rebase, discard, nextNewKey, modeOf, setMode],
  );
}
