/**
 * @module sidepanel/flows/stepsCache
 * @description Flows' full reads, kept in `chrome.storage.session`: in memory, readable only by
 * the extension's own pages, and gone when Chrome quits. It outlives the side panel closing.
 *
 * @remarks Every failure is logged and swallowed: a flow that is not kept is read again.
 *
 * @see docs/security.md
 */
import { createLogger } from '../../shared/utils/logger';
import type { FlowContent } from '../../shared/workflows/types';
import type { FlowsCatalog } from './flowsStore';
import type { ReadStamp } from './groupMentions';
import { packList, packSteps, unpackList, unpackSteps } from './savedFlowsSchema';

const log = createLogger('StepsCache');

const PREFIX = 'flows:';
const listKey = (origin: string) => `${PREFIX}${origin}:list`;
const stepsKey = (origin: string, flowId: number) => `${PREFIX}${origin}:${flowId}`;

const CLEARED = 'flows-cleared:';

/** Flows' share of the area's 10 MB. The rule list and the request log need the rest. */
export const SESSION_LIMIT_BYTES = 8 * 1024 * 1024;

const flowKeys = async (): Promise<string[]> =>
  Object.keys(await chrome.storage.session.get(null)).filter((key) => key.startsWith(PREFIX));

const bytesOf = (key: string, value: unknown): number =>
  new TextEncoder().encode(key + JSON.stringify(value)).length;

export interface KeptSteps extends ReadStamp {
  content: FlowContent;
}

/** Store what fits, in order. Another org's flows make way first. */
async function store(origin: string, entries: [string, unknown][]): Promise<void> {
  const area = chrome.storage.session;
  const sized = entries.map(([key, value]) => ({ key, value, bytes: bytesOf(key, value) }));
  const wanted = sized.reduce((sum, { bytes }) => sum + bytes, 0);
  // What is about to be replaced gives its room back.
  const replaced = new Set(entries.map(([key]) => key));
  const staying = (await flowKeys()).filter((key) => !replaced.has(key));
  let room = SESSION_LIMIT_BYTES - (await area.getBytesInUse(staying));
  if (wanted > room) {
    const mine = staying.filter((key) => key.startsWith(`${PREFIX}${origin}:`));
    const others = staying.filter((key) => !key.startsWith(`${PREFIX}${origin}:`));
    if (others.length > 0) await area.remove(others);
    room = SESSION_LIMIT_BYTES - (await area.getBytesInUse(mine));
  }
  const fitting: Record<string, unknown> = {};
  let left = 0;
  for (const { key, value, bytes } of sized) {
    if (bytes > room) {
      left += 1;
      continue;
    }
    room -= bytes;
    fitting[key] = value;
  }
  await area.set(fitting);
  if (left > 0) log.info('Session storage is full', { code: 'steps_cache_full', left });
}

export const stepsCache = {
  async read(
    origin: string,
  ): Promise<{ list: FlowsCatalog | null; steps: Map<number, KeptSteps> }> {
    const steps = new Map<number, KeptSteps>();
    try {
      const all = await chrome.storage.session.get(null);
      const prefix = `${PREFIX}${origin}:`;
      for (const [key, value] of Object.entries(all)) {
        if (!key.startsWith(prefix) || key === listKey(origin)) continue;
        const kept = unpackSteps(value);
        if (kept) steps.set(kept.content.flowId, kept);
      }
      return { list: unpackList(all[listKey(origin)]), steps };
    } catch {
      log.error('Kept flows did not read', { code: 'steps_cache_read' });
      return { list: null, steps: new Map() };
    }
  },

  async writeList(origin: string, catalog: FlowsCatalog): Promise<void> {
    try {
      // Out with the old one first, so a list with no room is absent and not out of date.
      await chrome.storage.session.remove(listKey(origin));
      await store(origin, [[listKey(origin), packList(catalog)]]);
    } catch {
      log.error('The flows list was not kept', { code: 'steps_cache_write_list' });
    }
  },

  async writeSteps(origin: string, flows: readonly KeptSteps[]): Promise<void> {
    try {
      await store(
        origin,
        flows.map(({ content, editedAt, listReadAt }) => [
          stepsKey(origin, content.flowId),
          packSteps({ editedAt, listReadAt }, content),
        ]),
      );
    } catch {
      log.error('Flow steps were not kept', { code: 'steps_cache_write_steps' });
    }
  },

  async removeSteps(origin: string, flowIds: readonly number[]): Promise<void> {
    try {
      await chrome.storage.session.remove(flowIds.map((id) => stepsKey(origin, id)));
    } catch {
      log.error('Old flow steps were not removed', { code: 'steps_cache_remove' });
    }
  },

  /** The mark the org's last clear left, or `null` for none since Chrome started. */
  async lastClear(origin: string): Promise<string | null> {
    try {
      const mark = (await chrome.storage.session.get(CLEARED + origin))[CLEARED + origin];
      return typeof mark === 'string' ? mark : null;
    } catch {
      log.error('The last clear did not read', { code: 'steps_cache_last_clear' });
      return null;
    }
  },

  /** Forget one org, and leave `mark` for other windows. Answers whether everything went. */
  async clear(origin: string, mark: string): Promise<boolean> {
    try {
      const prefix = `${PREFIX}${origin}:`;
      await chrome.storage.session.set({ [CLEARED + origin]: mark });
      await chrome.storage.session.remove(
        (await flowKeys()).filter((key) => key.startsWith(prefix)),
      );
      return true;
    } catch {
      log.error('Kept flows were not cleared', { code: 'steps_cache_clear' });
      return false;
    }
  },
};

/** Hear of every org cleared, from any window. Answers how to stop. */
export function onFlowsCleared(heard: (origin: string, mark: string) => void): () => void {
  const changes = globalThis.chrome?.storage?.onChanged;
  const listener = (changed: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area !== 'session') return;
    for (const [key, { newValue }] of Object.entries(changed)) {
      if (key.startsWith(CLEARED) && typeof newValue === 'string') {
        heard(key.slice(CLEARED.length), newValue);
      }
    }
  };
  changes?.addListener(listener);
  return () => changes?.removeListener(listener);
}
