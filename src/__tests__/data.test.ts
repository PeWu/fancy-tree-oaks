import type { OaksPluginContext, SimpleData, SimpleIndividual } from '@oaksjs/plugin';
import { describe, expect, it, vi } from 'vitest';
import { createDataStore } from '../data.js';

function makeIndi(
  id: string,
  full: string,
  extra: Partial<SimpleIndividual> = {},
): SimpleIndividual {
  return {
    id,
    name: { full, given: full },
    sex: 'U',
    famc: [],
    fams: [],
    mediaIds: [],
    ...extra,
  };
}

function makeMockCtx(options: {
  isEager: boolean;
  getAllData?: SimpleData;
  getDescendantsImpl?: OaksPluginContext<'simple'>['getDescendants'];
}): {
  ctx: OaksPluginContext<'simple'>;
  getAll: ReturnType<typeof vi.fn>;
  getDescendants: ReturnType<typeof vi.fn>;
} {
  const getAll = vi.fn(async () => ({
    format: 'simple' as const,
    data: options.getAllData ?? { individuals: [], families: [] },
    complete: true,
  }));
  const getDescendants = vi.fn(
    options.getDescendantsImpl ??
      (async () => ({
        format: 'simple' as const,
        data: { individuals: [], families: [] },
        complete: false,
      })),
  );

  const ctx = {
    init: {
      protocolVersion: '1',
      locale: 'en',
      theme: 'light',
      rootPersonId: null,
      selectedPersonId: null,
      settings: {},
      sourceInfo: {
        format: 'simple',
        isEager: options.isEager,
        hasMedia: false,
      },
    },
    getAll,
    getDescendants,
  } as unknown as OaksPluginContext<'simple'>;

  return { ctx, getAll, getDescendants };
}

describe('createDataStore', () => {
  it('fetches eager sources once and forwards AbortSignal', async () => {
    const store = createDataStore();
    const { ctx, getAll } = makeMockCtx({
      isEager: true,
      getAllData: {
        individuals: [makeIndi('I1', 'Alice'), makeIndi('I2', 'Bob')],
        families: [],
      },
    });
    const controller = new AbortController();

    const first = await store.fetchData(ctx, {
      rootPersonId: 'I1',
      settings: { descendantGenerations: 4 },
      signal: controller.signal,
    });
    expect(first).toEqual({ graphChanged: true, resolvedRootId: 'I1' });
    expect(getAll).toHaveBeenCalledTimes(1);
    expect(getAll).toHaveBeenCalledWith({ signal: controller.signal });
    expect(store.hasPerson('I1')).toBe(true);
    expect(store.getPerson('I1')?.name.full).toBe('Alice');
    expect(store.hasPerson('I_MISSING')).toBe(false);
    expect(store.getPerson('I_MISSING')).toBeUndefined();
    expect(store.getPerson(null)).toBeUndefined();

    // rebuildGraph refreshes the Topola ModelGraph for a new locale
    const prevGraph = store.getGraph();
    const rebuilt = store.rebuildGraph('pl');
    expect(rebuilt).not.toBeNull();
    expect(rebuilt).not.toBe(prevGraph);

    // Second fetch on eager source reuses cached graph without re-fetching
    const second = await store.fetchData(ctx, {
      rootPersonId: 'I2',
      settings: { descendantGenerations: 4 },
    });
    expect(second).toEqual({ graphChanged: false, resolvedRootId: 'I2' });
    expect(getAll).toHaveBeenCalledTimes(1);
  });

  it('merges lazy descendants cumulatively and detects in-place record updates', async () => {
    const store = createDataStore();
    const responses: SimpleData[] = [
      {
        individuals: [
          makeIndi('I1', 'Alice', { fams: ['F1'] }),
          makeIndi('I2', 'Bob', { famc: ['F1'] }),
        ],
        families: [{ id: 'F1', wife: 'I1', children: ['I2'] }],
      },
      // Exact duplicate response -> graphChanged should be false
      {
        individuals: [
          makeIndi('I1', 'Alice', { fams: ['F1'] }),
          makeIndi('I2', 'Bob', { famc: ['F1'] }),
        ],
        families: [{ id: 'F1', wife: 'I1', children: ['I2'] }],
      },
      // Same count (2 indis, 1 fam) but Bob gained a fams reference -> graphChanged must be true
      {
        individuals: [makeIndi('I2', 'Bob', { famc: ['F1'], fams: ['F2'] })],
        families: [],
      },
    ];
    let call = 0;
    const { ctx, getDescendants } = makeMockCtx({
      isEager: false,
      getDescendantsImpl: async () => ({
        format: 'simple',
        data: responses[call++],
        complete: false,
      }),
    });

    const r1 = await store.fetchData(ctx, {
      rootPersonId: 'I1',
      settings: { descendantGenerations: 3 },
    });
    expect(r1).toEqual({ graphChanged: true, resolvedRootId: 'I1' });
    expect(getDescendants).toHaveBeenCalledWith(
      { personId: 'I1', generations: 3 },
      { signal: undefined },
    );

    const r2 = await store.fetchData(ctx, {
      rootPersonId: 'I1',
      settings: { descendantGenerations: 3 },
    });
    expect(r2).toEqual({ graphChanged: false, resolvedRootId: 'I1' });

    const r3 = await store.fetchData(ctx, {
      rootPersonId: 'I2',
      settings: { descendantGenerations: 3 },
    });
    expect(r3).toEqual({ graphChanged: true, resolvedRootId: 'I2' });
    expect(store.getData().individuals.find((i) => i.id === 'I2')?.fams).toEqual(['F2']);
  });

  it('handles missing root cleanly via hasPerson', async () => {
    const store = createDataStore();
    const { ctx } = makeMockCtx({
      isEager: true,
      getAllData: {
        individuals: [makeIndi('I1', 'Alice')],
        families: [],
      },
    });

    const result = await store.fetchData(ctx, {
      rootPersonId: 'I_UNKNOWN',
      settings: { descendantGenerations: 4 },
    });
    expect(result.resolvedRootId).toBe('I_UNKNOWN');
    expect(store.hasPerson(result.resolvedRootId)).toBe(false);
  });

  it('returns empty data without calling getAll when lazy source has rootPersonId: null', async () => {
    const store = createDataStore();
    const { ctx, getAll, getDescendants } = makeMockCtx({
      isEager: false,
      getAllData: { individuals: [makeIndi('I1', 'Alice')], families: [] },
    });

    const empty = await store.fetchData(ctx, {
      rootPersonId: null,
      settings: { descendantGenerations: 4 },
    });
    expect(empty.resolvedRootId).toBeNull();
    expect(store.hasPerson(empty.resolvedRootId)).toBe(false);
    expect(getAll).not.toHaveBeenCalled();
    expect(getDescendants).not.toHaveBeenCalled();
  });

  it('clamps descendantGenerations to [1, 8] with fallback 4 for lazy queries', async () => {
    const store = createDataStore();
    const { ctx, getDescendants } = makeMockCtx({ isEager: false });

    await store.fetchData(ctx, { rootPersonId: 'I1', settings: { descendantGenerations: 20 } });
    expect(getDescendants).toHaveBeenLastCalledWith(
      { personId: 'I1', generations: 8 },
      { signal: undefined },
    );

    await store.fetchData(ctx, { rootPersonId: 'I1', settings: { descendantGenerations: 0 } });
    expect(getDescendants).toHaveBeenLastCalledWith(
      { personId: 'I1', generations: 1 },
      { signal: undefined },
    );

    await store.fetchData(ctx, {
      rootPersonId: 'I1',
      settings: { descendantGenerations: Number.NaN },
    });
    expect(getDescendants).toHaveBeenLastCalledWith(
      { personId: 'I1', generations: 4 },
      { signal: undefined },
    );
  });
});
