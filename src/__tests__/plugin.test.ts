import { createMockPluginHost } from '@oaksjs/devtools/test-harness';
import {
  createPlugin,
  type ExportFormat,
  type SimpleData,
  type SimpleIndividual,
} from '@oaksjs/plugin';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
    document.body.innerHTML = '<div id="app"></div>';
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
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

      await host.setLocale('pl-PL');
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
});
