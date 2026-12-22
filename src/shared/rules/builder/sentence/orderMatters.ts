/**
 * @module shared/rules/builder/sentence/orderMatters
 * @description Whether a row's place can change a group rule's verdict: SpEL reads left to
 * right and stops at the first answer, so a row that stops Okta hides what follows it.
 * @see docs/rule-expression.md
 */

import type jsep from 'jsep';
import { ruleNodeMayStop, tryEvaluateRuleExpressionDetailed } from '../../../ruleEvaluator';
import type { OktaUser } from '../../../types';
import { attributeNameOf, childExpressions } from '../../clauseShape';
import { parseOktaExpression } from '../../ruleParser';
import { nodeAt } from '../tree/navigate';
import type { NodePath, TreeNode } from '../tree/types';
import type { GroupMode, Sentence, SentenceGroup, SentenceItem } from './types';

/** The groups from the root down to `group`, or `undefined` when it is not under the root. */
function chainTo(root: SentenceGroup, group: SentenceGroup): SentenceGroup[] | undefined {
  if (root === group) return [root];
  for (const child of root.children) {
    if (child.kind !== 'group') continue;
    const below = chainTo(child, group);
    if (below) return [root, ...below];
  }
  return undefined;
}

/**
 * The value a group takes when a sibling answers before a stopping row is reached: an `all`
 * group is false, an `any` group true, and a `none` group false.
 */
const ANSWERED: Record<GroupMode, boolean> = { all: false, any: true, none: false };

/** A group's value from one child's, or `undefined` when its other children decide it. */
function lift(mode: GroupMode, value: boolean, children: number): boolean | undefined {
  if (children < 2) return mode === 'none' ? !value : value;
  if (mode === 'all') return value ? undefined : false;
  if (mode === 'any') return value ? true : undefined;
  return value ? false : undefined;
}

/**
 * Whether the order of `group`'s rows can change the rule's verdict on a group-rule surface.
 *
 * A stopping row ends the rule with no match. Placed after a sibling that answers the group,
 * it is never reached, and the group takes {@link ANSWERED}'s value. Order matters exactly when
 * that value still lets the rule match: some enclosing group is left open by it, or it carries
 * to the root as true.
 *
 * @param sentence - The sentence, read on a boolean surface.
 * @param group - A group of the sentence with at least two rows.
 * @returns Whether moving one of its rows can turn a match into no answer, or back.
 */
export function groupOrderMatters(sentence: Sentence, group: SentenceGroup): boolean {
  if (sentence.shape !== 'condition' || group.children.length < 2) return false;
  const chain = chainTo(sentence.root, group);
  if (!chain) return false;
  let value = ANSWERED[group.mode];
  for (let i = chain.length - 2; i >= 0; i--) {
    const lifted = lift(chain[i].mode, value, chain[i].children.length);
    if (lifted === undefined) return true;
    value = lifted;
  }
  return value;
}

/** Text parsed alone, or `undefined` when it does not parse. */
function parsed(text: string): jsep.Expression | undefined {
  try {
    return parseOktaExpression(text);
  } catch {
    return undefined;
  }
}

/**
 * Whether a row's text can stop Okta for a user who has none of the attributes it reads:
 * {@link ruleNodeMayStop} over the row's own text.
 *
 * @param text - The row's text, as written.
 * @returns Whether it can stop; `false` for text that does not parse alone.
 */
export function rowTextMayStop(text: string): boolean {
  const ast = parsed(text);
  return ast !== undefined && ruleNodeMayStop(ast);
}

/** The `user.*` attribute names a node reads. */
function attributesOf(node: jsep.Expression, into = new Set<string>()): Set<string> {
  const name = attributeNameOf(node);
  if (name !== undefined) into.add(name);
  else childExpressions(node).forEach((child) => attributesOf(child, into));
  return into;
}

/**
 * Attributes Okta requires on every user, so never unset. The schema's own required list is
 * not on the editor's offer, so only these two are assumed.
 */
const ALWAYS_SET: ReadonlySet<string> = new Set(['login', 'email']);

/** A user with no profile attribute set. */
const UNSET_USER = { id: '00uFAKEUNSET', status: 'ACTIVE', profile: {} } as unknown as OktaUser;

/** The leaf rows under a group, depth first. */
function leavesOf(group: SentenceGroup): SentenceItem[] {
  return group.children.flatMap((child) => (child.kind === 'group' ? leavesOf(child) : [child]));
}

/** What {@link rowOrderMatters} reads beside the sentence. */
export interface OrderContext {
  readonly sentence: Sentence;
  readonly tree: TreeNode;
  readonly source: string;
}

/** A row's text as written, from its tree node. */
function textAt(ctx: OrderContext, path: NodePath): string | undefined {
  const node = nodeAt(ctx.tree, path);
  return node && ctx.source.slice(node.inner[0], node.inner[1]);
}

/**
 * Whether a row can hide a row that could match: it reads only attributes the stopping row
 * reads, and with them unset it does not match.
 */
function cannotMatchUnset(ctx: OrderContext, item: SentenceItem, stopping: Set<string>): boolean {
  const text = textAt(ctx, item.path);
  const ast = text === undefined ? undefined : parsed(text);
  if (text === undefined || !ast) return false;
  if (![...attributesOf(ast)].every((name) => stopping.has(name))) return false;
  return tryEvaluateRuleExpressionDetailed(text, UNSET_USER).outcome === 'no-match';
}

/**
 * Whether a row carries the order mark: on a group-rule condition, the row (or the `!` around
 * it, read as a group of one) can stop Okta for a user without a value, and where it sits can
 * change the verdict.
 *
 * Not marked: a row that reads only attributes every user holds ({@link ALWAYS_SET}), and a
 * row whose every other row reads only its attributes and does not match with them unset, so
 * a stop hides nothing that could match.
 *
 * @param ctx - The sentence, its tree and its text.
 * @param item - The row.
 * @param parent - The group holding it.
 * @returns Whether to mark it.
 */
export function rowOrderMatters(
  ctx: OrderContext,
  item: SentenceItem,
  parent: SentenceGroup | undefined,
): boolean {
  if (ctx.sentence.shape !== 'condition' || !parent) return false;
  const chain = chainTo(ctx.sentence.root, parent);
  if (!chain) return false;
  // A group of one (a `!` around one row) is a unit: test it in the nearest real group.
  let unit: SentenceItem = item;
  let depth = chain.length - 1;
  while (depth >= 0 && chain[depth].children.length < 2) {
    unit = chain[depth];
    depth--;
  }
  if (depth < 0) return false;
  const text = textAt(ctx, unit.path);
  const ast = text === undefined ? undefined : parsed(text);
  if (!ast || !ruleNodeMayStop(ast)) return false;
  const reads = attributesOf(ast);
  if (reads.size > 0 && [...reads].every((name) => ALWAYS_SET.has(name))) return false;
  if (!groupOrderMatters(ctx.sentence, chain[depth])) return false;
  const inUnit = new Set(unit.kind === 'group' ? leavesOf(unit) : [unit]);
  const others = leavesOf(ctx.sentence.root).filter((leaf) => !inUnit.has(leaf));
  return !others.every((other) => cannotMatchUnset(ctx, other, reads));
}
