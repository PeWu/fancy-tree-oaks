/**
 * Standalone chart export helpers (SVG, PNG, PDF, and printable HTML).
 */

import type { ExportFormat, ExportOptions, ExportResult } from '@oaksjs/plugin';
import { escapeHtml, inlineSvgBlobImages } from '@oaksjs/plugin/helpers';
import { jsPDF } from 'jspdf';
import { tr } from './i18n.js';

const MIN_EXPORT_SIDE = 100;
const MAX_CANVAS_SIDE = 4096;
const XLINK_NS = 'http://www.w3.org/1999/xlink';

/** Validates that an export scale factor is a positive finite number. */
function assertValidScale(scale: number): void {
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new Error('Export scale must be a positive finite number');
  }
}

/** Computes aspect-ratio-preserving canvas pixel dimensions capped at 4096px per side. */
export function computeCanvasDimensions(
  chartSize: [number, number],
  scale = 2,
): { width: number; height: number } {
  assertValidScale(scale);
  const [w, h] = chartSize;
  const width = Math.max(MIN_EXPORT_SIDE, Math.ceil(w));
  const height = Math.max(MIN_EXPORT_SIDE, Math.ceil(h));
  const effectiveScale = Math.min(scale, MAX_CANVAS_SIDE / width, MAX_CANVAS_SIDE / height);
  return {
    width: Math.max(1, Math.round(width * effectiveScale)),
    height: Math.max(1, Math.round(height * effectiveScale)),
  };
}

/**
 * Clones the live SVG into a clean, self-contained SVG string: resets pan/zoom transforms,
 * sets an explicit `viewBox`, and inlines `blob:` images as `data:` URIs without calling `fetch()`.
 */
export async function serializeStandaloneSvg(
  svgEl: SVGSVGElement | null,
  chartSize: [number, number],
): Promise<string> {
  if (!svgEl) return '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
  const clone = await inlineSvgBlobImages(svgEl);
  clone.style.transform = '';
  clone.style.transition = '';
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', XLINK_NS);
  const [w, h] = chartSize;
  const width = Math.max(MIN_EXPORT_SIDE, Math.ceil(w));
  const height = Math.max(MIN_EXPORT_SIDE, Math.ceil(h));
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  return new XMLSerializer().serializeToString(clone);
}

/** Rasterizes the standalone SVG onto a white-backed canvas (capped uniformly at 4096px per side) for PNG/PDF export. */
export async function renderSvgToCanvas(
  svgEl: SVGSVGElement | null,
  chartSize: [number, number],
  scale = 2,
): Promise<HTMLCanvasElement> {
  assertValidScale(scale);
  const svgStr = await serializeStandaloneSvg(svgEl, chartSize);
  const { width, height } = computeCanvasDimensions(chartSize, scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (!g) {
    throw new Error('Could not obtain 2D canvas context');
  }
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, canvas.width, canvas.height);

  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    await new Promise<void>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        g.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve();
      };
      img.onerror = () => reject(new Error('Failed to load serialized SVG into Image'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
  return canvas;
}

/** Exports the current Fancy Tree SVG in the requested OAKS `ExportFormat`. */
export async function exportChart(
  format: ExportFormat,
  svgEl: SVGSVGElement | null,
  chartSize: [number, number],
  locale = 'en',
  options?: ExportOptions,
): Promise<ExportResult> {
  const scale = options?.scale ?? 2;
  if (format === 'svg') {
    const svg = await serializeStandaloneSvg(svgEl, chartSize);
    return { mimeType: 'image/svg+xml', data: svg, filename: 'fancy-tree.svg' };
  }
  if (format === 'png') {
    assertValidScale(scale);
    const canvas = await renderSvgToCanvas(svgEl, chartSize, scale);
    const blob = await new Promise<Blob>((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG export failed'))), 'image/png'),
    );
    return { mimeType: 'image/png', data: await blob.arrayBuffer(), filename: 'fancy-tree.png' };
  }
  if (format === 'pdf') {
    assertValidScale(scale);
    const canvas = await renderSvgToCanvas(svgEl, chartSize, scale);
    const imgData = canvas.toDataURL('image/png');
    const orientation = canvas.width >= canvas.height ? 'l' : 'p';
    const pdf = new jsPDF({
      orientation,
      unit: 'px',
      format: [canvas.width, canvas.height],
    });
    pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
    return {
      mimeType: 'application/pdf',
      data: pdf.output('arraybuffer'),
      filename: 'fancy-tree.pdf',
    };
  }
  if (format === 'print-html') {
    const svg = await serializeStandaloneSvg(svgEl, chartSize);
    const lang = locale.toLowerCase().startsWith('pl') ? 'pl' : 'en';
    const title = escapeHtml(tr(locale).printTitle);
    return {
      mimeType: 'text/html',
      data: `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><title>${title}</title><style>@page{margin:10mm;}body{margin:0;display:flex;justify-content:center;align-items:flex-start;background:#fff;}svg{max-width:100%;height:auto;}</style></head><body>${svg}</body></html>`,
      filename: 'fancy-tree.html',
    };
  }
  throw new Error(`Unsupported export format: ${format}`);
}
