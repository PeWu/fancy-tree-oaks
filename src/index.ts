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
  DARK_BOTANICAL_THEME,
  DARK_CIRCLE_THEME,
  DARK_FANCY_THEME,
  DARK_GENERATION_PALETTE,
  DARK_SEX_PALETTE,
  createBotanicalConfig,
  createCircleNodePlugin,
  createFancyConfig,
  generationScheme,
  sexScheme,
  type BotanicalTheme,
  type FancyTheme,
} from 'topola/presets';
import { createDataStore } from './data.js';
import { exportChart } from './export.js';
import {
  buildSettingsSchema,
  clampDescendantGenerations,
  DEFAULT_SETTINGS,
  normalizeTreeStyle,
  tr,
  type TreeStyle,
} from './i18n.js';
import { createViewport } from './viewport.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Returns `true` when `next` differs from `prev` solely in `colorScheme`. */
function isColorSchemeOnlyChange(prev: SettingsValues, next: SettingsValues): boolean {
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (key !== 'colorScheme' && prev[key] !== next[key]) {
      return false;
    }
  }
  return prev.colorScheme !== next.colorScheme;
}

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
  // Keep navigation intent after failures while the last successful chart remains visible.
  let requestedRootId: string | null = null;
  let loading = false;
  let requestedSettings: SettingsValues = { ...DEFAULT_SETTINGS };
  let layoutLimited = false;
  let selectedPersonId: string | null = null;
  let settings: SettingsValues = { ...DEFAULT_SETTINGS };

  /** Keeps generation-based color bands stable when re-rooting to a descendant in another generation. */
  let baseGeneration = 0;
  /** Maps person IDs from the latest layout to their rendered generation for consistent re-rooting. */
  let nodeGenerations = new Map<string, number>();
  /** Tracks whether a recoverable query error is currently displayed. */
  let hasLoadError = false;

  let chartInstance: Chart<FancyTheme> | Chart<BotanicalTheme> | null = null;
  let renderedTreeStyle: TreeStyle | null = null;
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
    const activeRootId = requestedRootId;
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

  interface ChartConfigBuildOptions {
    themeOverride?: ThemeMode;
    interactive?: boolean;
    onLayoutOverride?: (layout: LayoutResult, info: { animated: boolean }) => void;
  }

  /** Handles person card clicks: single click selects; double-click or Enter re-roots or recenters the tree. */
  function handlePersonClick(info: ClickInfo) {
    const isActivate = info.trigger
      ? info.trigger === 'dblclick' || info.trigger === 'keyboard'
      : info.event.detail >= 2 || info.event.detail === 0;
    const currentRootId = requestedRootId;
    selectedPersonId = info.id;
    ctxRef?.selectPerson(info.id);
    if (isActivate && (info.id !== currentRootId || hasLoadError)) {
      if (ctxRef) {
        void loadChart(ctxRef, info.id, 'navigate', info.generation);
        ctxRef.setRootPerson(info.id);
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
  }

  /** Records the latest laid-out chart dimensions and fits the whole tree to the viewport when requested. */
  function handleLayout(layout: LayoutResult, info: { animated: boolean }) {
    nodeGenerations = new Map();
    for (const node of layout.nodes) {
      if (node.indiId) nodeGenerations.set(node.indiId, node.generation);
      if (node.spouseId) nodeGenerations.set(node.spouseId, node.generation);
    }
    updateNotice(
      layout.problems?.some((problem) => problem.code === 'NODE_LIMIT_REACHED') ?? false,
    );
    viewport.setChartSize(layout.size);
    if (shouldResetPositionOnLayout) {
      shouldResetPositionOnLayout = false;
      viewport.fitToViewport({ animate: info.animated });
    }
  }

  /** Builds a Topola classic Fancy Tree `ChartConfig` from active settings, theme, and callbacks. */
  function buildClassicChartConfig(
    graph: ModelGraph,
    options?: ChartConfigBuildOptions,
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
      ...(interactive ? { onPersonClick: handlePersonClick } : {}),
      onLayout: options?.onLayoutOverride ?? handleLayout,
    });
  }

  /** Builds a Topola Botanical Tree `ChartConfig` from active settings, theme, and callbacks. */
  function buildBotanicalChartConfig(
    graph: ModelGraph,
    options?: ChartConfigBuildOptions,
  ): ChartConfig<BotanicalTheme> {
    const activeTheme = options?.themeOverride ?? theme;
    const interactive = options?.interactive ?? true;
    const descGens = clampDescendantGenerations(settings.descendantGenerations);
    const schemes = buildSchemes(graph, activeTheme, interactive);

    return createBotanicalConfig({
      model: graph,
      unnamedLabel: tr(locale).unknownPerson,
      schemes,
      ...(activeTheme === 'dark' ? { theme: DARK_BOTANICAL_THEME } : {}),
      maxNodes: 20_000,
      animate: interactive,
      expanders: false,
      keyboard: interactive,
      maxDescendantGenerations: descGens,
      personLabel: ({ personId }) =>
        formatPersonDisplayName(dataStore.getPerson(personId), tr(locale).unknownPerson),
      ...(interactive ? { onPersonClick: handlePersonClick } : {}),
      onLayout: options?.onLayoutOverride ?? handleLayout,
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
      renderedTreeStyle = null;
      nodeGenerations = new Map();
      updateNotice(false);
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

    const activeTreeStyle = normalizeTreeStyle(settings.treeStyle);
    const styleChanged = chartInstance !== null && renderedTreeStyle !== activeTreeStyle;
    if (styleChanged) {
      chartInstance?.dispose();
      chartInstance = null;
      renderedTreeStyle = null;
    }
    const animate = styleChanged ? false : options.animate;

    if (activeTreeStyle === 'botanical') {
      if (!chartInstance) {
        const config = buildBotanicalChartConfig(graph);
        chartInstance = createChart({ svg: svgEl, config, scopeId: 'fancy-tree-oaks' });
        renderedTreeStyle = 'botanical';
        chartInstance.update(viewState, { animate });
      } else if (options.rebuildConfig) {
        const config = buildBotanicalChartConfig(graph);
        (chartInstance as Chart<BotanicalTheme>).setConfig(config, viewState, { animate });
      } else {
        chartInstance.update(viewState, { animate });
      }
    } else if (!chartInstance) {
      const config = buildClassicChartConfig(graph);
      chartInstance = createChart({ svg: svgEl, config, scopeId: 'fancy-tree-oaks' });
      renderedTreeStyle = 'classic';
      chartInstance.update(viewState, { animate });
    } else if (options.rebuildConfig) {
      const config = buildClassicChartConfig(graph);
      (chartInstance as Chart<FancyTheme>).setConfig(config, viewState, { animate });
    } else {
      chartInstance.update(viewState, { animate });
    }

    syncToolbar();
  }

  /** Always render committed state off-screen, never an intermediate animation frame. */
  async function exportWithPaperTheme(
    format: ExportFormat,
    options?: Parameters<NonNullable<OaksPluginCallbacks<'simple'>['onExport']>>[1],
  ) {
    const graph = dataStore.getGraph();
    if (!chartInstance || !renderedRootId || !graph) throw new Error(tr(locale).notReady);
    const exportLocale = locale;
    let limited = false;
    const exportSvg = document.createElementNS(SVG_NS, 'svg');
    let exportSize: [number, number] = viewport.getChartSize();
    const exportBuildOptions: ChartConfigBuildOptions = {
      themeOverride: 'light',
      interactive: false,
      onLayoutOverride: (layout) => {
        exportSize = layout.size;
        limited =
          layout.problems?.some((problem) => problem.code === 'NODE_LIMIT_REACHED') ?? false;
      },
    };
    const activeTreeStyle = normalizeTreeStyle(settings.treeStyle);
    const exportChartInstance =
      activeTreeStyle === 'botanical'
        ? createChart({
            svg: exportSvg,
            config: buildBotanicalChartConfig(graph, exportBuildOptions),
            scopeId: 'fancy-tree-oaks-export',
          })
        : createChart({
            svg: exportSvg,
            config: buildClassicChartConfig(graph, exportBuildOptions),
            scopeId: 'fancy-tree-oaks-export',
          });
    try {
      const result = exportChartInstance.update(
        { startIndi: renderedRootId, baseGeneration },
        { animate: false },
      );
      await result.finished;
      if (limited) {
        const warning = document.createElementNS(SVG_NS, 'text');
        warning.setAttribute('x', '8');
        warning.setAttribute('y', String(exportSize[1] + 20));
        warning.setAttribute('font-size', '14');
        warning.setAttribute('fill', '#713f12');
        warning.textContent = tr(exportLocale).chartLimit;
        exportSvg.append(warning);
        exportSize = [Math.max(800, exportSize[0]), exportSize[1] + 32];
      }
      return await exportChart(format, exportSvg, exportSize, exportLocale, options);
    } finally {
      exportChartInstance.dispose();
    }
  }

  function updateNotice(limited: boolean) {
    if (hasLoadError) return;
    if (limited !== layoutLimited) viewport.resetNoticeDismissed();
    layoutLimited = limited;
    const s = tr(locale);
    const message = [limited && s.chartLimit, !dataStore.isComplete() && s.partialNotice]
      .filter(Boolean)
      .join(' ');
    viewport.setNotice(message || null, s.dismiss, { tone: limited ? 'warn' : 'info' });
  }

  // Topola maps both activation keys to one keyboard click. Route Space through
  // its single-click path instead, without changing Enter or expander behavior.
  function selectOnSpace(event: KeyboardEvent) {
    if (event.key !== ' ' || !(event.target instanceof Element)) return;
    const person = event.target.closest('.person-region');
    if (!person) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) person.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  }

  async function loadChart(
    ctx: OaksPluginContext<'simple'>,
    rootPersonId: string | null,
    reason: 'init' | 'navigate' | 'settings',
    generation = rootPersonId ? (nodeGenerations.get(rootPersonId) ?? 0) : 0,
  ) {
    const token = renderController.begin();
    requestedRootId = rootPersonId;
    loading = true;
    const queryLocale = locale;
    try {
      if (!chartInstance) viewport.renderEmpty(locale, tr(locale).loading);
      syncToolbar();
      const { graphChanged, resolvedRootId } = await dataStore.fetchData(ctx, {
        rootPersonId,
        settings: requestedSettings,
        locale,
        signal: token.signal,
      });
      if (!token.isCurrent()) return;
      if (queryLocale !== locale) dataStore.rebuildGraph(locale);
      const rebuildConfig =
        graphChanged || settings !== requestedSettings || queryLocale !== locale;
      settings = requestedSettings;
      renderedRootId = requestedRootId = resolvedRootId;
      baseGeneration = generation;
      if (hasLoadError) viewport.resetNoticeDismissed();
      clearLoadError();
      drawChart({ animate: reason !== 'init', rebuildConfig, resetPosition: true });
    } catch (err) {
      if (token.isCurrent() && !isCancelledError(err)) showLoadError();
    } finally {
      if (token.isCurrent()) loading = false;
    }
  }

  return {
    /** Initializes plugin state from the host shell, loads initial data, and renders the first chart. */
    async onInit(init: InitPayload, ctx) {
      ctxRef = ctx;
      locale = init.locale;
      theme = init.theme;
      renderedRootId = null;
      layoutLimited = false;
      selectedPersonId = init.selectedPersonId;
      baseGeneration = 0;
      nodeGenerations = new Map();
      hasLoadError = false;
      requestedSettings = mergeSettings(DEFAULT_SETTINGS, init.settings);
      viewport.setTheme(init.theme);
      viewport.ensureMounted();
      viewport.resetNoticeDismissed();
      viewport.getSvg()?.addEventListener('keydown', selectOnSpace, true);
      void loadChart(ctx, init.rootPersonId, 'init');
      return {
        settingsSchema: buildSettingsSchema(locale),
        supportedExports: ['svg', 'png', 'pdf', 'print-html'] satisfies ExportFormat[],
      };
    },
    /** Re-roots the chart when the host shell changes the root person externally. */
    async onRootPersonChange(personId, ctx) {
      if (personId === requestedRootId && (loading || (!hasLoadError && chartInstance))) return;
      void loadChart(ctx, personId, 'navigate');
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
      const prevSettings = requestedSettings;
      const merged = mergeSettings(DEFAULT_SETTINGS, nextSettings);
      requestedSettings = merged;
      if (isColorSchemeOnlyChange(prevSettings, merged)) {
        if (loading) return;
        const graph = dataStore.getGraph();
        if (
          !hasLoadError &&
          chartInstance &&
          renderedRootId &&
          requestedRootId === renderedRootId &&
          dataStore.hasPerson(renderedRootId) &&
          graph
        ) {
          settings = merged;
          chartInstance.patchConfig({ schemes: buildSchemes(graph) });
          return;
        }
      }
      void loadChart(ctx, requestedRootId, 'settings');
    },
    /** Updates the active locale, pushes a localized settings schema to the shell, and redraws labels. */
    onLocaleChange(nextLocale, ctx) {
      locale = nextLocale;
      ctx.setSettingsSchema(buildSettingsSchema(locale));
      if (loading && !chartInstance) {
        viewport.renderEmpty(locale, tr(locale).loading);
        syncToolbar();
        return;
      }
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
      renderedTreeStyle = null;
      nodeGenerations = new Map();
      renderedRootId = null;
      requestedRootId = null;
      loading = false;
      selectedPersonId = null;
      hasLoadError = false;
      viewport.getSvg()?.removeEventListener('keydown', selectOnSpace, true);
      viewport.destroy();
      ctxRef = null;
    },
  };
}

// ---------------------------------------------------------------------------
// OAKS v1 Plugin Lifecycle Registration
// ---------------------------------------------------------------------------

autoMountPlugin(createFancyTreePluginCallbacks);
