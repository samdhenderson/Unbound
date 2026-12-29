/**
 * @module sidepanel/flows/flowsSession
 * @description One org's Flows reads, held in memory: the list, each flow's steps, and the
 * runs filling them. `FlowsProvider` makes a new one when the org changes.
 *
 * @remarks Steps can hold secrets, so nothing here is logged. What outlives the panel goes through
 * `flowsKeeper`, which decides what may be kept and where.
 *
 * @see docs/state-management.md
 */
import { readFailureOf, type ReadFailure } from '../../shared/readFailure';
import type {
  FlowContentState,
  FlowsCatalog,
  FlowsListState,
  FlowsStore,
  WorkflowsReader,
} from './flowsStore';
import type { FlowsKeeper, ReadToKeep } from './flowsKeeper';
import { endsRun, walkFlows } from './flowsWalk';

/** How long landed reads wait to be shown together. */
export const PUBLISH_EVERY_MS = 250;

/** The Workflows tab a run goes through. */
export interface FlowsConnection {
  tabId: number;
  reader: WorkflowsReader;
  /** Counts the tab's navigations, so a late 401 cannot undo a sign-in. */
  visit: () => number;
  onSignedOut: (visit: number) => void;
  /** Workflows answered, so the tab is signed in. */
  onAnswered: () => void;
}

export type FlowsSessionState = Pick<
  FlowsStore,
  'list' | 'contents' | 'savedMentions' | 'readingAll' | 'groupLookup' | 'requestedFlowId'
>;

/** One piece of work on one tab. Once stopped, it sends no more and what it brings back is dropped. */
interface Run {
  stop: AbortController;
  connection: FlowsConnection;
  visit: number;
}

interface LandedRead {
  state: FlowContentState;
  /** The catalog its read started from, which says which edit the steps belong to. */
  startedFrom: FlowsCatalog | null;
}

/** Whether steps read against `before` still stand under `after`. */
function stillCurrent(
  flowId: number,
  before: FlowsCatalog | null,
  after: FlowsCatalog | null,
): boolean {
  if (before === after) return true;
  const editedAt = after?.flows.get(flowId)?.editedAt ?? null;
  return editedAt !== null && editedAt === before?.flows.get(flowId)?.editedAt;
}

export class FlowsSession {
  private state: FlowsSessionState = {
    list: { status: 'idle' },
    contents: new Map(),
    savedMentions: new Map(),
    readingAll: null,
    groupLookup: false,
    requestedFlowId: null,
  };
  private readonly listeners = new Set<() => void>();
  private connection: FlowsConnection | null = null;
  private readonly runs = new Set<Run>();
  private keeper: FlowsKeeper | null = null;
  private restoring: Promise<void> | null = null;

  // Work in flight, so a second caller joins it instead of reading again.
  private listing: Promise<void> | null = null;
  private readingEverything: Promise<void> | null = null;
  private readonly readingFlow = new Map<number, Promise<void>>();

  // Landed but not yet shown.
  private readonly landed = new Map<number, LandedRead>();
  private progress: Partial<Pick<FlowsSessionState, 'list' | 'readingAll'>> = {};
  private timer: ReturnType<typeof setTimeout> | null = null;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getState = (): FlowsSessionState => this.state;

  /** Point the session at a tab, or at none. Another tab ends what was running on the last. */
  connect(connection: FlowsConnection | null): void {
    const changed = this.connection?.tabId !== connection?.tabId;
    this.connection = connection;
    if (changed) this.abandonRuns();
  }

  /** Bring back what was kept for this org, once, and keep what is read from here on. */
  keepWith(keeper: FlowsKeeper): void {
    if (this.keeper) return;
    this.keeper = keeper;
    if (this.state.list.status !== 'idle') return;
    this.set({ list: { status: 'idle', restoring: true } });
    this.restoring = keeper
      .restore()
      .catch(() => null)
      .then((kept) => {
        this.restoring = null;
        if (!kept) {
          this.set({ list: { status: 'idle' } });
          return;
        }
        this.set({
          list: { status: 'ready', catalog: kept.catalog, refreshing: false },
          contents: new Map(
            [...kept.contents].map(([flowId, content]) => [flowId, { status: 'read', content }]),
          ),
          savedMentions: kept.mentions,
        });
      });
  }

  readonly clearSaved = async (): Promise<boolean> => {
    if (this.restoring) await this.restoring;
    this.forget();
    return (await this.keeper?.clear()) ?? true;
  };

  /** Another window cleared an org's saved flows. */
  readonly clearedElsewhere = (orgKey: string, mark: string): void =>
    this.keeper?.clearedElsewhere(orgKey, mark, () => this.forget());

  private forget(): void {
    this.abandonRuns();
    this.set({ list: { status: 'idle' }, contents: new Map(), savedMentions: new Map() });
  }

  readonly startGroupLookup = (): void => this.set({ groupLookup: true });
  readonly requestFlow = (flowId: number): void => this.set({ requestedFlowId: flowId });
  readonly clearRequestedFlow = (): void => this.set({ requestedFlowId: null });

  readonly loadList = (): Promise<void> => {
    if (this.restoring) return this.restoring.then(this.loadList);
    if (this.listing) return this.listing;
    const run = this.startRun();
    if (!run) {
      // A reload that could not start says so beside the list it left in place.
      if (this.catalog()) this.set({ list: this.listAfterFailure({ code: 'no-tab' }) });
      return Promise.resolve();
    }
    const work = this.runList(run).finally(() => {
      this.runs.delete(run);
      if (this.listing === work) this.listing = null;
    });
    this.listing = work;
    return work;
  };

  readonly readFlows = (flowIds: readonly number[]): Promise<void> =>
    this.restoring
      ? this.restoring.then(() => this.readContents(flowIds, false))
      : this.readContents(flowIds, false);

  readonly readAll = ({ includeOff } = { includeOff: false }): Promise<void> => {
    if (this.restoring) return this.restoring.then(() => this.readAll({ includeOff }));
    if (this.readingEverything) return this.readingEverything;
    const work = this.runAll(includeOff).finally(() => {
      if (this.readingEverything === work) this.readingEverything = null;
    });
    this.readingEverything = work;
    return work;
  };

  private set(patch: Partial<FlowsSessionState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  private catalog(): FlowsCatalog | null {
    return this.state.list.status === 'ready' ? this.state.list.catalog : null;
  }

  private startRun(): Run | null {
    if (!this.connection) return null;
    const run = {
      stop: new AbortController(),
      connection: this.connection,
      visit: this.connection.visit(),
    };
    this.runs.add(run);
    return run;
  }

  private abandonRuns(): void {
    if (this.runs.size === 0) return;
    this.publish();
    for (const run of this.runs) run.stop.abort();
    this.runs.clear();
    const wasListing = this.listing !== null;
    this.listing = null;
    this.readingEverything = null;
    this.readingFlow.clear();
    this.set({
      readingAll: null,
      ...(wasListing ? { list: this.listAfterFailure({ code: 'no-tab' }) } : {}),
    });
  }

  /** A failed reload keeps the list it could not replace, and says so. */
  private listAfterFailure(failure: ReadFailure): FlowsListState {
    const catalog = this.catalog();
    return catalog
      ? { status: 'ready', catalog, refreshing: false, refreshFailure: failure }
      : { status: 'failed', failure };
  }

  private async runList(run: Run): Promise<void> {
    const before = this.catalog();
    this.set({
      list: before
        ? { status: 'ready', catalog: before, refreshing: true }
        : { status: 'loading', foldersRead: 0, foldersKnown: 0 },
    });
    const { signal } = run.stop;
    const outcome = await walkFlows(run.connection.reader, signal, (foldersRead, foldersKnown) => {
      if (before) return;
      this.progress.list = { status: 'loading', foldersRead, foldersKnown };
      this.schedulePublish();
    });
    if (signal.aborted || outcome.status === 'dropped') return;
    this.publish();
    if (outcome.status === 'failed') {
      if (outcome.failure.code === 'session-expired') run.connection.onSignedOut(run.visit);
      this.set({ list: this.listAfterFailure(outcome.failure) });
      return;
    }
    const { catalog } = outcome;
    const current = ([flowId]: [number, unknown]) => stillCurrent(flowId, before, catalog);
    const { contents, savedMentions } = this.state;
    const outdated = [...contents, ...savedMentions].filter((entry) => !current(entry));
    this.set({
      list: { status: 'ready', catalog, refreshing: false },
      contents: new Map([...contents].filter(current)),
      savedMentions: new Map([...savedMentions].filter(current)),
    });
    void this.keeper?.keepList(
      catalog,
      outdated.map(([flowId]) => flowId),
    );
    run.connection.onAnswered();
  }

  private async runAll(includeOff: boolean): Promise<void> {
    const connection = this.connection;
    const joinedList = this.listing !== null || !this.catalog();
    if (joinedList) await this.loadList();
    const catalog = this.catalog();
    // Another tab since the press: the admin asked for a run on the one that is gone.
    if (!catalog || this.connection?.tabId !== connection?.tabId) return;
    // A list cancelled or signed out part-way stops here too, even with an older one in hand.
    const { list } = this.state;
    if (
      list.status === 'ready' &&
      joinedList &&
      list.refreshFailure &&
      endsRun(list.refreshFailure)
    ) {
      return;
    }
    const wanted = [...catalog.flows.values()].filter(
      ({ id, on }) => on || includeOff || this.state.contents.get(id)?.status === 'failed',
    );
    await this.readContents(
      wanted.map(({ id }) => id),
      true,
    );
  }

  private async readContents(flowIds: readonly number[], everything: boolean): Promise<void> {
    const joined = new Set<Promise<void>>();
    const wanted: number[] = [];
    for (const flowId of new Set(flowIds)) {
      if (this.state.contents.get(flowId)?.status === 'read') continue;
      const reading = this.readingFlow.get(flowId);
      if (reading) joined.add(reading);
      else wanted.push(flowId);
    }
    const run = wanted.length > 0 ? this.startRun() : null;
    if (run) {
      const work = this.runContents(run, wanted, everything).finally(() => {
        this.runs.delete(run);
        for (const flowId of wanted) {
          if (this.readingFlow.get(flowId) === work) this.readingFlow.delete(flowId);
        }
      });
      for (const flowId of wanted) this.readingFlow.set(flowId, work);
      joined.add(work);
    }
    for (const work of joined) await work;
  }

  private async runContents(run: Run, flowIds: number[], everything: boolean): Promise<void> {
    const { signal } = run.stop;
    const startedFrom = this.catalog();
    const total = flowIds.length;
    const unsettled = new Set(flowIds);
    let answered = false;
    let signedOut = false;
    if (everything) this.set({ readingAll: { done: 0, total } });

    const land = (flowId: number, state: FlowContentState) => {
      if (!unsettled.delete(flowId)) return;
      // Cancelled or never sent is not read, which is not the same as failed.
      if (state.status === 'read' || !isUnsent(state.failure)) {
        this.landed.set(flowId, { state, startedFrom });
        if (everything) this.progress.readingAll = { done: total - unsettled.size, total };
      }
      this.schedulePublish();
    };

    try {
      await run.connection.reader.readMany<'flow'>(
        'Reading flows',
        flowIds.map((flowId) => ({ kind: 'flow', flowId })),
        (read, result) => {
          if (signal.aborted) return;
          if (result.ok) {
            answered = true;
            land(read.flowId, { status: 'read', content: result.data });
            return;
          }
          if (result.failure.code === 'session-expired') {
            signedOut = true;
            run.connection.onSignedOut(run.visit);
          }
          land(read.flowId, { status: 'failed', failure: result.failure });
        },
        signal,
      );
    } catch (error) {
      const failure = readFailureOf(error);
      if (!signal.aborted) {
        if (failure.code === 'session-expired') {
          signedOut = true;
          run.connection.onSignedOut(run.visit);
        }
        for (const flowId of [...unsettled]) land(flowId, { status: 'failed', failure });
      }
    }
    if (signal.aborted) return;
    this.publish();
    if (everything) this.set({ readingAll: null });
    if (answered && !signedOut) run.connection.onAnswered();
  }

  private schedulePublish(): void {
    this.timer ??= setTimeout(() => this.publish(), PUBLISH_EVERY_MS);
  }

  /** Show everything that landed since the last time, in one update. */
  private publish(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    const patch: Partial<FlowsSessionState> = this.progress;
    this.progress = {};
    if (this.landed.size > 0) {
      const contents = new Map(this.state.contents);
      const savedMentions = new Map(this.state.savedMentions);
      const toKeep: ReadToKeep[] = [];
      for (const [flowId, { state, startedFrom }] of this.landed) {
        if (!stillCurrent(flowId, startedFrom, this.catalog())) continue;
        contents.set(flowId, state);
        if (state.status !== 'read') continue;
        savedMentions.delete(flowId);
        if (startedFrom) toKeep.push({ content: state.content, under: startedFrom });
      }
      this.landed.clear();
      patch.contents = contents;
      if (savedMentions.size !== this.state.savedMentions.size) patch.savedMentions = savedMentions;
      if (toKeep.length > 0) void this.keeper?.keepSteps(toKeep);
    }
    if (Object.keys(patch).length > 0) this.set(patch);
  }
}

const isUnsent = (failure: ReadFailure): boolean =>
  endsRun(failure) && failure.code !== 'session-expired';
