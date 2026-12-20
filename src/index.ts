/**
 * Entry point for the `fancy-tree-oaks` OAKS v1 visualization plugin.
 *
 * Wires the OAKS plugin lifecycle to Topola's decorative botanical descendant chart,
 * delegating localization/settings, viewport pan/zoom, data loading,
 * and standalone exports to focused modules.
 */

import {
  createPlugin,
  type ExportFormat,
  type InitPayload,
  type OaksPluginCallbacks,
  type OaksPluginContext,
  type SettingsValues,
} from '@oaksjs/plugin';
import { createRenderController, isCancelledError, mergeSettings } from '@oaksjs/plugin/helpers';
import {
  createChart,
  type Chart,
  type ChartConfig,
  type ClickInfo,
  type LayoutResult,
  type StyleScheme,
} from 'topola/core';
import type { ModelGraph } from 'topola/model';
import { createFancyConfig, generationScheme, sexScheme, type FancyTheme } from 'topola/presets';
import { createDataStore } from './data.js';
import { exportChart } from './export.js';
import { buildSettingsSchema, DEFAULT_SETTINGS, tr } from './i18n.js';
import { createViewport } from './viewport.js';

/** Creates an isolated set of OAKS v1 plugin lifecycle callbacks for Fancy Tree. */
export function createFancyTreePluginCallbacks(): OaksPluginCallbacks<'simple'> {
  const viewport = createViewport();
  const dataStore = createDataStore();
  const renderController = createRenderController();

  let ctxRef: OaksPluginContext<'simple'> | null = null;
  let locale = 'en';
  let rootPersonId: string | null = null;
  let selectedPersonId: string | null = null;
  let settings: SettingsValues = { ...DEFAULT_SETTINGS };

  /** Keeps generation-based color bands stable when re-rooting to a descendant in another generation. */
  let baseGeneration = 0;

  let chartInstance: Chart<FancyTheme> | null = null;
  /** Signals `onLayout` whether to recenter/fit the camera after the next Topola layout pass. */
  let shouldResetPositionOnLayout = true;

  /** Updates the floating toolbar and bottom-left selection pill. */
  function syncToolbar() {
    const showResetRoot = Boolean(
      selectedPersonId &&
      selectedPersonId !== rootPersonId &&
      dataStore.hasPerson(selectedPersonId),
    );
    const selectedIndi = dataStore.getPerson(selectedPersonId);
    const selectedName = selectedIndi
      ? selectedIndi.name.full?.trim() || tr(locale).unknownPerson
      : null;
    viewport.renderChrome({
      locale,
      selectedName,
      showResetRoot,
      onResetRoot: () => {
        if (selectedPersonId) ctxRef?.setRootPerson(selectedPersonId);
      },
    });
  }

  /** Builds a Topola Fancy Tree `ChartConfig` from the active settings, color scheme, and callbacks. */
  function buildChartConfig(graph: ModelGraph): ChartConfig<FancyTheme> {
    const colorSchemeName = String(settings.colorScheme ?? 'generation');
    const descGens = Number(settings.descendantGenerations ?? 4);

    const selectionScheme: StyleScheme = {
      id: 'oaks-selection',
      classifyPerson: ({ personId }) =>
        personId === selectedPersonId ? 'oaks-selected' : undefined,
    };

    const schemes: StyleScheme[] = [
      ...(colorSchemeName === 'sex'
        ? [sexScheme(graph)]
        : colorSchemeName === 'none'
          ? []
          : [generationScheme()]),
      selectionScheme,
    ];

    /** Handles person card clicks: single click selects; double-click or Enter re-roots the tree on that descendant. */
    const onPersonClick = (info: ClickInfo) => {
      const isActivate = info.event.detail >= 2 || info.event.detail === 0;
      selectedPersonId = info.id;
      ctxRef?.selectPerson(info.id);
      if (isActivate && info.id !== rootPersonId) {
        rootPersonId = info.id;
        baseGeneration = info.generation;
        ctxRef?.setRootPerson(info.id);
        if (ctxRef?.init.sourceInfo.isEager && chartInstance) {
          renderController.cancel();
          shouldResetPositionOnLayout = true;
          chartInstance.update({ startIndi: rootPersonId, baseGeneration }, { animate: true });
        } else if (ctxRef) {
          const activeCtx = ctxRef;
          const targetRootId = rootPersonId;
          void renderController
            .run(async (token) => {
              const { graphChanged, resolvedRootId } = await dataStore.fetchData(activeCtx, {
                rootPersonId: targetRootId,
                settings,
                locale,
                signal: token.signal,
              });
              if (!token.isCurrent()) return;
              rootPersonId = resolvedRootId;
              drawChart({ animate: true, rebuildConfig: graphChanged, resetPosition: true });
            })
            .catch((err) => {
              if (!isCancelledError(err)) {
                activeCtx.reportFatalError(
                  err instanceof Error ? err.message : String(err),
                  err instanceof Error ? err.stack : undefined,
                );
              }
            });
        }
      } else if (chartInstance && rootPersonId) {
        shouldResetPositionOnLayout = false;
        chartInstance.update({ startIndi: rootPersonId, baseGeneration }, { animate: false });
      }
      syncToolbar();
    };

    /** Records the latest laid-out chart dimensions and fits the whole tree to the viewport when requested. */
    const onLayout = (layout: LayoutResult, info: { animated: boolean }) => {
      viewport.setChartSize(layout.size);
      if (shouldResetPositionOnLayout) {
        shouldResetPositionOnLayout = false;
        viewport.fitToViewport({ animate: info.animated });
      }
    };

    return createFancyConfig({
      model: graph,
      schemes,
      animate: true,
      expanders: false,
      keyboard: true,
      maxDescendantGenerations: descGens,
      onPersonClick,
      onLayout,
    });
  }

  /** Creates or updates the Topola chart instance and syncs the toolbar. */
  function drawChart(options: {
    animate: boolean;
    rebuildConfig: boolean;
    resetPosition: boolean;
  }) {
    viewport.ensureMounted();
    const svgEl = viewport.getSvg();
    if (!svgEl) return;

    const graph = dataStore.getGraph();
    if (
      !rootPersonId ||
      !dataStore.hasPerson(rootPersonId) ||
      dataStore.getData().individuals.length === 0 ||
      !graph
    ) {
      chartInstance?.dispose();
      chartInstance = null;
      viewport.renderEmpty(locale);
      syncToolbar();
      return;
    }

    viewport.clearEmpty();
    if (options.resetPosition) {
      viewport.resetZoomFlag();
    }
    shouldResetPositionOnLayout = options.resetPosition;
    const viewState = {
      startIndi: rootPersonId,
      baseGeneration,
    };

    if (!chartInstance) {
      const config = buildChartConfig(graph);
      chartInstance = createChart({ svg: svgEl, config, scopeId: 'fancy-tree-oaks' });
      chartInstance.update(viewState, { animate: options.animate });
    } else if (options.rebuildConfig) {
      const config = buildChartConfig(graph);
      chartInstance.setConfig(config, viewState, { animate: options.animate });
    } else {
      chartInstance.update(viewState, { animate: options.animate });
    }

    syncToolbar();
  }

  return {
    /** Initializes plugin state from the host shell, loads initial data, and renders the first chart. */
    async onInit(init: InitPayload, ctx) {
      ctxRef = ctx;
      locale = init.locale;
      rootPersonId = init.rootPersonId;
      selectedPersonId = init.selectedPersonId;
      baseGeneration = 0;
      settings = mergeSettings(DEFAULT_SETTINGS, init.settings);
      viewport.setTheme(init.theme);
      viewport.ensureMounted();
      await renderController.run(async (token) => {
        const { resolvedRootId } = await dataStore.fetchData(ctx, {
          rootPersonId,
          settings,
          locale,
          signal: token.signal,
        });
        if (!token.isCurrent()) return;
        rootPersonId = resolvedRootId;
        drawChart({ animate: false, rebuildConfig: true, resetPosition: true });
      });
      return {
        settingsSchema: buildSettingsSchema(locale),
        supportedExports: ['svg', 'png', 'pdf', 'print-html'] satisfies ExportFormat[],
      };
    },
    /** Re-roots the chart when the host shell changes the root person externally. */
    async onRootPersonChange(personId, ctx) {
      // Skip echo notifications when re-rooting was already initiated locally via `onPersonClick`
      if (personId === rootPersonId && chartInstance) return;
      rootPersonId = personId;
      baseGeneration = 0;
      await renderController.run(async (token) => {
        const { graphChanged, resolvedRootId } = await dataStore.fetchData(ctx, {
          rootPersonId: personId,
          settings,
          locale,
          signal: token.signal,
        });
        if (!token.isCurrent()) return;
        rootPersonId = resolvedRootId;
        drawChart({ animate: true, rebuildConfig: graphChanged, resetPosition: true });
      });
    },
    /** Syncs local selection state, card highlight, and the selection pill when the host shell selects a person. */
    onSelectedPersonChange(personId) {
      selectedPersonId = personId;
      if (chartInstance && rootPersonId && dataStore.hasPerson(rootPersonId)) {
        shouldResetPositionOnLayout = false;
        chartInstance.update({ startIndi: rootPersonId, baseGeneration }, { animate: false });
      }
      syncToolbar();
    },
    /** Applies light/dark theme tokens when the host shell switches themes. */
    onThemeChange(theme) {
      viewport.setTheme(theme);
    },
    /** Applies updated chart settings, fetches any newly required generations, and re-renders. */
    async onSettingsChange(nextSettings, ctx) {
      settings = mergeSettings(DEFAULT_SETTINGS, nextSettings);
      await renderController.run(async (token) => {
        const { resolvedRootId } = await dataStore.fetchData(ctx, {
          rootPersonId,
          settings,
          locale,
          signal: token.signal,
        });
        if (!token.isCurrent()) return;
        rootPersonId = resolvedRootId;
        drawChart({ animate: true, rebuildConfig: true, resetPosition: true });
      });
    },
    /** Updates the active locale, pushes a localized settings schema to the shell, and redraws labels. */
    onLocaleChange(nextLocale, ctx) {
      locale = nextLocale;
      ctx.setSettingsSchema(buildSettingsSchema(locale));
      dataStore.rebuildGraph(locale);
      drawChart({ animate: false, rebuildConfig: true, resetPosition: false });
    },
    /** Exports the current chart view as standalone SVG, PNG, PDF, or printable HTML. */
    async onExport(format, options) {
      return exportChart(format, viewport.getSvg(), viewport.getChartSize(), locale, options);
    },
    onDestroy() {
      renderController.cancel();
      chartInstance?.dispose();
      chartInstance = null;
      viewport.destroy();
      ctxRef = null;
    },
  };
}

// ---------------------------------------------------------------------------
// OAKS v1 Plugin Lifecycle Registration
// ---------------------------------------------------------------------------

const isVitest = Boolean(
  (globalThis as { process?: { env?: { VITEST?: string } } }).process?.env?.VITEST,
);
if (typeof window !== 'undefined' && !isVitest) {
  createPlugin(createFancyTreePluginCallbacks());
}
