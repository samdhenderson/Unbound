/**
 * @module sidepanel/flows/groupMentions
 * @description Which of an org's groups a flow's typed text mentions, worked out for every group
 * at once so it can be saved. It has to agree with the group page's own search, one group at a time.
 */

/** A group to look for. */
export interface KnownGroup {
  id: string;
  name: string;
}

/** One step's typed text. */
export interface TypedStep {
  /** The step's full number, or `null` when the order is not known. */
  place: string | null;
  card: string;
  texts: readonly string[];
}

/** One group a flow mentions, and the steps that do. Holds no other typed text. */
export interface GroupMention {
  groupId: string;
  /** The name that matched, so a group renamed since is not claimed. `null` for a match by id. */
  name: string | null;
  steps: { place: string | null; card: string }[];
}

/** Which edit of a flow something was read from. */
export interface ReadStamp {
  editedAt: string | null;
  /** The `readAt` of the list it was read under, for a flow with no edit date. */
  listReadAt: number;
}

/** The groups one flow mentioned when it was last read. */
export interface SavedMentions extends ReadStamp {
  flowId: number;
  readAt: number;
  groups: GroupMention[];
}

const WORDS = /[\p{L}\p{N}]+/gu;
const GROUP_ID = /^00g[A-Za-z0-9]{17}$/;

/** Whether `text` holds `wanted` at `at` with no letter or digit joined to either end. */
function standsAlone(text: string, wanted: string, at: number): boolean {
  if (!text.startsWith(wanted, at)) return false;
  const around = text.charAt(at - 1) + text.charAt(at + wanted.length);
  return !/[\p{L}\p{N}]/u.test(around);
}

function push<K>(map: Map<K, KnownGroup[]>, key: K, group: KnownGroup): void {
  const held = map.get(key);
  if (held) held.push(group);
  else map.set(key, [group]);
}

/** Prepares the org's groups once; what it returns reads one flow. */
export function groupMatcher(groups: readonly KnownGroup[]) {
  const byWhole = new Map<string, KnownGroup[]>();
  const byFirstWord = new Map<string, KnownGroup[]>();
  /** Names that open with a symbol, which no word leads to. */
  const others: KnownGroup[] = [];
  for (const { id, name: raw } of groups) {
    const group = { id, name: raw.trim() };
    if (group.name === '') continue;
    push(byWhole, group.name.toLowerCase(), group);
    const first = group.name.match(WORDS)?.[0];
    if (first && group.name.startsWith(first)) push(byFirstWord, first, group);
    else others.push(group);
  }

  const namedIn = (text: string, words: RegExpMatchArray[]): KnownGroup[] => [
    ...(byWhole.get(text.trim().toLowerCase()) ?? []),
    ...words.flatMap((word) =>
      (byFirstWord.get(word[0]) ?? []).filter(({ name }) =>
        standsAlone(text, name, word.index ?? 0),
      ),
    ),
    ...others.filter(({ name }) => {
      for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + 1)) {
        if (standsAlone(text, name, at)) return true;
      }
      return false;
    }),
  ];

  return (steps: readonly TypedStep[]): GroupMention[] => {
    const found = new Map<string, GroupMention>();
    for (const { place, card, texts } of steps) {
      const here = new Set<string>();
      const add = (groupId: string, name: string | null) => {
        const key = JSON.stringify([groupId, name]);
        if (here.has(key)) return;
        here.add(key);
        const mention = found.get(key) ?? { groupId, name, steps: [] };
        mention.steps.push({ place, card });
        found.set(key, mention);
      };
      for (const text of texts) {
        const words = [...text.matchAll(WORDS)];
        for (const [word] of words) if (GROUP_ID.test(word)) add(word, null);
        for (const { id, name } of namedIn(text, words)) add(id, name);
      }
    }
    return [...found.values()];
  };
}
