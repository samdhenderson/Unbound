/**
 * @module shared/workflows/cardIdentity
 * @description Which app a Workflows card belongs to, and whether it is a step at all. A flow
 * also lists its notes, spacers and joins as cards.
 */

/** What a card is. Only a `step` does anything while the flow runs. */
export type CardRole = 'step' | 'join' | 'comment' | 'noop';

export interface CardIdentity {
  /** `null` for a card built into Workflows. */
  app: string | null;
  role: CardRole;
}

const NON_STEPS: ReadonlySet<string> = new Set(['join', 'comment', 'noop']);

/** Channels of value functions, where a method called `join` joins text or lists and is a step. */
const VALUE_CHANNELS: ReadonlySet<string> = new Set(['list', 'text']);

/** Card groups seen in a live org that ship with Workflows and need no connection. */
const BUILT_IN_MODULES: ReadonlySet<string> = new Set(['control', 'list', 'object', 'text']);

/** App names whose spelling is not their key with a capital. */
const APP_LABELS: Readonly<Record<string, string>> = {
  stash: 'Tables',
  github: 'GitHub',
  servicenow: 'ServiceNow',
};

/**
 * Labels the Workflows console gives cards whose method name reads differently, taken from a
 * live org. The folder list carries only the method name.
 */
const CARD_LABELS: Readonly<Record<string, string>> = {
  'control:callable': 'Helper Flow',
  'control:if': 'If/Else',
  'control:spawn': 'Call Flow',
  'list:each': 'For Each',
  'list:push': 'Add to End',
  'list:shift': 'Get First Item',
  'okta:addNewUserToGroup': 'Add User to Group',
  'okta:removeUserFromGroup': 'Remove User from Group',
};

/** The app a card or connection belongs to, as the panel names it. */
export const appLabel = (key: string): string =>
  APP_LABELS[key.toLowerCase()] ?? key.charAt(0).toUpperCase() + key.slice(1);

/** A listed card's label: the console's own where known, else its method name spaced out. */
export function cardLabel(module: string | null | undefined, method: string): string {
  const known = CARD_LABELS[`${module ?? ''}:${method}`];
  if (known) return known;
  // A custom card's name can be anything typed, so only a plain camelCase name is respelled.
  if (!/^[a-z][a-zA-Z]*\d*$/.test(method)) return method;
  const words = method.replace(/\d+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
  return words.replace(
    /(^| )([a-z])/g,
    (_, gap: string, letter: string) => gap + letter.toUpperCase(),
  );
}

function roleOf(method: string, channel: string): CardRole {
  const name = method.toLowerCase();
  if (!NON_STEPS.has(name) || VALUE_CHANNELS.has(channel.toLowerCase())) return 'step';
  return name as CardRole;
}

/**
 * Read a card's `address`: `root:channels:http:<app>:<version>:<method>` for an app card,
 * `root:kernel:<module>:<version>:<method>` for a built-in one.
 */
export function cardOfAddress(address: string): CardIdentity {
  const parts = address.split(':');
  if (parts[0] === 'root' && parts[1] === 'channels' && parts[2] === 'http' && parts[3]) {
    return { app: appLabel(parts[3]), role: 'step' };
  }
  const channel = parts.length > 3 ? parts[2] : '';
  return { app: null, role: roleOf(parts[parts.length - 1], channel) };
}

/** Whether a card is the If/Else, the one card whose `branches` are Then and Else. */
export const isIfElse = (address: string): boolean =>
  /^root:kernel:control:[^:]+:if$/.test(address);

/**
 * Read a card as a folder's list names it: a module, a method name, and `kernel`, which is
 * true for a card built into Workflows.
 */
export function cardOfPreview(
  module: string | null | undefined,
  method: string,
  kernel?: boolean | null,
): CardIdentity {
  if (!module) return { app: null, role: roleOf(method, '') };
  const key = module.toLowerCase();
  if (key === 'stash') return { app: appLabel(key), role: 'step' };
  if (kernel ?? BUILT_IN_MODULES.has(key)) return { app: null, role: roleOf(method, key) };
  return { app: appLabel(module), role: 'step' };
}
