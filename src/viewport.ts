/**
 * Manages the plugin's viewport DOM, SVG element, pointer-drag panning,
 * cursor-anchored wheel zoom, ResizeObserver auto-fit, bottom-left selection pill,
 * and bottom-right floating toolbar via `@oaksjs/plugin/helpers`'s `createSvgViewport`.
 */

import type { ThemeMode } from '@oaksjs/plugin';
import { createSvgViewport, type NoticeBannerShowOptions } from '@oaksjs/plugin/helpers';
import { ANIMATION_FADE_MS, ANIMATION_MOVE_MS } from 'topola/core';
import { tr } from './i18n.js';

export interface SelectionPillState {
  locale: string;
  selectedName: string | null;
  showResetRoot: boolean;
  onResetRoot: () => void;
}

export interface ChartViewport {
  /** Ensures the DOM shell (`viewport`, `svg`, `toolbar`, `pill`, `empty`) is mounted into `#app`. */
  ensureMounted(): void;
  /** Applies the active light/dark theme tokens to the document. */
  setTheme(theme: ThemeMode): void;
  /** Returns the chart `<svg>` element once mounted. */
  getSvg(): SVGSVGElement | null;
  /** Updates the cached chart dimensions reported by Topola's `onLayout`. */
  setChartSize(size: [number, number]): void;
  /** Returns the latest chart dimensions `[width, height]`. */
  getChartSize(): [number, number];
  /** Resets the user-zoomed flag so the next resize or layout auto-fits the viewport. */
  resetZoomFlag(): void;
  /** Fits the full chart bounding box within the viewport. */
  fitToViewport(options?: { animate?: boolean }): void;
  /** Shows the centered empty-state overlay (with an optional custom message). */
  renderEmpty(locale: string, message?: string): void;
  /** Hides the empty-state overlay when a chart is rendered. */
  clearEmpty(): void;
  /** Shows or hides a dismissible top-left status notice banner. */
  setNotice(message: string | null, dismissLabel?: string, options?: NoticeBannerShowOptions): void;
  /** Resets the user-dismissed state of the notice banner so new errors display. */
  resetNoticeDismissed(): void;
  /** Updates the bottom-right zoom/fit toolbar labels and bottom-left selection pill. */
  renderChrome(state: SelectionPillState): void;
  /** Cleans up observers, global listeners, and `#app` children on plugin teardown. */
  destroy(): void;
}

const FANCY_EXTRA_CSS = `#fancy-tree-chart .person-region.oaks-selected > .selection-ring {
  stroke: var(--oaks-selection, #0f172a);
  stroke-width: 4px;
  filter: var(--oaks-selection-shadow, drop-shadow(0 0 4px rgba(15, 23, 42, 0.48)));
}
[data-theme="dark"] #fancy-tree-chart .person-region.oaks-selected > .selection-ring {
  stroke: var(--oaks-selection, #f8fafc);
  filter: var(--oaks-selection-shadow, drop-shadow(0 0 5px rgba(248, 250, 252, 0.55)));
}
#fancy-tree-chart .person-region:focus:not(:focus-visible) {
  outline: none;
}
#fancy-tree-chart .person-region:focus-visible {
  outline: 2px solid var(--oaks-accent);
  outline-offset: 2px;
}
`;

/** Creates the viewport controller managing pan/zoom transforms and overlay controls. */
export function createViewport(): ChartViewport {
  const defaultLabels = tr('en');
  const svgViewport = createSvgViewport({
    svgId: 'fancy-tree-chart',
    svgRole: 'region',
    ariaLabel: defaultLabels.chartAriaLabel,
    viewportClass: 'fancy-viewport',
    styleId: 'fancy-tree-oaks-styles',
    extraCss: FANCY_EXTRA_CSS,
    defaultToolbarLabels: {
      zoomOut: defaultLabels.zoomOut,
      zoomFit: defaultLabels.fitView,
      zoomIn: defaultLabels.zoomIn,
    },
    withNoticeBanner: true,
    fitMode: 'contain',
    animationTransition: `transform ${ANIMATION_MOVE_MS}ms ease-in-out ${ANIMATION_FADE_MS}ms`,
    dragIgnoreSelector: 'button,.expander',
    dragThresholdPx: 3,
  });

  return {
    ensureMounted: () => svgViewport.ensureMounted(),
    setTheme: (theme) => svgViewport.setTheme(theme),
    getSvg: () => svgViewport.getSvg(),
    setChartSize: (size) => svgViewport.setChartSize(size),
    getChartSize: () => svgViewport.getChartSize(),
    resetZoomFlag: () => svgViewport.resetZoomFlag(),
    fitToViewport: (options) => svgViewport.fitToViewport(options),
    renderEmpty: (locale, message) => svgViewport.showEmpty(message ?? tr(locale).empty),
    clearEmpty: () => svgViewport.hideEmpty(),
    setNotice: (message, dismissLabel, options) =>
      svgViewport.setNotice(message, dismissLabel, options),
    resetNoticeDismissed: () => svgViewport.resetNoticeDismissed(),
    renderChrome: ({ locale, selectedName, showResetRoot, onResetRoot }) => {
      const s = tr(locale);
      svgViewport.setAriaLabel(s.chartAriaLabel);
      svgViewport.setToolbarLabels({
        zoomOut: s.zoomOut,
        zoomFit: s.fitView,
        zoomIn: s.zoomIn,
      });

      if (!showResetRoot || !selectedName) {
        svgViewport.setSelectionPill(null);
        return;
      }

      svgViewport.setSelectionPill({
        label: selectedName,
        actionLabel: s.resetRoot,
        onAction: onResetRoot,
      });
    },
    destroy: () => svgViewport.destroy(),
  };
}
