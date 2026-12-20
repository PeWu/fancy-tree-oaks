/**
 * Manages the plugin's viewport DOM, SVG element, pointer-drag panning,
 * cursor-anchored wheel zoom, ResizeObserver auto-fit, bottom-left selection pill,
 * and bottom-right floating toolbar.
 */

import type { ThemeMode } from '@oaksjs/plugin';
import {
  applyOaksTheme,
  createCanvasToolbar,
  createEmptyState,
  createSelectionPill,
  injectStyle,
  type CanvasToolbarHandle,
  type EmptyStateHandle,
  type SelectionPillHandle,
} from '@oaksjs/plugin/helpers';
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
  /** Shows the centered empty-state overlay. */
  renderEmpty(locale: string): void;
  /** Hides the empty-state overlay when a chart is rendered. */
  clearEmpty(): void;
  /** Updates the bottom-right zoom/fit toolbar labels and bottom-left selection pill. */
  renderChrome(state: SelectionPillState): void;
  /** Cleans up observers and global listeners on plugin teardown. */
  destroy(): void;
}

const VIEWPORT_CSS = `#app {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--oaks-canvas);
  color: var(--oaks-text);
  user-select: none;
}
.fancy-viewport {
  width: 100%;
  height: 100%;
  cursor: grab;
  overflow: hidden;
  position: relative;
}
.fancy-viewport.is-dragging {
  cursor: grabbing;
}
#fancy-tree-chart {
  transform-origin: 0 0;
  display: block;
  overflow: visible;
}
#fancy-tree-chart .person-region.oaks-selected > circle,
#fancy-tree-chart .person-region.oaks-selected > path {
  stroke: var(--oaks-accent) !important;
  stroke-width: 6px !important;
  filter: drop-shadow(0 0 4px var(--oaks-accent));
}
[data-theme="dark"] .oaks-pill-btn:hover {
  color: #0f172a;
}
@media (max-width: 420px) {
  .oaks-selection-pill {
    bottom: 60px;
    max-width: calc(100% - 28px);
    overflow: hidden;
  }
}
`;

/** Creates the viewport controller managing pan/zoom transforms and overlay controls. */
export function createViewport(): ChartViewport {
  let svgEl: SVGSVGElement | null = null;
  let viewportEl: HTMLDivElement | null = null;
  let toolbar: CanvasToolbarHandle | null = null;
  let pill: SelectionPillHandle | null = null;
  let emptyState: EmptyStateHandle | null = null;
  let resizeObserver: ResizeObserver | null = null;

  let zoom = 1;
  let panX = 24;
  let panY = 24;
  let chartSize: [number, number] = [800, 600];
  let hasChart = false;
  let hasUserZoomed = false;

  let dragging = false;
  let startX = 0;
  let startY = 0;

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    hasUserZoomed = true;
    panX = e.clientX - startX;
    panY = e.clientY - startY;
    applyTransform();
  };

  const onPointerUp = () => {
    if (!dragging) return;
    dragging = false;
    viewportEl?.classList.remove('is-dragging');
  };

  /** Applies the current pan/zoom CSS transform, optionally synced to Topola's animation timing. */
  function applyTransform(options?: { animate?: boolean }) {
    if (!svgEl) return;
    if (options?.animate) {
      svgEl.style.transition = `transform ${ANIMATION_MOVE_MS}ms ease-in-out ${ANIMATION_FADE_MS}ms`;
    } else {
      svgEl.style.transition = 'none';
    }
    svgEl.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
  }

  function zoomAt(factor: number, cx: number, cy: number) {
    const nextZoom = Math.min(3, Math.max(0.15, zoom * factor));
    panX = cx - ((cx - panX) / zoom) * nextZoom;
    panY = cy - ((cy - panY) / zoom) * nextZoom;
    zoom = nextZoom;
    hasUserZoomed = true;
    applyTransform();
  }

  function zoomCenter(factor: number) {
    const vw = viewportEl?.clientWidth || 800;
    const vh = viewportEl?.clientHeight || 600;
    zoomAt(factor, vw / 2, vh / 2);
  }

  function setTheme(theme: ThemeMode) {
    applyOaksTheme(theme);
  }

  /** Lazily mounts the viewport DOM shell, SVG container, and pan/zoom pointer/wheel listeners into `#app`. */
  function ensureMounted() {
    const app = document.getElementById('app');
    if (!app || viewportEl) return;

    injectStyle(VIEWPORT_CSS, 'fancy-tree-oaks-styles');

    app.replaceChildren();

    const defaultLabels = tr('en');
    emptyState = createEmptyState();
    pill = createSelectionPill();
    toolbar = createCanvasToolbar({
      labels: {
        zoomOut: defaultLabels.zoomOut,
        zoomFit: defaultLabels.fitView,
        zoomIn: defaultLabels.zoomIn,
      },
      onZoomOut: () => zoomCenter(0.85),
      onFit: () => {
        hasUserZoomed = false;
        fitToViewport({ animate: true });
      },
      onZoomIn: () => zoomCenter(1.18),
    });

    viewportEl = document.createElement('div');
    viewportEl.className = 'fancy-viewport';

    svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgEl.id = 'fancy-tree-chart';
    svgEl.setAttribute('role', 'img');
    svgEl.setAttribute('aria-label', defaultLabels.chartAriaLabel);
    viewportEl.appendChild(svgEl);

    app.append(viewportEl, emptyState.element, pill.element, toolbar.element);

    // Panning via pointer drag (ignore clicks on interactive controls and person cards)
    viewportEl.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement)?.closest('button,.person-region')) return;
      dragging = true;
      startX = e.clientX - panX;
      startY = e.clientY - panY;
      viewportEl!.classList.add('is-dragging');
    });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // Cursor-anchored wheel zoom
    viewportEl.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        const rect = viewportEl!.getBoundingClientRect();
        zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top);
      },
      { passive: false },
    );

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (!hasUserZoomed && hasChart) {
          fitToViewport({ animate: false });
        }
      });
      resizeObserver.observe(viewportEl);
    }
  }

  /** Fits the full chart bounding box inside the viewport. */
  function fitToViewport(options?: { animate?: boolean }) {
    if (!viewportEl) return;
    const vw = viewportEl.clientWidth || 800;
    const vh = viewportEl.clientHeight || 600;
    const [cw, ch] = chartSize;
    if (cw <= 0 || ch <= 0) return;

    const rawScale = Math.min((vw - 48) / cw, (vh - 48) / ch);
    zoom = Math.min(3, Math.max(0.15, rawScale));
    panX = (vw - cw * zoom) / 2;
    panY = (vh - ch * zoom) / 2;
    applyTransform({ animate: options?.animate });
  }

  /** Shows the centered empty-state overlay and clears SVG contents. */
  function renderEmpty(locale: string) {
    hasChart = false;
    svgEl?.replaceChildren();
    emptyState?.show(tr(locale).empty);
  }

  function clearEmpty() {
    hasChart = true;
    emptyState?.hide();
  }

  /** Updates bottom-right zoom/fit labels and bottom-left selection pill. */
  function renderChrome({ locale, selectedName, showResetRoot, onResetRoot }: SelectionPillState) {
    const s = tr(locale);
    svgEl?.setAttribute('aria-label', s.chartAriaLabel);

    toolbar?.setLabels({
      zoomOut: s.zoomOut,
      zoomFit: s.fitView,
      zoomIn: s.zoomIn,
    });

    if (!pill) return;
    if (!showResetRoot || !selectedName) {
      pill.update(null);
      return;
    }

    pill.update({
      label: selectedName,
      actionLabel: s.resetRoot,
      onAction: onResetRoot,
    });
  }

  function destroy() {
    resizeObserver?.disconnect();
    resizeObserver = null;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    viewportEl = null;
    svgEl = null;
    toolbar = null;
    pill = null;
    emptyState = null;
  }

  return {
    ensureMounted,
    setTheme,
    getSvg: () => svgEl,
    setChartSize: (size) => {
      chartSize = size;
    },
    getChartSize: () => chartSize,
    resetZoomFlag: () => {
      hasUserZoomed = false;
    },
    fitToViewport,
    renderEmpty,
    clearEmpty,
    renderChrome,
    destroy,
  };
}
