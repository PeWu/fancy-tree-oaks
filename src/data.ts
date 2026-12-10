/**
 * Manages OAKS `SimpleData` loading (eager full fetch vs. lazy descendant merging),
 * priority-ordered portrait thumbnail preloading, and Topola `ModelGraph` caching.
 */

import type {
  OaksPluginContext,
  SettingsValues,
  SimpleData,
  SimpleIndividual,
} from '@oaksjs/plugin';
import { createModelGraph, type ModelGraph } from 'topola/model';
import { simpleDataToTopolaModel } from './topola-adapter.js';

export interface QueryParams {
  rootPersonId: string | null;
  selectedPersonId: string | null;
  settings: SettingsValues;
}

export interface DataStore {
  getData(): SimpleData;
  getGraph(): ModelGraph | null;
  isComplete(): boolean;
  hasPerson(id: string | null): boolean;
  /**
   * Loads or expands descendant genealogy data from the OAKS shell, preloads nearby portraits,
   * and rebuilds the cached Topola `ModelGraph` when data or portraits changed.
   */
  fetchData(
    ctx: OaksPluginContext<'simple'>,
    params: QueryParams,
  ): Promise<{ graphChanged: boolean; resolvedRootId: string | null }>;
  /**
   * Lazily fetches portrait thumbnails for the currently visible descendant neighborhood.
   * Rebuilds the cached `ModelGraph` and returns `true` if any new portrait loaded.
   */
  loadNeighborhoodMedia(ctx: OaksPluginContext<'simple'>, params: QueryParams): Promise<boolean>;
}

/**
 * Traverses visible descendants and spouses around `rootPersonId` (up to `maxDesc` generations)
 * in priority order so nearby portraits are fetched first on large datasets.
 */
function collectVisibleDescendants(
  data: SimpleData,
  rootPersonId: string | null,
  selectedPersonId: string | null,
  maxDesc: number,
): SimpleIndividual[] {
  if (data.individuals.length === 0) return [];
  const indById = new Map<string, SimpleIndividual>(data.individuals.map((i) => [i.id, i]));
  const famById = new Map<string, SimpleData['families'][number]>(
    data.families.map((f) => [f.id, f]),
  );

  const visited = new Set<string>();
  const ordered: SimpleIndividual[] = [];

  /** Records an individual in traversal order the first time their ID is encountered. */
  const visit = (id: string | undefined | null) => {
    if (!id || visited.has(id)) return;
    const person = indById.get(id);
    if (!person) return;
    visited.add(id);
    ordered.push(person);
  };

  if (rootPersonId) visit(rootPersonId);
  if (selectedPersonId) visit(selectedPersonId);

  if (rootPersonId && indById.has(rootPersonId)) {
    let frontier = [rootPersonId];
    for (let g = 0; g < maxDesc && frontier.length > 0; g++) {
      const next: string[] = [];
      for (const pid of frontier) {
        const p = indById.get(pid);
        if (!p) continue;
        for (const fid of p.fams) {
          const fam = famById.get(fid);
          if (!fam) continue;
          visit(fam.husb);
          visit(fam.wife);
          for (const chId of fam.children) {
            if (!visited.has(chId)) {
              visit(chId);
              next.push(chId);
            }
          }
        }
      }
      frontier = next;
    }
  }

  return ordered.length > 0 ? ordered : data.individuals;
}

/** Creates the stateful data & media store backing the Fancy Tree chart. */
export function createDataStore(): DataStore {
  let currentData: SimpleData = { individuals: [], families: [] };
  let currentGraph: ModelGraph | null = null;
  let loadedFullEagerDataset = false;
  let datasetComplete = true;
  /** Maps OAKS `mediaId` -> resolved object URL (`blob:` or `data:`) for portrait avatars. */
  const mediaUrls = new Map<string, string>();
  /** Tracks already-requested media IDs so missing portraits are not retried on every re-root. */
  const attemptedMediaIds = new Set<string>();

  /** Fetches up to 60 uncached portrait thumbnails (max 160x160) for visible descendants via the OAKS media proxy. */
  async function fetchMissingMedia(
    ctx: OaksPluginContext<'simple'>,
    { rootPersonId, selectedPersonId, settings }: QueryParams,
  ): Promise<boolean> {
    const descGens = Number(settings.descendantGenerations ?? 4);
    const visible = collectVisibleDescendants(
      currentData,
      rootPersonId,
      selectedPersonId,
      descGens,
    );

    const pendingMediaIds: string[] = [];
    const seen = new Set<string>();
    for (const ind of visible) {
      const mid = ind.primaryMediaId;
      if (!mid || mediaUrls.has(mid) || attemptedMediaIds.has(mid) || seen.has(mid)) continue;
      seen.add(mid);
      pendingMediaIds.push(mid);
      if (pendingMediaIds.length >= 60) break;
    }

    if (pendingMediaIds.length === 0) return false;

    let loadedAnyMedia = false;
    await Promise.all(
      pendingMediaIds.map(async (mid) => {
        attemptedMediaIds.add(mid);
        try {
          const url = await ctx.getMediaObjectUrl(mid, { maxWidth: 160, maxHeight: 160 });
          mediaUrls.set(mid, url);
          loadedAnyMedia = true;
        } catch {
          // ignore missing photo
        }
      }),
    );
    return loadedAnyMedia;
  }

  /** Fetches missing neighborhood portraits and rebuilds `currentGraph` if any new portrait loaded. */
  async function loadNeighborhoodMedia(
    ctx: OaksPluginContext<'simple'>,
    params: QueryParams,
  ): Promise<boolean> {
    const loadedAnyMedia = await fetchMissingMedia(ctx, params);
    if (loadedAnyMedia) {
      currentGraph = createModelGraph(simpleDataToTopolaModel(currentData, mediaUrls));
    }
    return loadedAnyMedia;
  }

  /** Loads full eager data once or merges bounded lazy descendant queries, then refreshes `currentGraph`. */
  async function fetchData(
    ctx: OaksPluginContext<'simple'>,
    { rootPersonId, selectedPersonId, settings }: QueryParams,
  ): Promise<{ graphChanged: boolean; resolvedRootId: string | null }> {
    const descGens = Number(settings.descendantGenerations ?? 4);

    let dataChanged = false;
    // On eager sources (GEDCOM / GEDZIP / URL), fetch once so re-rooting animates smoothly in place
    if (ctx.init.sourceInfo.isEager && loadedFullEagerDataset && currentGraph) {
      dataChanged = false;
    } else if (ctx.init.sourceInfo.isEager || !rootPersonId) {
      const all = await ctx.getAll();
      currentData = all.data;
      datasetComplete = all.complete;
      if (ctx.init.sourceInfo.isEager) {
        loadedFullEagerDataset = true;
      }
      dataChanged = true;
    } else {
      const r = await ctx.getDescendants({ personId: rootPersonId, generations: descGens });
      // Merge into cumulative data so previously rendered nodes glide into their new positions
      const indMap = new Map<string, SimpleIndividual>(
        currentData.individuals.map((i) => [i.id, i]),
      );
      const famMap = new Map<string, SimpleData['families'][number]>(
        currentData.families.map((f) => [f.id, f]),
      );
      const prevCount = indMap.size + famMap.size;
      for (const ind of r.data.individuals) indMap.set(ind.id, ind);
      for (const fam of r.data.families) famMap.set(fam.id, fam);
      currentData = {
        individuals: Array.from(indMap.values()),
        families: Array.from(famMap.values()),
      };
      datasetComplete = false;
      dataChanged = indMap.size + famMap.size !== prevCount || !currentGraph;
    }

    const resolvedRootId = rootPersonId ?? currentData.individuals[0]?.id ?? null;
    const loadedAnyMedia = await fetchMissingMedia(ctx, {
      rootPersonId: resolvedRootId,
      selectedPersonId,
      settings,
    });

    if (dataChanged || loadedAnyMedia || !currentGraph) {
      currentGraph = createModelGraph(simpleDataToTopolaModel(currentData, mediaUrls));
      return { graphChanged: true, resolvedRootId };
    }
    return { graphChanged: false, resolvedRootId };
  }

  return {
    getData: () => currentData,
    getGraph: () => currentGraph,
    isComplete: () => datasetComplete,
    hasPerson: (id) => Boolean(id && currentData.individuals.some((i) => i.id === id)),
    fetchData,
    loadNeighborhoodMedia,
  };
}
