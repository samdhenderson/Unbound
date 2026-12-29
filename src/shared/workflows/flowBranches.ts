/**
 * @module shared/workflows/flowBranches
 * @description Which steps sit under an If/Else's Then or Else, for a flow whose running order
 * is not known. A step is placed only when one answer alone leads to it.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import { readBranches, readLinks, type OrderCard } from './flowOrder';
import type { FlowStepNode } from './types';

interface Side {
  ifElse: string;
  when: 'Then' | 'Else';
  /** Every card that only this answer leads to. */
  cards: ReadonlySet<string>;
}

/** The steps as listed, each If/Else holding those under it. Flat where the links do not say. */
export function stepsUnderBranches(
  cards: readonly OrderCard[],
  orderings: unknown,
): FlowStepNode[] {
  const steps = cards.filter(({ role }) => role === 'step').map(({ key }) => key);
  const flat = steps.map((stepKey) => ({ stepKey, branches: [] }));
  const links = readLinks(orderings);
  if (!links) return flat;

  const roles = new Map(cards.map(({ key, role }) => [key, role]));
  const next = new Map<string, string[]>();
  const link = (from: string, to: string) => next.set(from, [...(next.get(from) ?? []), to]);
  for (const [from, to] of links) {
    if (roles.get(from) !== 'expand' && roles.get(to) !== 'expand') link(from, to);
  }
  const ifElses = cards.flatMap(({ key, isIfElse, branches }) => {
    const keys = isIfElse ? readBranches(branches) : null;
    return keys && keys !== 'unknown' ? [{ key, keys }] : [];
  });
  for (const { key, keys } of ifElses) {
    link(key, keys.then);
    link(key, keys.else);
  }

  const reachedFrom = (start: string): Set<string> => {
    const reached = new Set<string>();
    const waiting = [start];
    for (let key = waiting.pop(); key !== undefined; key = waiting.pop()) {
      if (reached.has(key)) continue;
      reached.add(key);
      waiting.push(...(next.get(key) ?? []));
    }
    return reached;
  };

  const sides = ifElses.flatMap(({ key, keys }): Side[] => {
    // An answer with no link at all may still rejoin, so where the other one stops is not known.
    if (!next.has(keys.then) || !next.has(keys.else)) return [];
    const whenTrue = reachedFrom(keys.then);
    const whenFalse = reachedFrom(keys.else);
    const only = (mine: Set<string>, other: Set<string>) =>
      new Set([...mine].filter((card) => card !== key && !other.has(card)));
    return [
      { ifElse: key, when: 'Then', cards: only(whenTrue, whenFalse) },
      { ifElse: key, when: 'Else', cards: only(whenFalse, whenTrue) },
    ];
  });
  // The smallest group a step is in is the closest one around it.
  sides.sort((a, b) => a.cards.size - b.cards.size);
  const around = new Map(steps.map((key) => [key, sides.find(({ cards }) => cards.has(key))]));

  let placed = 0;
  const under = (side: Side | undefined): FlowStepNode[] =>
    steps
      .filter((key) => around.get(key) === side)
      .map((stepKey) => {
        placed += 1;
        const mine = sides.filter(({ ifElse }) => ifElse === stepKey);
        return {
          stepKey,
          branches: (['Then', 'Else'] as const).flatMap((when) =>
            mine.filter((each) => each.when === when).map((each) => ({ when, steps: under(each) })),
          ),
        };
      });
  const nested = under(undefined);
  // Links that loop can leave a step inside itself, and so nowhere.
  return placed === steps.length ? nested : flat;
}
