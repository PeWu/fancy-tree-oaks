/**
 * Entry point for the `fancy-tree-oaks` OAKS v1 visualization plugin.
 *
 * Wires the OAKS plugin lifecycle to Topola's decorative botanical descendant chart,
 * delegating localization/settings, viewport pan/zoom, data loading,
 * and standalone exports to focused modules.
 */

import type {
  ExportFormat,
  InitPayload,
  OaksPluginCallbacks,
  OaksPluginContext,
  SettingsValues,
  ThemeMode,
} from '@oaksjs/plugin';
import {
  autoMountPlugin,
  createRenderController,
  formatPersonDisplayName,
  isCancelledError,
  mergeSettings,
} from '@oaksjs/plugin/helpers';
import {
  createChart,
  type Chart,
  type ChartConfig,
  type ClickInfo,
  type LayoutResult,
  type StyleScheme,
} from 'topola/core';
import type { ModelGraph } from 'topola/model';
import {
  DARK_CIRCLE_THEME,
  DARK_FANCY_THEME,
  DARK_GENERATION_PALETTE,
  DARK_SEX_PALETTE,
  createCircleNodePlugin,
  createFancyConfig,
  generationScheme,
  sexScheme,
  type FancyTheme,
} from 'topola/presets';
import { createDataStore } from './data.js';
import { exportChart } from './export.js';
import { buildSettingsSchema, clampDescendantGenerations, DEFAULT_SETTINGS, tr } from './i18n.js';
import { createViewport } from './viewport.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Creates an isolated set of OAKS v1 plugin lifecycle callbacks for Fancy Tree. */
export function createFancyTreePluginCallbacks(): OaksPluginCallbacks<'simple'> {
  const viewport = createViewport();
  const dataStore = createDataStore();
  const renderController = createRenderController();

  let ctxRef: OaksPluginContext<'simple'> | null = null;
  let locale = 'en';
  let theme: ThemeMode = 'light';
  /** Root person currently rendered in the chart (only updated once data is loaded). */
  let renderedRootId: string | null = null;
  /** Root person currently being fetched asynchronously, or `null` when idle. */
  let pendingRootId: string | null = null;
  let selectedPersonId: string | null = null;
  let settings: SettingsValues = { ...DEFAULT_SETTINGS };

  /** Keeps generation-based color bands stable when re-rooting to a descendant in another generation. */
  let baseGeneration = 0;
  /** Maps person IDs from the latest layout to their rendered generation for consistent re-rooting. */
  let nodeGenerations = new Map<string, number>();
  /** Tracks whether a recoverable query error is currently displayed. */
  let hasLoadError = false;

  let chartInstance: Chart<FancyTheme> | null = null;
  /** Signals `onLayout` whether to recenter/fit the camera after the next Topola layout pass. */
  let shouldResetPositionOnLayout = true;

  /** Shows a localized in-pane notice over the last valid chart, or an empty-state error if none exists. */
  function showLoadError() {
    hasLoadError = true;
    viewport.resetNoticeDismissed();
    const s = tr(locale);
    if (chartInstance) {
      viewport.setNotice(s.loadError, s.dismiss, { tone: 'error' });
    } else {
      viewport.renderEmpty(locale, s.loadError);
    }
    syncToolbar();
  }

  /** Clears any active recoverable query error banner. */
  function clearLoadError() {
    if (hasLoadError) {
      hasLoadError = false;
      viewport.setNotice(null);
    }
  }

  /** Updates the floating toolbar and bottom-left selection pill. */
  function syncToolbar() {
    const activeRootId = pendingRootId ?? renderedRootId;
    const showResetRoot = Boolean(selectedPersonId && selectedPersonId !== activeRootId);
    const selectedIndi = dataStore.getPerson(selectedPersonId);
    const selectedName = selectedIndi
      ? formatPersonDisplayName(selectedIndi, tr(locale).unknownPerson)
      : selectedPersonId
        ? tr(locale).selectedPerson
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

  /** Builds the active color and selection `StyleScheme` array for Topola. */
  function buildSchemes(
    graph: ModelGraph,
    activeTheme: ThemeMode = theme,
    includeSelection = true,
  ): StyleScheme[] {
    const colorSchemeName = String(settings.colorScheme ?? 'generation');
    const isDark = activeTheme === 'dark';

    const colorSchemes: StyleScheme[] =
      colorSchemeName === 'sex'
        ? [sexScheme(graph, isDark ? DARK_SEX_PALETTE : undefined)]
        : colorSchemeName === 'none'
          ? []
          : [generationScheme(isDark ? DARK_GENERATION_PALETTE : undefined)];

    if (!includeSelection) {
      return colorSchemes;
    }

    const selectionScheme: StyleScheme = {
      id: 'oaks-selection',
      classifyPerson: ({ personId }) =>
        personId === selectedPersonId ? 'oaks-selected' : undefined,
    };

    return [...colorSchemes, selectionScheme];
  }

  /** Builds a Topola Fancy Tree `ChartConfig` from the active settings, color scheme, theme, and callbacks. */
  function buildChartConfig(
    graph: ModelGraph,
    options?: {
      themeOverride?: ThemeMode;
      interactive?: boolean;
      onLayoutOverride?: (layout: LayoutResult, info: { animated: boolean }) => void;
    },
  ): ChartConfig<FancyTheme> {
    const activeTheme = options?.themeOverride ?? theme;
    const interactive = options?.interactive ?? true;
    const descGens = clampDescendantGenerations(settings.descendantGenerations);
    const schemes = buildSchemes(graph, activeTheme, interactive);

    const nodePlugin = createCircleNodePlugin<FancyTheme>({
      model: graph,
      unnamedLabel: tr(locale).unknownPerson,
      label: (person) => {
        const first = person?.firstName?.trim() ?? '';
        if (first) return first.split(/\s+/)[0] ?? first;
        const last = person?.lastName?.trim() ?? '';
        if (last) return last.split(/\s+/)[0] ?? last;
        return tr(locale).unknownPerson;
      },
    });

    /** Handles person card clicks: single click selects; double-click or Enter re-roots or recenters the tree. */
    const onPersonClick = (info: ClickInfo) => {
      const isActivate = info.trigger
        ? info.trigger === 'dblclick' || info.trigger === 'keyboard'
        : info.event.detail >= 2 || info.event.detail === 0;
      const currentRootId = pendingRootId ?? renderedRootId;
      selectedPersonId = info.id;
      ctxRef?.selectPerson(info.id);
      if (isActivate && info.id !== currentRootId) {
        const targetRootId = info.id;
        const targetBaseGen = info.generation;
        if (ctxRef?.init.sourceInfo.isEager && chartInstance) {
          renderedRootId = targetRootId;
          pendingRootId = null;
          baseGeneration = targetBaseGen;
          clearLoadError();
          ctxRef.setRootPerson(targetRootId);
          renderController.cancel();
          viewport.resetZoomFlag();
          shouldResetPositionOnLayout = true;
          chartInstance.update({ startIndi: renderedRootId, baseGeneration }, { animate: true });
        } else if (ctxRef) {
          const activeCtx = ctxRef;
          pendingRootId = targetRootId;
          activeCtx.setRootPerson(targetRootId);
          void renderController
            .run(async (token) => {
              const { graphChanged, resolvedRootId } = await dataStore.fetchData(activeCtx, {
                rootPersonId: targetRootId,
                settings,
                locale,
                signal: token.signal,
              });
              if (!token.isCurrent()) return false;
              renderedRootId = resolvedRootId;
              pendingRootId = null;
              baseGeneration = targetBaseGen;
              clearLoadError();
              drawChart({ animate: true, rebuildConfig: graphChanged, resetPosition: true });
              return true;
            })
            .then((completed) => {
              if (!completed && pendingRootId === targetRootId) {
                pendingRootId = null;
              }
            })
            .catch((err) => {
              if (pendingRootId === targetRootId) {
                pendingRootId = null;
              }
              if (!isCancelledError(err)) {
                showLoadError();
              }
            });
        }
      } else if (isActivate && info.id === currentRootId) {
        if (chartInstance && renderedRootId) {
          const activeGraph = dataStore.getGraph();
          if (activeGraph) {
            chartInstance.patchConfig({ schemes: buildSchemes(activeGraph) });
          }
        }
        viewport.resetZoomFlag();
        viewport.fitToViewport({ animate: true });
      } else if (chartInstance && renderedRootId) {
        const activeGraph = dataStore.getGraph();
        if (activeGraph) {
          chartInstance.patchConfig({ schemes: buildSchemes(activeGraph) });
        }
      }
      syncToolbar();
    };

    /** Records the latest laid-out chart dimensions and fits the whole tree to the viewport when requested. */
    const onLayout = (layout: LayoutResult, info: { animated: boolean }) => {
      nodeGenerations = new Map();
      for (const node of layout.nodes) {
        if (node.indiId) nodeGenerations.set(node.indiId, node.generation);
        if (node.spouseId) nodeGenerations.set(node.spouseId, node.generation);
      }
      viewport.setChartSize(layout.size);
      if (shouldResetPositionOnLayout) {
        shouldResetPositionOnLayout = false;
        viewport.fitToViewport({ animate: info.animated });
      }
    };

    const chartTheme: Partial<FancyTheme> | undefined =
      activeTheme === 'dark' ? { ...DARK_FANCY_THEME, ...DARK_CIRCLE_THEME } : undefined;

    return createFancyConfig({
      model: graph,
      nodePlugin,
      schemes,
      ...(chartTheme ? { theme: chartTheme } : {}),
      maxNodes: 20_000,
      animate: interactive,
      expanders: false,
      keyboard: interactive,
      maxDescendantGenerations: descGens,
      personLabel: ({ personId }) =>
        formatPersonDisplayName(dataStore.getPerson(personId), tr(locale).unknownPerson),
      ...(interactive ? { onPersonClick } : {}),
      onLayout: options?.onLayoutOverride ?? onLayout,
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
      !renderedRootId ||
      !dataStore.hasPerson(renderedRootId) ||
      dataStore.getData().individuals.length === 0 ||
      !graph
    ) {
      chartInstance?.dispose();
      chartInstance = null;
      nodeGenerations = new Map();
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
      startIndi: renderedRootId,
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

  /** Renders a light-paper SVG off-screen when exporting from dark mode so printed/exported charts stay legible. */
  async function exportWithPaperTheme(
    format: ExportFormat,
    options?: Parameters<NonNullable<OaksPluginCallbacks<'simple'>['onExport']>>[1],
  ) {
    const graph = dataStore.getGraph();
    if (theme === 'dark' && chartInstance && renderedRootId && graph) {
      const exportSvg = document.createElementNS(SVG_NS, 'svg');
      let exportSize: [number, number] = viewport.getChartSize();
      const lightConfig = buildChartConfig(graph, {
        themeOverride: 'light',
        interactive: false,
        onLayoutOverride: (layout) => {
          exportSize = layout.size;
        },
      });
      const exportChartInstance = createChart({
        svg: exportSvg,
        config: lightConfig,
        scopeId: 'fancy-tree-oaks-export',
      });
      try {
        exportChartInstance.update(
          { startIndi: renderedRootId, baseGeneration },
          { animate: false },
        );
        return await exportChart(format, exportSvg, exportSize, locale, options);
      } finally {
        exportChartInstance.dispose();
      }
    }
    return exportChart(format, viewport.getSvg(), viewport.getChartSize(), locale, options);
  }

  return {
    /** Initializes plugin state from the host shell, loads initial data, and renders the first chart. */
    async onInit(init: InitPayload, ctx) {
      ctxRef = ctx;
      locale = init.locale;
      theme = init.theme;
      renderedRootId = null;
      pendingRootId = init.rootPersonId;
      selectedPersonId = init.selectedPersonId;
      baseGeneration = 0;
      nodeGenerations = new Map();
      hasLoadError = false;
      settings = mergeSettings(DEFAULT_SETTINGS, init.settings);
      viewport.setTheme(init.theme);
      viewport.ensureMounted();
      viewport.resetNoticeDismissed();
      try {
        const completed = await renderController.run(async (token) => {
          const { resolvedRootId } = await dataStore.fetchData(ctx, {
            rootPersonId: init.rootPersonId,
            settings,
            locale,
            signal: token.signal,
          });
          if (!token.isCurrent()) return false;
          renderedRootId = resolvedRootId;
          pendingRootId = null;
          clearLoadError();
          drawChart({ animate: false, rebuildConfig: true, resetPosition: true });
          return true;
        });
        if (!completed && pendingRootId === init.rootPersonId) {
          pendingRootId = null;
        }
      } catch (err) {
        if (pendingRootId === init.rootPersonId) {
          pendingRootId = null;
        }
        if (!isCancelledError(err)) {
          showLoadError();
        }
      }
      return {
        settingsSchema: buildSettingsSchema(locale),
        supportedExports: ['svg', 'png', 'pdf', 'print-html'] satisfies ExportFormat[],
      };
    },
    /** Re-roots the chart when the host shell changes the root person externally. */
    async onRootPersonChange(personId, ctx) {
      // Skip echo notifications when re-rooting was already initiated locally via `onPersonClick`
      if (personId === pendingRootId) return;
      if (personId === renderedRootId && pendingRootId === null && chartInstance) return;
      const targetBaseGen = personId ? (nodeGenerations.get(personId) ?? 0) : 0;
      pendingRootId = personId;
      try {
        const completed = await renderController.run(async (token) => {
          const { graphChanged, resolvedRootId } = await dataStore.fetchData(ctx, {
            rootPersonId: personId,
            settings,
            locale,
            signal: token.signal,
          });
          if (!token.isCurrent()) return false;
          renderedRootId = resolvedRootId;
          pendingRootId = null;
          baseGeneration = targetBaseGen;
          clearLoadError();
          drawChart({ animate: true, rebuildConfig: graphChanged, resetPosition: true });
          return true;
        });
        if (!completed && pendingRootId === personId) {
          pendingRootId = null;
        }
      } catch (err) {
        if (pendingRootId === personId) {
          pendingRootId = null;
        }
        if (!isCancelledError(err)) {
          showLoadError();
        }
      }
    },
    /** Syncs local selection state, card highlight, and the selection pill when the host shell selects a person. */
    onSelectedPersonChange(personId) {
      if (personId === selectedPersonId) {
        return;
      }
      selectedPersonId = personId;
      if (chartInstance && renderedRootId && dataStore.hasPerson(renderedRootId)) {
        const graph = dataStore.getGraph();
        if (graph) {
          chartInstance.patchConfig({ schemes: buildSchemes(graph) });
        }
      }
      syncToolbar();
    },
    /** Applies light/dark theme tokens and refreshes Topola dark presets when the host shell switches themes. */
    onThemeChange(nextTheme) {
      theme = nextTheme;
      viewport.setTheme(nextTheme);
      if (chartInstance && renderedRootId) {
        drawChart({ animate: false, rebuildConfig: true, resetPosition: false });
      }
    },
    /** Applies updated chart settings, fetches any newly required generations, and re-renders. */
    async onSettingsChange(nextSettings, ctx) {
      settings = mergeSettings(DEFAULT_SETTINGS, nextSettings);
      const targetRootId = pendingRootId ?? renderedRootId;
      pendingRootId = targetRootId;
      try {
        const completed = await renderController.run(async (token) => {
          const { resolvedRootId } = await dataStore.fetchData(ctx, {
            rootPersonId: targetRootId,
            settings,
            locale,
            signal: token.signal,
          });
          if (!token.isCurrent()) return false;
          renderedRootId = resolvedRootId;
          pendingRootId = null;
          clearLoadError();
          drawChart({ animate: true, rebuildConfig: true, resetPosition: true });
          return true;
        });
        if (!completed && pendingRootId === targetRootId) {
          pendingRootId = null;
        }
      } catch (err) {
        if (pendingRootId === targetRootId) {
          pendingRootId = null;
        }
        if (!isCancelledError(err)) {
          showLoadError();
        }
      }
    },
    /** Updates the active locale, pushes a localized settings schema to the shell, and redraws labels. */
    onLocaleChange(nextLocale, ctx) {
      locale = nextLocale;
      ctx.setSettingsSchema(buildSettingsSchema(locale));
      dataStore.rebuildGraph(locale);
      if (hasLoadError && !chartInstance) {
        viewport.renderEmpty(locale, tr(locale).loadError);
        syncToolbar();
        return;
      }
      drawChart({ animate: false, rebuildConfig: true, resetPosition: false });
      if (hasLoadError && chartInstance) {
        const s = tr(locale);
        viewport.setNotice(s.loadError, s.dismiss, { tone: 'error' });
      }
    },
    /** Exports the current chart view as standalone SVG, PNG, PDF, or printable HTML. */
    async onExport(format, options) {
      return exportWithPaperTheme(format, options);
    },
    onDestroy() {
      renderController.cancel();
      chartInstance?.dispose();
      chartInstance = null;
      nodeGenerations = new Map();
      renderedRootId = null;
      pendingRootId = null;
      selectedPersonId = null;
      hasLoadError = false;
      viewport.destroy();
      ctxRef = null;
    },
  };
}

// ---------------------------------------------------------------------------
// OAKS v1 Plugin Lifecycle Registration
// ---------------------------------------------------------------------------

autoMountPlugin(createFancyTreePluginCallbacks);
