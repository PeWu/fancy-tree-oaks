/**
 * Manages OAKS `SimpleData` loading (eager full fetch vs. lazy descendant merging)
 * and Topola `ModelGraph` caching.
 */

import type {
  OaksPluginContext,
  SettingsValues,
  SimpleData,
  SimpleIndividual,
} from '@oaksjs/plugin';
import { mergeSimpleData } from '@oaksjs/plugin/helpers';
import { createModelGraph, type ModelGraph } from 'topola/model';
import { simpleDataToTopolaModel } from './topola-adapter.js';

export interface QueryParams {
  rootPersonId: string | null;
  settings: SettingsValues;
  locale?: string;
  signal?: AbortSignal;
}

export interface DataStore {
  getData(): SimpleData;
  getGraph(): ModelGraph | null;
  hasPerson(id: string | null): boolean;
  getPerson(id: string | null): SimpleIndividual | undefined;
  /** Rebuilds the cached Topola `ModelGraph` for a new locale using already-loaded data. */
  rebuildGraph(locale: string): ModelGraph | null;
  /**
   * Loads or expands descendant genealogy data from the OAKS shell
   * and rebuilds the cached Topola `ModelGraph` when data changed.
   */
  fetchData(
    ctx: OaksPluginContext<'simple'>,
    params: QueryParams,
  ): Promise<{ graphChanged: boolean; resolvedRootId: string | null }>;
}

/** Returns `true` when `next` contains any new or modified individuals or families compared to `prev`. */
function hasSimpleDataChanged(prev: SimpleData, next: SimpleData): boolean {
  if (
    prev.individuals.length !== next.individuals.length ||
    prev.families.length !== next.families.length
  ) {
    return true;
  }

  const prevIndis = new Map(prev.individuals.map((i) => [i.id, i]));
  for (const ind of next.individuals) {
    const prevInd = prevIndis.get(ind.id);
    if (!prevInd || JSON.stringify(prevInd) !== JSON.stringify(ind)) {
      return true;
    }
  }

  const prevFams = new Map(prev.families.map((f) => [f.id, f]));
  for (const fam of next.families) {
    const prevFam = prevFams.get(fam.id);
    if (!prevFam || JSON.stringify(prevFam) !== JSON.stringify(fam)) {
      return true;
    }
  }

  return false;
}

/** Creates the stateful data store backing the Fancy Tree chart. */
export function createDataStore(): DataStore {
  let currentData: SimpleData = { individuals: [], families: [] };
  let peopleById = new Map<string, SimpleIndividual>();
  let currentGraph: ModelGraph | null = null;
  let loadedFullEagerDataset = false;

  function setCurrentData(next: SimpleData) {
    currentData = next;
    peopleById = new Map(next.individuals.map((ind) => [ind.id, ind]));
  }

  function rebuildGraph(locale: string): ModelGraph | null {
    if (!currentGraph && currentData.individuals.length === 0) {
      return null;
    }
    currentGraph = createModelGraph(simpleDataToTopolaModel(currentData, locale));
    return currentGraph;
  }

  /** Loads full eager data once or merges bounded lazy descendant queries, then refreshes `currentGraph`. */
  async function fetchData(
    ctx: OaksPluginContext<'simple'>,
    { rootPersonId, settings, locale = 'en', signal }: QueryParams,
  ): Promise<{ graphChanged: boolean; resolvedRootId: string | null }> {
    const descGens = Number(settings.descendantGenerations ?? 4);

    let dataChanged = false;
    // On eager sources (GEDCOM / GEDZIP / URL), fetch once so re-rooting animates smoothly in place
    if (ctx.init.sourceInfo.isEager && loadedFullEagerDataset && currentGraph) {
      dataChanged = false;
    } else if (ctx.init.sourceInfo.isEager || !rootPersonId) {
      const all = await ctx.getAll({ signal });
      setCurrentData(all.data);
      if (ctx.init.sourceInfo.isEager) {
        loadedFullEagerDataset = true;
      }
      dataChanged = true;
    } else {
      const r = await ctx.getDescendants(
        { personId: rootPersonId, generations: descGens },
        { signal },
      );
      // Merge into cumulative data so previously rendered nodes glide into their new positions
      const merged = mergeSimpleData(currentData, r.data);
      dataChanged = hasSimpleDataChanged(currentData, merged) || !currentGraph;
      setCurrentData(merged);
    }

    const resolvedRootId = rootPersonId ?? currentData.individuals[0]?.id ?? null;

    if (dataChanged || !currentGraph) {
      currentGraph = createModelGraph(simpleDataToTopolaModel(currentData, locale));
      return { graphChanged: true, resolvedRootId };
    }
    return { graphChanged: false, resolvedRootId };
  }

  return {
    getData: () => currentData,
    getGraph: () => currentGraph,
    hasPerson: (id) => Boolean(id && peopleById.has(id)),
    getPerson: (id) => (id ? peopleById.get(id) : undefined),
    rebuildGraph,
    fetchData,
  };
}
