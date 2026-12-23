import { createMockPluginHost } from '@oaksjs/devtools/test-harness';
import {
  createPlugin,
  type ExportFormat,
  type SimpleData,
  type SimpleIndividual,
} from '@oaksjs/plugin';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFancyTreePluginCallbacks } from '../index.js';

function makeIndi(
  id: string,
  full: string,
  extra: Partial<SimpleIndividual> = {},
): SimpleIndividual {
  return {
    id,
    name: { full, given: full.split(' ')[0], surname: full.split(' ')[1] },
    sex: 'U',
    famc: [],
    fams: [],
    mediaIds: [],
    ...extra,
  };
}

const SAMPLE_DATA: SimpleData = {
  individuals: [
    makeIndi('I1', 'Alice Smith', { sex: 'F', fams: ['F1'] }),
    makeIndi('I2', 'Bob Smith', { sex: 'M', famc: ['F1'] }),
  ],
  families: [{ id: 'F1', wife: 'I1', children: ['I2'] }],
};

describe('Fancy Tree plugin protocol & lifecycle', () => {
  beforeEach(() => {
    // jsdom lacks SVGTransformList. D3 reads this when an animation starts.
    Object.defineProperty(SVGElement.prototype, 'transform', {
      configurable: true,
      value: { baseVal: { consolidate: () => null } },
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    document.body.innerHTML = '<div id="app"></div>';
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(SVGElement.prototype, 'transform');
    document.body.innerHTML = '';
  });

  it('handles onInit, mounts region SVG, and returns schema & supported exports', async () => {
    const host = createMockPluginHost({
      defaultData: SAMPLE_DATA,
      sourceInfo: { isEager: true },
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });

    try {
      await host.waitForBooted();
      const ready = await host.init({
        rootPersonId: 'I1',
        selectedPersonId: 'I1',
        locale: 'en',
        theme: 'light',
      });
      await host.flush();

      expect(ready.supportedExports).toEqual(['svg', 'png', 'pdf', 'print-html']);
      expect(ready.settingsSchema.sections[0]?.title).toBe('Fancy Tree options');
      expect(document.documentElement.dataset.theme).toBe('light');

      const svg = document.getElementById('fancy-tree-chart');
      expect(svg).not.toBeNull();
      expect(svg?.getAttribute('role')).toBe('region');
      expect(svg?.getAttribute('aria-label')).toBe('Fancy Tree');
      expect(host.fatalErrors).toEqual([]);
    } finally {
      plugin.destroy();
      host.close();
    }
  });

  it('handles onRootPersonChange and onSelectedPersonChange', async () => {
    const host = createMockPluginHost({
      defaultData: SAMPLE_DATA,
      sourceInfo: { isEager: false },
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });

    try {
      await host.waitForBooted();
      await host.init({ rootPersonId: 'I1', selectedPersonId: 'I1' });
      await host.flush();

      await host.setSelectedPerson('I2');
      const pill = document.querySelector('.oaks-selection-pill') as HTMLElement | null;
      expect(pill).not.toBeNull();
      expect(pill?.hidden).toBe(false);
      expect(pill?.textContent).toContain('Bob Smith');

      const pillBtn = pill?.querySelector('.oaks-pill-btn') as HTMLButtonElement | null;
      pillBtn?.click();
      await host.flush();
      expect(host.rootRequests).toEqual(['I2']);

      await host.setRootPerson('I2');
      const descQueries = host.queries.filter((q) => q.method === 'getDescendants');
      expect(descQueries.some((q) => (q.params as { personId: string }).personId === 'I2')).toBe(
        true,
      );
      expect(host.fatalErrors).toEqual([]);
    } finally {
      plugin.destroy();
      host.close();
    }
  });

  it('resets omitted settings to defaults on onSettingsChange', async () => {
    const host = createMockPluginHost({
      defaultData: SAMPLE_DATA,
      sourceInfo: { isEager: false },
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });

    try {
      await host.waitForBooted();
      await host.init({
        rootPersonId: 'I1',
        settings: { descendantGenerations: 7, colorScheme: 'sex' },
      });
      await host.flush();

      const initialQuery = host.queries.find((q) => q.method === 'getDescendants');
      expect((initialQuery?.params as { generations: number }).generations).toBe(7);

      // Omitting descendantGenerations must restore DEFAULT_SETTINGS (4)
      await host.setSettings({ colorScheme: 'none' });
      const descQueries = host.queries.filter((q) => q.method === 'getDescendants');
      const lastQuery = descQueries[descQueries.length - 1];
      expect((lastQuery?.params as { generations: number }).generations).toBe(4);
    } finally {
      plugin.destroy();
      host.close();
    }
  });

  it('pushes localized settings schema on onLocaleChange and updates theme on onThemeChange', async () => {
    const host = createMockPluginHost({
      defaultData: SAMPLE_DATA,
      sourceInfo: { isEager: true },
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });

    try {
      await host.waitForBooted();
      await host.init({ rootPersonId: 'I1', locale: 'en', theme: 'light' });
      await host.flush();

      await host.setLocale('pl-PL');
      await host.flush();
      expect(host.settingsSchemas.length).toBe(1);
      expect(host.settingsSchemas[0]?.sections[0]?.title).toBe('Opcje ozdobnego drzewa');
      expect(document.getElementById('fancy-tree-chart')?.getAttribute('aria-label')).toBe(
        'Ozdobne drzewo',
      );

      await host.setTheme('dark');
      expect(document.documentElement.dataset.theme).toBe('dark');
    } finally {
      plugin.destroy();
      host.close();
    }
  });

  it('swallows OaksProtocolError(CANCELLED) without reporting fatalError', async () => {
    let callCount = 0;
    const host = createMockPluginHost({
      sourceInfo: { isEager: false },
      onGetDescendants: async () => {
        callCount += 1;
        if (callCount === 2) {
          throw {
            code: 'CANCELLED',
            message: 'Request superseded',
            retryable: false,
          };
        }
        return { format: 'simple', data: SAMPLE_DATA, complete: false };
      },
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });

    try {
      await host.waitForBooted();
      await host.init({ rootPersonId: 'I1' });
      await host.flush();
      await host.setRootPerson('I2');
      expect(host.fatalErrors).toEqual([]);
    } finally {
      plugin.destroy();
      host.close();
    }
  });

  it('rejects unsupported export formats and supports svg/print-html exports', async () => {
    const host = createMockPluginHost({
      defaultData: SAMPLE_DATA,
      sourceInfo: { isEager: true },
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });

    try {
      await host.waitForBooted();
      await host.init({ rootPersonId: 'I1' });
      await host.flush();

      const svgRes = await host.exportChart('svg');
      expect(svgRes.mimeType).toBe('image/svg+xml');
      expect(svgRes.filename).toBe('fancy-tree.svg');

      await expect(host.exportChart('webp' as ExportFormat)).rejects.toThrow(
        'Unsupported export format: webp',
      );
    } finally {
      plugin.destroy();
      host.close();
    }
  });

  it('renders empty state for empty dataset / rootPersonId: null and cleans up #app on onDestroy', async () => {
    const host = createMockPluginHost({
      defaultData: { individuals: [], families: [] },
      sourceInfo: { isEager: true },
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });

    try {
      await host.waitForBooted();
      await host.init({ rootPersonId: null, selectedPersonId: null });
      await host.flush();

      const emptyEl = document.querySelector('.oaks-empty') as HTMLElement | null;
      expect(emptyEl).not.toBeNull();
      expect(emptyEl?.hidden).toBe(false);
      expect(emptyEl?.textContent).toBe('No people to display.');
      expect(host.fatalErrors).toEqual([]);

      plugin.destroy();
      const app = document.getElementById('app');
      expect(app?.children.length).toBe(0);
    } finally {
      host.close();
    }
  });

  it('recovers from non-CANCELLED query errors in onInit and updates error copy on onLocaleChange', async () => {
    const host = createMockPluginHost({
      sourceInfo: { isEager: false },
      onGetDescendants: async () => {
        throw new Error('Network unreachable');
      },
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });

    try {
      await host.waitForBooted();
      const ready = await host.init({ rootPersonId: 'I1', locale: 'en' });
      await host.flush();
      expect(ready.supportedExports).toEqual(['svg', 'png', 'pdf', 'print-html']);
      expect(host.fatalErrors).toEqual([]);

      const emptyEl = document.querySelector('.oaks-empty') as HTMLElement | null;
      expect(emptyEl?.hidden).toBe(false);
      expect(emptyEl?.textContent).toBe('Could not load family tree data.');

      await host.setLocale('pl-PL');
      expect(emptyEl?.textContent).toBe('Nie udało się wczytać danych drzewa.');
      expect(host.fatalErrors).toEqual([]);
    } finally {
      plugin.destroy();
      host.close();
    }
  });

  it('preserves the last valid chart and shows a localized notice on non-CANCELLED errors in onRootPersonChange and onSettingsChange', async () => {
    let failNext = false;
    const host = createMockPluginHost({
      sourceInfo: { isEager: false },
      onGetDescendants: async () => {
        if (failNext) {
          throw new Error('Temporary server error');
        }
        return { format: 'simple', data: SAMPLE_DATA, complete: false };
      },
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });

    try {
      await host.waitForBooted();
      await host.init({ rootPersonId: 'I1', selectedPersonId: 'I1', locale: 'en' });
      await host.flush();

      const svg = document.getElementById('fancy-tree-chart');
      expect(svg?.querySelectorAll('.person-region').length).toBeGreaterThan(0);

      // Fail onRootPersonChange: chart stays rendered, notice is shown, no fatalError
      failNext = true;
      await host.setRootPerson('I2');
      expect(host.fatalErrors).toEqual([]);
      expect(svg?.querySelectorAll('.person-region').length).toBeGreaterThan(0);
      const notice = document.querySelector('.oaks-notice') as HTMLElement | null;
      expect(notice?.hidden).toBe(false);
      expect(notice?.textContent).toContain('Could not load family tree data.');

      // Switching locale re-localizes the notice banner
      await host.setLocale('PL');
      expect(notice?.textContent).toContain('Nie udało się wczytać danych drzewa.');

      // A successful retry restores the partial-source notice, not the old root.
      failNext = false;
      await host.setSettings({ colorScheme: 'sex', descendantGenerations: 3 });
      expect(notice?.textContent).toContain('Wczytano tylko część');
      expect(host.queries.at(-1)?.params).toMatchObject({ personId: 'I2' });
      expect(
        document.querySelector('.person-region.is-root[aria-label]')?.getAttribute('aria-label'),
      ).toContain('Bob');
      expect(host.fatalErrors).toEqual([]);
    } finally {
      plugin.destroy();
      host.close();
    }
  });

  it('announces full person names via personLabel and renders surname-only circles cleanly', async () => {
    const dataWithSurnameOnly: SimpleData = {
      individuals: [
        makeIndi('I1', 'Alice Smith', { sex: 'F', fams: ['F1'] }),
        {
          id: 'I2',
          name: { full: 'Kowalski', surname: 'Kowalski' },
          sex: 'M',
          famc: ['F1'],
          fams: [],
          mediaIds: [],
        },
      ],
      families: [{ id: 'F1', wife: 'I1', children: ['I2'] }],
    };
    const host = createMockPluginHost({
      defaultData: dataWithSurnameOnly,
      sourceInfo: { isEager: true },
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });

    try {
      await host.waitForBooted();
      await host.init({ rootPersonId: 'I1', selectedPersonId: 'I1', locale: 'en' });
      await host.flush();

      const regions = Array.from(document.querySelectorAll('#fancy-tree-chart .person-region'));
      const ariaLabels = regions.map((r) => r.getAttribute('aria-label'));
      expect(ariaLabels).toContain('Alice Smith');
      expect(ariaLabels).toContain('Kowalski');

      const texts = regions.map((r) => r.textContent?.trim());
      expect(texts).toContain('Alice');
      expect(texts).toContain('Kowalski');

      // Selection change uses patchConfig fast path and updates oaks-selected class
      await host.setSelectedPerson('I2');
      const selected = document.querySelectorAll('#fancy-tree-chart .person-region.oaks-selected');
      expect(selected.length).toBe(1);
      expect(selected[0]?.getAttribute('aria-label')).toBe('Kowalski');
    } finally {
      plugin.destroy();
      host.close();
    }
  });

  it('applies dark theme presets, exports with light-paper theme, and shows localized off-graph selection pill', async () => {
    const host = createMockPluginHost({
      defaultData: SAMPLE_DATA,
      sourceInfo: { isEager: false },
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });

    try {
      await host.waitForBooted();
      await host.init({ rootPersonId: 'I1', selectedPersonId: 'I1', locale: 'en', theme: 'dark' });
      await host.flush();

      const svg = document.getElementById('fancy-tree-chart');
      expect(svg?.innerHTML).toContain('#0f172a');

      // Off-graph selection shows localized fallback pill instead of hiding it or showing raw ID
      await host.setSelectedPerson('I_OFF_GRAPH');
      const pill = document.querySelector('.oaks-selection-pill') as HTMLElement | null;
      expect(pill?.hidden).toBe(false);
      expect(pill?.textContent).toContain('Selected person');
      expect(pill?.textContent).not.toContain('I_OFF_GRAPH');

      // Dark-mode SVG export renders with light-paper sky/circle colors
      const svgRes = await host.exportChart('svg');
      expect(svgRes.mimeType).toBe('image/svg+xml');
      expect(String(svgRes.data)).toContain('#ccffff');
      expect(String(svgRes.data)).not.toContain('oaks-selected');
    } finally {
      plugin.destroy();
      host.close();
    }
  });

  it('returns ready before a delayed query, blocks empty export, and supersedes the first root', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const host = createMockPluginHost({
      sourceInfo: { isEager: false },
      defaultData: SAMPLE_DATA,
      onGetDescendants: async ({ personId }) => {
        if (personId === 'I1') await gate;
        return { format: 'simple', data: SAMPLE_DATA, complete: true };
      },
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });
    try {
      await host.init({ rootPersonId: 'I1' });
      expect(document.querySelector('.oaks-empty')?.textContent).toContain('Loading');
      await expect(host.exportChart('svg')).rejects.toThrow('No chart');
      await host.setLocale('pl');
      expect(document.querySelector('.oaks-empty')?.textContent).toContain('Wczytywanie');
      await host.setRootPerson('I2');
      release();
      await host.flush();
      expect(host.cancelledRequestIds.length).toBeGreaterThan(0);
      expect((await host.exportChart('svg')).mimeType).toBe('image/svg+xml');
      await host.setRootPerson(null);
      expect(document.querySelector('.person-region')).toBeNull();
      expect(document.querySelector('.oaks-empty')?.textContent).toContain('Brak osób');
      await host.setRootPerson('I1');
      await vi.waitFor(() =>
        expect(document.querySelector('.person-region.is-root[aria-label]')).not.toBeNull(),
      );
      expect(
        host.queries.filter((q) => q.method === 'getDescendants').map((q) => q.params),
      ).toMatchObject(['I1', 'I2', 'I1'].map((personId) => ({ personId })));
      expect(host.queries.some((q) => q.method === 'getAll')).toBe(false);
      expect(host.fatalErrors).toEqual([]);
    } finally {
      release();
      plugin.destroy();
      host.close();
    }
  });
  it('selects with Space and roots with Enter; exports the final person set during a transition', async () => {
    const host = createMockPluginHost({ defaultData: SAMPLE_DATA });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });
    try {
      await host.init({ rootPersonId: 'I1' });
      await host.flush();
      const person = document.querySelector('.person-region:not(.is-root)')!;
      person.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      await host.flush();
      expect(host.selectedPeople).toEqual(['I2']);
      expect(host.rootRequests).toEqual([]);
      person.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await host.flush();
      expect(host.rootRequests).toEqual(['I2']);
      const exported = await host.exportChart('svg');
      expect(exported.data).toContain('Bob');
      expect(exported.data).not.toContain('Alice');
    } finally {
      plugin.destroy();
      host.close();
    }
  });
  it('refreshes scoped truncation independently of unchanged records', async () => {
    let truncated = true;
    const host = createMockPluginHost({
      sourceInfo: { isEager: false },
      onGetDescendants: async () => ({
        format: 'simple',
        data: SAMPLE_DATA,
        complete: false,
        scope: { truncated },
      }),
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });
    try {
      await host.init({ rootPersonId: 'I1' });
      await host.flush();
      const notice = document.querySelector<HTMLElement>('.oaks-notice')!;
      expect(notice.textContent).toContain('Only part');
      await host.setLocale('pl');
      expect(notice.textContent).toContain('Wczytano tylko część');
      truncated = false;
      await host.setSettings({});
      expect(notice.hidden).toBe(true);
    } finally {
      plugin.destroy();
      host.close();
    }
  });

  it('switches between classic and botanical tree styles, supports dark mode, selection, and paper SVG export', async () => {
    const host = createMockPluginHost({
      defaultData: SAMPLE_DATA,
      sourceInfo: { isEager: true },
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });
    try {
      await host.waitForBooted();
      await host.init({
        rootPersonId: 'I1',
        selectedPersonId: 'I1',
        locale: 'en',
        theme: 'light',
        settings: { treeStyle: 'botanical' },
      });
      await host.flush();

      const svg = document.getElementById('fancy-tree-chart')!;
      expect(svg.querySelector('.botanical-trunk')).not.toBeNull();
      expect(svg.querySelector('.person-region')).not.toBeNull();

      // Selection highlight & dark theme on Botanical preset
      await host.setSelectedPerson('I2');
      await host.setTheme('dark');
      await host.flush();
      expect(svg.querySelector('.person-region.oaks-selected > .selection-ring')).not.toBeNull();
      expect(svg.textContent).toContain('#141413');

      // Export renders Botanical tree in light paper theme
      const exported = await host.exportChart('svg');
      expect(exported.mimeType).toBe('image/svg+xml');
      expect(String(exported.data)).toContain('botanical-trunk');
      expect(String(exported.data)).not.toContain('#141413');

      // Switching back to classic replaces the botanical layers cleanly
      await host.setSettings({ treeStyle: 'classic' });
      await host.flush();
      expect(svg.querySelector('.botanical-trunk')).toBeNull();
      expect(svg.querySelector('.person-region')).not.toBeNull();
      expect(host.fatalErrors).toEqual([]);
    } finally {
      plugin.destroy();
      host.close();
    }
  });

  it('patches schemes in place on colorScheme-only changes without resetting zoom or re-fetching', async () => {
    const host = createMockPluginHost({
      sourceInfo: { isEager: false },
      defaultData: SAMPLE_DATA,
    });
    const plugin = createPlugin(createFancyTreePluginCallbacks(), { port: host.port });
    try {
      await host.waitForBooted();
      await host.init({ rootPersonId: 'I1', selectedPersonId: 'I2', locale: 'en' });
      await host.flush();

      const svg = document.getElementById('fancy-tree-chart') as unknown as SVGSVGElement;
      expect(svg.querySelector('.person-region.gen-0')).not.toBeNull();
      expect(svg.querySelector('.person-region.oaks-selected')).not.toBeNull();

      const initialTransform = svg.style.transform;
      const zoomInBtn = document.querySelector<HTMLButtonElement>('button[aria-label="Zoom in"]');
      expect(zoomInBtn).not.toBeNull();
      zoomInBtn!.click();
      const zoomedTransform = svg.style.transform;
      expect(zoomedTransform).not.toBe(initialTransform);

      const queriesBefore = host.queries.length;

      await host.setSettings({ colorScheme: 'sex' });
      await host.flush();

      expect(svg.querySelector('.person-region.gen-0')).toBeNull();
      expect(svg.querySelector('.person-region.female')).not.toBeNull();
      expect(svg.querySelector('.person-region.male')).not.toBeNull();
      expect(svg.querySelector('.person-region.oaks-selected')).not.toBeNull();
      expect(host.queries.length).toBe(queriesBefore);
      expect(svg.style.transform).toBe(zoomedTransform);

      await host.setSettings({ colorScheme: 'none' });
      await host.flush();

      expect(svg.querySelector('.person-region.female')).toBeNull();
      expect(svg.querySelector('.person-region.oaks-selected')).not.toBeNull();
      expect(host.queries.length).toBe(queriesBefore);
      expect(svg.style.transform).toBe(zoomedTransform);

      // Verify Botanical style preserves zoom on colorScheme-only changes too
      await host.setSettings({ treeStyle: 'botanical', colorScheme: 'generation' });
      await host.flush();
      zoomInBtn!.click();
      const botanicalZoomed = svg.style.transform;
      const botanicalQueriesBefore = host.queries.length;

      await host.setSettings({ treeStyle: 'botanical', colorScheme: 'sex' });
      await host.flush();

      expect(svg.querySelector('.person-region.female')).not.toBeNull();
      expect(host.queries.length).toBe(botanicalQueriesBefore);
      expect(svg.style.transform).toBe(botanicalZoomed);
    } finally {
      plugin.destroy();
      host.close();
    }
  });
});
