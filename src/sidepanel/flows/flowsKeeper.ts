/**
 * @module sidepanel/flows/flowsKeeper
 * @description What outlives the side panel for one org's flows: full reads until Chrome quits,
 * and on disk only the list's names and which groups each flow mentions.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import { orgSnapshotStore } from '../../shared/snapshot/orgSnapshotStore';
import { oktaOrgKeyOf } from '../../shared/utils/oktaUrl';
import type { FlowContent } from '../../shared/workflows/types';
import type { RawOktaGroup } from '../components/groups/groupSummary';
import type { FlowsCatalog } from './flowsStore';
import {
  groupMatcher,
  type GroupMention,
  type SavedMentions,
  type TypedStep,
} from './groupMentions';
import { stampHolds, stampOf } from './savedFlowsSchema';
import { savedFlowsStore } from './savedFlowsStore';
import { typedStepsOf } from './searchContent';
import { stepsCache } from './stepsCache';

export interface RestoredFlows {
  catalog: FlowsCatalog;
  contents: Map<number, FlowContent>;
  /** Only for flows whose steps did not come back. */
  mentions: Map<number, SavedMentions>;
}

/** A read to keep, with the list it was read under. */
export interface ReadToKeep {
  content: FlowContent;
  under: FlowsCatalog;
}

export interface FlowsKeeper {
  /** What was kept, or `null` when there is no list to show it under. */
  restore: () => Promise<RestoredFlows | null>;
  /** Keep a new list, and drop what was kept for flows it says have moved on. */
  keepList: (catalog: FlowsCatalog, outdated: readonly number[]) => Promise<void>;
  keepSteps: (reads: readonly ReadToKeep[]) => Promise<void>;
  clear: () => Promise<boolean>;
  /** Another window cleared `clearedOrg`. When that is this org, `forget`, then keep again. */
  clearedElsewhere: (clearedOrg: string, mark: string, forget: () => void) => void;
}

/**
 * @param orgKey - The org's Workflows address, which its admin and plain hosts share.
 * @param oktaOrigin - Either of the org's hosts. The panel's saved groups are filed under both.
 */
export function flowsKeeper(orgKey: string, oktaOrigin: string): FlowsKeeper {
  let matcher: Promise<(steps: readonly TypedStep[]) => GroupMention[]> | null = null;
  const plain = oktaOrgKeyOf(oktaOrigin) ?? oktaOrigin;
  const groupsAt = (host: string) => orgSnapshotStore.getCollection<RawOktaGroup>('groups', host);
  const matchGroups = () =>
    (matcher ??= Promise.all([groupsAt(plain), groupsAt(plain.replace('.', '-admin.'))]).then(
      (found) => {
        const names = new Map(found.flat().map(({ id, profile }) => [id, profile?.name ?? '']));
        // Still syncing, perhaps, so ask again for the next flows.
        if (names.size === 0) matcher = null;
        return groupMatcher([...names].map(([id, name]) => ({ id, name })));
      },
    ));

  // One job at a time, here and across windows, so a clear and a write never overlap.
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
    const locked = locks ? () => locks.request(`flows:${orgKey}`, work) as Promise<T> : work;
    const next = last.then(locked);
    last = next.catch(() => undefined);
    return next;
  };

  // The last clear this window knows of. What it read before a later one is not written back.
  let known: string | null = null;
  const write = (work: () => Promise<void>): Promise<void> => {
    const readUnder = known;
    return inTurn(async () => {
      if ((await stepsCache.lastClear(orgKey)) === readUnder) await work();
    });
  };

  return {
    restore: () =>
      inTurn(async () => {
        const mark = await stepsCache.lastClear(orgKey);
        known = mark;
        const [kept, savedList, savedMentions] = await Promise.all([
          stepsCache.read(orgKey),
          savedFlowsStore.readList(orgKey),
          savedFlowsStore.readMentions(orgKey),
        ]);
        // The disk copy is the newer one when the session had no room for a later list.
        const catalog =
          kept.list && (!savedList || kept.list.readAt >= savedList.readAt) ? kept.list : savedList;
        if (!catalog) return null;
        const contents = new Map<number, FlowContent>();
        for (const [flowId, steps] of kept.steps) {
          if (stampHolds(steps, catalog, flowId)) contents.set(flowId, steps.content);
        }
        const mentions = new Map<number, SavedMentions>();
        for (const saved of savedMentions) {
          if (!contents.has(saved.flowId) && stampHolds(saved, catalog, saved.flowId)) {
            mentions.set(saved.flowId, saved);
          }
        }
        // A clear elsewhere is only ever news of something newer than what was just read.
        return known === mark ? { catalog, contents, mentions } : null;
      }),

    keepList: (catalog, outdated) =>
      write(async () => {
        // The groups may have changed since the last list too.
        matcher = null;
        if (outdated.length > 0) {
          await stepsCache.removeSteps(orgKey, outdated);
          await savedFlowsStore.removeMentions(orgKey, outdated);
        }
        await stepsCache.writeList(orgKey, catalog);
        await savedFlowsStore.writeList(orgKey, catalog);
      }),

    keepSteps: (reads) =>
      write(async () => {
        const mentioned = await matchGroups();
        const readAt = Date.now();
        const stamped = reads.map(({ content, under }) => ({
          ...stampOf(under, content.flowId),
          content,
        }));
        await stepsCache.writeSteps(orgKey, stamped);
        await savedFlowsStore.writeMentions(
          orgKey,
          stamped.map(({ content, ...stamp }) => ({
            ...stamp,
            flowId: content.flowId,
            readAt,
            groups: mentioned(typedStepsOf(content)),
          })),
        );
      }),

    clear: () => {
      const mark = crypto.randomUUID();
      known = mark;
      return inTurn(async () => {
        const [kept, saved] = await Promise.all([
          stepsCache.clear(orgKey, mark),
          savedFlowsStore.clear(orgKey),
        ]);
        return kept && saved;
      });
    },

    clearedElsewhere: (clearedOrg, mark, forget) => {
      if (clearedOrg !== orgKey || mark === known) return;
      // Forget first: what that hands over was read before the clear, and must not be written.
      forget();
      known = mark;
    },
  };
}
