/**
 * @module sidepanel/flows/savedFlowsStore
 * @description What Flows keeps on disk, per org: the list's names, and which groups each flow
 * mentions in which step. IndexedDB is plaintext, so no other typed text comes here.
 *
 * @remarks Every failure is logged and swallowed: nothing saved only means reading again.
 *
 * @see docs/security.md
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { createLogger } from '../../shared/utils/logger';
import type { FlowsCatalog } from './flowsStore';
import type { SavedMentions } from './groupMentions';
import { SAVED_VERSION, packNames, unpackList, unpackMentions } from './savedFlowsSchema';

const log = createLogger('SavedFlows');

interface SavedFlowsDB extends DBSchema {
  lists: { key: string; value: { origin: string; list: unknown } };
  mentions: {
    key: [string, number];
    value: { origin: string; flowId: number; mentions: unknown };
    indexes: { origin: string };
  };
}

const DB_NAME = 'okta-unbound-flows';
let opening: Promise<IDBPDatabase<SavedFlowsDB>> | null = null;

const database = (): Promise<IDBPDatabase<SavedFlowsDB>> =>
  (opening ??= openDB<SavedFlowsDB>(DB_NAME, 1, {
    upgrade(db) {
      db.createObjectStore('lists', { keyPath: 'origin' });
      db.createObjectStore('mentions', { keyPath: ['origin', 'flowId'] }).createIndex(
        'origin',
        'origin',
      );
    },
  }));

/** Run `work`, or answer `otherwise` and log which step failed. */
async function attempt<T>(
  code: string,
  otherwise: T,
  work: (db: IDBPDatabase<SavedFlowsDB>) => Promise<T>,
): Promise<T> {
  try {
    return await work(await database());
  } catch {
    // A database that did not open is tried again next time.
    opening = null;
    log.error('Saved flows storage failed', { code });
    return otherwise;
  }
}

export const savedFlowsStore = {
  readList: (origin: string): Promise<FlowsCatalog | null> =>
    attempt('saved_flows_read_list', null, async (db) =>
      unpackList((await db.get('lists', origin))?.list),
    ),

  readMentions: (origin: string): Promise<SavedMentions[]> =>
    attempt('saved_flows_read_mentions', [], async (db) =>
      (await db.getAllFromIndex('mentions', 'origin', origin)).flatMap(
        (row) => unpackMentions(row.mentions) ?? [],
      ),
    ),

  /** Replace the list, and drop mentions it leaves without a flow or that no longer read. */
  writeList: (origin: string, catalog: FlowsCatalog): Promise<void> =>
    attempt('saved_flows_write_list', undefined, async (db) => {
      await db.put('lists', { origin, list: packNames(catalog) });
      const rows = await db.getAllFromIndex('mentions', 'origin', origin);
      const { store, done } = db.transaction('mentions', 'readwrite');
      for (const { flowId, mentions } of rows) {
        const gone = catalog.complete && !catalog.flows.has(flowId);
        if (gone || !unpackMentions(mentions)) void store.delete([origin, flowId]);
      }
      await done;
    }),

  /** Replace what these flows mentioned. A flow that mentions none keeps no row. */
  writeMentions: (origin: string, flows: readonly SavedMentions[]): Promise<void> =>
    attempt('saved_flows_write_mentions', undefined, async (db) => {
      const { store, done } = db.transaction('mentions', 'readwrite');
      for (const flow of flows) {
        if (flow.groups.length === 0) void store.delete([origin, flow.flowId]);
        else {
          void store.put({
            origin,
            flowId: flow.flowId,
            mentions: { ...flow, version: SAVED_VERSION },
          });
        }
      }
      await done;
    }),

  removeMentions: (origin: string, flowIds: readonly number[]): Promise<void> =>
    attempt('saved_flows_remove_mentions', undefined, async (db) => {
      const { store, done } = db.transaction('mentions', 'readwrite');
      for (const flowId of flowIds) void store.delete([origin, flowId]);
      await done;
    }),

  /** Forget one org. Answers whether everything went, because the admin asked for it. */
  clear: (origin: string): Promise<boolean> =>
    attempt('saved_flows_clear', false, async (db) => {
      await db.delete('lists', origin);
      const keys = await db.getAllKeysFromIndex('mentions', 'origin', origin);
      const { store, done } = db.transaction('mentions', 'readwrite');
      for (const key of keys) void store.delete(key);
      await done;
      return true;
    }),
};
