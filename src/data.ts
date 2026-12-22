/**
 * Manages OAKS `SimpleData` loading (eager full fetch vs. lazy descendant merging)
 * and Topola `ModelGraph` caching.
 */

import type {
  OaksPluginContext,
  SettingsValues,
  SimpleData,
  SimpleDate,
  SimpleDateParts,
  SimpleEvent,
  SimpleFamily,
  SimpleIndividual,
  SimpleName,
} from '@oaksjs/plugin';
import { isPartialSubgraph, mergeSimpleData } from '@oaksjs/plugin/helpers';
import { createModelGraph, type ModelGraph } from 'topola/model';
import { clampDescendantGenerations } from './i18n.js';
import { simpleDataToTopolaModel } from './topola-adapter.js';

export interface QueryParams {
  rootPersonId: string | null;
  settings: SettingsValues;
  locale?: string;
  signal?: AbortSignal;
}

export interface DataStore {
  isComplete(): boolean;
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

function stringArraysEqual(
  a: readonly string[] | undefined,
  b: readonly string[] | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function datePartsEqual(a: SimpleDateParts | undefined, b: SimpleDateParts | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

function datesEqual(a: SimpleDate | undefined, b: SimpleDate | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.year === b.year &&
    a.month === b.month &&
    a.day === b.day &&
    a.qualifier === b.qualifier &&
    a.raw === b.raw &&
    datePartsEqual(a.end, b.end)
  );
}

function eventsEqual(a: SimpleEvent | undefined, b: SimpleEvent | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.type === b.type &&
    a.place === b.place &&
    a.description === b.description &&
    datesEqual(a.date, b.date)
  );
}

function namesEqual(a: SimpleName, b: SimpleName): boolean {
  return (
    a.full === b.full &&
    a.given === b.given &&
    a.surname === b.surname &&
    a.prefix === b.prefix &&
    a.suffix === b.suffix
  );
}

function alternateNamesEqual(
  a: readonly SimpleName[] | undefined,
  b: readonly SimpleName[] | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!namesEqual(a[i]!, b[i]!)) return false;
  }
  return true;
}

function individualsEqual(a: SimpleIndividual, b: SimpleIndividual): boolean {
  if (a === b) return true;
  return (
    a.id === b.id &&
    a.sex === b.sex &&
    a.primaryMediaId === b.primaryMediaId &&
    namesEqual(a.name, b.name) &&
    alternateNamesEqual(a.alternateNames, b.alternateNames) &&
    stringArraysEqual(a.famc, b.famc) &&
    stringArraysEqual(a.fams, b.fams) &&
    stringArraysEqual(a.mediaIds, b.mediaIds) &&
    stringArraysEqual(a.occupations, b.occupations) &&
    stringArraysEqual(a.titles, b.titles) &&
    stringArraysEqual(a.notes, b.notes) &&
    eventsEqual(a.birth, b.birth) &&
    eventsEqual(a.death, b.death)
  );
}

function familiesEqual(a: SimpleFamily, b: SimpleFamily): boolean {
  if (a === b) return true;
  return (
    a.id === b.id &&
    a.husb === b.husb &&
    a.wife === b.wife &&
    stringArraysEqual(a.children, b.children) &&
    eventsEqual(a.marriage, b.marriage) &&
    eventsEqual(a.divorce, b.divorce)
  );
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
    if (!prevInd || !individualsEqual(prevInd, ind)) {
      return true;
    }
  }

  const prevFams = new Map(prev.families.map((f) => [f.id, f]));
  for (const fam of next.families) {
    const prevFam = prevFams.get(fam.id);
    if (!prevFam || !familiesEqual(prevFam, fam)) {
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
  let datasetComplete = true;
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
    const descGens = clampDescendantGenerations(settings.descendantGenerations);

    let dataChanged = false;
    // On eager sources (GEDCOM / GEDZIP / URL), fetch once so re-rooting animates smoothly in place
    if (ctx.init.sourceInfo.isEager && loadedFullEagerDataset && currentGraph) {
      dataChanged = false;
    } else if (ctx.init.sourceInfo.isEager) {
      const all = await ctx.getAll({ signal });
      signal?.throwIfAborted();
      datasetComplete = !isPartialSubgraph(all, ctx.init.sourceInfo);
      setCurrentData(all.data);
      loadedFullEagerDataset = true;
      dataChanged = true;
    } else if (!rootPersonId) {
      // Never call getAll() on lazy/remote sources when no root person is selected
      dataChanged =
        currentData.individuals.length > 0 ||
        currentData.families.length > 0 ||
        currentGraph !== null;
      setCurrentData({ individuals: [], families: [] });
      currentGraph = null;
      datasetComplete = true;
      return { graphChanged: dataChanged, resolvedRootId: null };
    } else {
      const r = await ctx.getDescendants(
        { personId: rootPersonId, generations: descGens },
        { signal },
      );
      signal?.throwIfAborted();
      datasetComplete = !isPartialSubgraph(r, ctx.init.sourceInfo);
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
    isComplete: () => datasetComplete,
    getData: () => currentData,
    getGraph: () => currentGraph,
    hasPerson: (id) => Boolean(id && peopleById.has(id)),
    getPerson: (id) => (id ? peopleById.get(id) : undefined),
    rebuildGraph,
    fetchData,
  };
}
