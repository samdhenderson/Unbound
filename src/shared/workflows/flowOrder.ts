/**
 * @module shared/workflows/flowOrder
 * @description Works out a flow's running order from its links. The answer is `null` unless
 * one walk places every step exactly once and uses every link.
 *
 * @remarks
 * - The card list itself is not in running order.
 * - A hidden `expand` card's links are left out. The cards on either side have one of their own.
 * - Each branch of an If/Else starts at a hidden spacer card, whose id is the branch key. The
 *   spacer links to the branch's first card and to the join, or to the join alone when empty.
 * - Any card in a branch may link to that branch's join too, beside its link to the next card.
 * - Then and Else must end at the same join, or both end the flow. Any other ending gives
 *   `null`.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import { z } from 'zod';
import type { CardRole } from './cardIdentity';
import type { FlowStepNode } from './types';

export interface OrderCard {
  key: string;
  role: CardRole;
  /** The card's raw `branches`: `{<branch key>: true, <branch key>: false}` on an If/Else. */
  branches: unknown;
  /** Only the If/Else has a Then and an Else. Branches on any other card leave the order unknown. */
  isIfElse: boolean;
}

/** One end of a link: a card or a branch key, compared as text. */
export const cardRefSchema = z.union([z.string().min(1), z.number()]).transform(String);

const linksSchema = z.record(z.tuple([cardRefSchema, cardRefSchema]));
const branchesSchema = z.record(z.boolean());

interface BranchKeys {
  then: string;
  else: string;
}

/** The links as pairs, or `null` when they are missing or in another shape. */
export function readLinks(orderings: unknown): [string, string][] | null {
  const parsed = linksSchema.safeParse(orderings);
  return parsed.success ? Object.values(parsed.data) : null;
}

/** A card's Then and Else keys; `null` for a plain card, `'unknown'` for any other shape. */
export function readBranches(branches: unknown): BranchKeys | null | 'unknown' {
  if (branches === undefined || branches === null) return null;
  if (typeof branches === 'object' && Object.keys(branches).length === 0) return null;
  const parsed = branchesSchema.safeParse(branches);
  if (!parsed.success) return 'unknown';
  const entries = Object.entries(parsed.data);
  const whenTrue = entries.filter(([, value]) => value);
  const whenFalse = entries.filter(([, value]) => !value);
  if (whenTrue.length !== 1 || whenFalse.length !== 1) return 'unknown';
  return { then: whenTrue[0][0], else: whenFalse[0][0] };
}

interface Walk {
  nodes: FlowStepNode[];
  /** The join this run of steps stopped at, or `null` when it ran out of links. */
  join: string | null;
}

/** The running order of `cards`, or `null` when their links do not settle it. */
export function flowOrder(cards: readonly OrderCard[], orderings: unknown): FlowStepNode[] | null {
  const byKey = new Map<string, { role: CardRole; branches: BranchKeys | null }>();
  const branchKeys = new Set<string>();
  const hidden = new Set(cards.filter(({ role }) => role === 'expand').map(({ key }) => key));
  for (const card of cards) {
    if (hidden.has(card.key)) continue;
    const branches = readBranches(card.branches);
    if (branches === 'unknown' || byKey.has(card.key)) return null;
    byKey.set(card.key, { role: card.role, branches });
    if (!branches) continue;
    if (!card.isIfElse) return null;
    for (const key of [branches.then, branches.else]) {
      if (branchKeys.has(key)) return null;
      branchKeys.add(key);
    }
  }
  if ([...branchKeys].some((key) => byKey.get(key)?.role !== 'noop')) return null;

  const links = readLinks(orderings ?? {})?.filter((ends) => !ends.some((key) => hidden.has(key)));
  if (!links) return null;

  const next = new Map<string, string>();
  /** The join a card says its branch ends at, beside its link to the next card. */
  const branchJoin = new Map<string, string>();
  const entered = new Set<string>();
  const isJoin = (key: string) => byKey.get(key)?.role === 'join';
  for (const [from, to] of links) {
    if (!byKey.has(to) || !byKey.has(from) || branchKeys.has(to)) return null;
    entered.add(to);
    const already = next.get(from);
    if (already === undefined) {
      next.set(from, to);
      continue;
    }
    if (branchJoin.has(from) || isJoin(already) === isJoin(to)) return null;
    next.set(from, isJoin(to) ? already : to);
    branchJoin.set(from, isJoin(to) ? to : already);
  }

  // A note or spacer nothing links to takes no part in the flow.
  const starts = [...byKey].filter(
    ([key, card]) =>
      !entered.has(key) && !branchKeys.has(key) && (card.role === 'step' || next.has(key)),
  );
  if (starts.length === 0 && links.length === 0) return [];
  if (starts.length !== 1) return null;

  const seen = new Set<string>();
  let linksUsed = 0;
  const follow = (from: string): string | null => {
    const to = next.get(from);
    if (to === undefined) return null;
    linksUsed += 1;
    return to;
  };

  const walk = (start: string | null): Walk | null => {
    const nodes: FlowStepNode[] = [];
    /** Where the cards passed say this run ends. */
    const promised = new Set<string>();
    const pass = (from: string): string | null => {
      const join = branchJoin.get(from);
      if (join !== undefined) {
        promised.add(join);
        linksUsed += 1;
      }
      return follow(from);
    };
    const end = (join: string | null): Walk | null =>
      [...promised].every((key) => key === join) ? { nodes, join } : null;
    let key = start;
    while (key !== null) {
      const card = byKey.get(key);
      if (!card) return null;
      if (card.role === 'join') return end(key);
      if (seen.has(key)) return null;
      seen.add(key);

      if (!card.branches) {
        if (card.role === 'step') nodes.push({ stepKey: key, branches: [] });
        key = pass(key);
        continue;
      }

      // A link from the If/Else itself, beside its branches, has not been observed.
      if (next.has(key)) return null;
      const thenWalk = walkBranch(card.branches.then);
      const elseWalk = walkBranch(card.branches.else);
      if (!thenWalk || !elseWalk || thenWalk.join !== elseWalk.join) return null;
      nodes.push({
        stepKey: key,
        branches: [
          { when: 'Then', steps: thenWalk.nodes },
          { when: 'Else', steps: elseWalk.nodes },
        ],
      });
      const join = thenWalk.join;
      if (join === null) break;
      if (seen.has(join)) return null;
      seen.add(join);
      key = pass(join);
    }
    return end(null);
  };

  const walkBranch = (key: string): Walk | null => {
    const branch = walk(follow(key));
    const join = branchJoin.get(key);
    if (join === undefined) return branch;
    linksUsed += 1;
    return branch?.join === join ? branch : null;
  };

  const whole = walk(starts[0][0]);
  if (!whole || whole.join !== null || linksUsed !== links.length) return null;
  const everyStepPlaced = [...byKey].every(([key, card]) => card.role !== 'step' || seen.has(key));
  return everyStepPlaced ? whole.nodes : null;
}
