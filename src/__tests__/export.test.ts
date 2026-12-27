import { afterEach, describe, expect, it, vi } from 'vitest';
import * as i18n from '../i18n.js';
import {
  computeCanvasDimensions,
  exportChart,
  renderSvgToCanvas,
  serializeStandaloneSvg,
} from '../export.js';

describe('computeCanvasDimensions', () => {
  it('scales uniformly when within 4096px bounds', () => {
    expect(computeCanvasDimensions([800, 600], 2)).toEqual({ width: 1600, height: 1200 });
  });

  it('clamps wide charts uniformly without distorting aspect ratio', () => {
    const dims = computeCanvasDimensions([5000, 1000], 2);
    expect(dims.width).toBe(4096);
    expect(dims.height).toBe(Math.round(1000 * (4096 / 5000)));
    expect(dims.width / dims.height).toBeCloseTo(5, 1);
  });

  it('clamps tall charts uniformly without distorting aspect ratio', () => {
    const dims = computeCanvasDimensions([1000, 5000], 2);
    expect(dims.height).toBe(4096);
    expect(dims.width).toBe(Math.round(1000 * (4096 / 5000)));
    expect(dims.height / dims.width).toBeCloseTo(5, 1);
  });

  it('enforces minimum base dimensions aligned with SVG export', () => {
    expect(computeCanvasDimensions([50, 40], 2)).toEqual({ width: 200, height: 200 });
    expect(computeCanvasDimensions([120, 100], 3)).toEqual({ width: 360, height: 300 });
  });
});

describe('serializeStandaloneSvg', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns an empty svg when svgEl is null', async () => {
    const result = await serializeStandaloneSvg(null, [800, 600]);
    expect(result).toBe('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  });

  it('clears transform and transition styles and sets viewBox', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.style.transform = 'translate(50px, 20px) scale(1.5)';
    svg.style.transition = 'transform 300ms ease';

    const serialized = await serializeStandaloneSvg(svg, [640.2, 480.7]);
    expect(serialized).toContain('width="641"');
    expect(serialized).toContain('height="481"');
    expect(serialized).toContain('viewBox="0 0 641 481"');
    expect(serialized).not.toContain('translate(');
    expect(serialized).not.toContain('300ms');
  });

  it('delegates blob: image inlining without calling fetch()', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const img = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    img.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', 'blob:http://localhost/test');
    svg.appendChild(img);

    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    vi.stubGlobal(
      'Image',
      class {
        onload: (() => void) | null = null;
        onerror: ((err?: unknown) => void) | null = null;
        set src(_value: string) {
          queueMicrotask(() => this.onerror?.(new Error('untracked blob in jsdom')));
        }
      },
    );

    const serialized = await serializeStandaloneSvg(svg, [300, 200]);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(serialized).toContain('viewBox="0 0 300 200"');
  });
});

describe('exportChart', () => {
  it('exports localized print-html with escaped title', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

    const enRes = await exportChart('print-html', svg, [400, 300], 'en');
    expect(enRes.mimeType).toBe('text/html');
    expect(enRes.filename).toBe('fancy-tree.html');
    expect(enRes.data).toContain('<html lang="en">');
    expect(enRes.data).toContain('<title>Fancy Tree</title>');

    const plRes = await exportChart('print-html', svg, [400, 300], 'pl-PL');
    expect(plRes.data).toContain('<html lang="pl">');
    expect(plRes.data).toContain('<title>Ozdobne drzewo</title>');

    vi.spyOn(i18n, 'tr').mockReturnValueOnce({
      ...i18n.I18N.en,
      printTitle: '<Fancy & "Tree">',
    } as unknown as i18n.Strings);
    const escapedRes = await exportChart('print-html', svg, [400, 300], 'en');
    expect(escapedRes.data).toContain('<title>&lt;Fancy &amp; &quot;Tree&quot;&gt;</title>');
  });

  it('exports standalone svg', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const res = await exportChart('svg', svg, [400, 300], 'en');
    expect(res.mimeType).toBe('image/svg+xml');
    expect(res.filename).toBe('fancy-tree.svg');
    expect(typeof res.data).toBe('string');
    expect(res.data).toContain('viewBox="0 0 400 300"');
  });

  it('throws on unsupported export format', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    await expect(exportChart('jpeg' as never, svg, [400, 300], 'en')).rejects.toThrow(
      'Unsupported export format: jpeg',
    );
  });

  it('rejects non-positive or non-finite export scale values', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const badScale of [0, -2, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => computeCanvasDimensions([400, 300], badScale)).toThrow(
        'Export scale must be a positive finite number',
      );
      await expect(exportChart('png', svg, [400, 300], 'en', { scale: badScale })).rejects.toThrow(
        'Export scale must be a positive finite number',
      );
      await expect(exportChart('pdf', svg, [400, 300], 'en', { scale: badScale })).rejects.toThrow(
        'Export scale must be a positive finite number',
      );
    }
  });

  it('throws descriptive errors when 2D canvas context is unavailable or SVG image fails to load', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      if (tag === 'canvas') {
        return { width: 0, height: 0, getContext: () => null } as unknown as HTMLCanvasElement;
      }
      return origCreateElement(tag);
    }) as typeof document.createElement);

    await expect(renderSvgToCanvas(svg, [400, 300], 2)).rejects.toThrow(
      'Could not obtain 2D canvas context',
    );
    vi.restoreAllMocks();

    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => ({ fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() }),
        } as unknown as HTMLCanvasElement;
      }
      return origCreateElement(tag);
    }) as typeof document.createElement);
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:mock-svg'),
      revokeObjectURL: vi.fn(),
    });
    vi.stubGlobal(
      'Image',
      class {
        onload: (() => void) | null = null;
        onerror: ((ev?: unknown) => void) | null = null;
        set src(_value: string) {
          queueMicrotask(() => this.onerror?.({ type: 'error' }));
        }
      },
    );

    await expect(renderSvgToCanvas(svg, [400, 300], 2)).rejects.toBeInstanceOf(Error);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('handles case-insensitive and regional locales in print-html lang attribute', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const plRes = await exportChart('print-html', svg, [400, 300], 'PL-PL');
    expect(plRes.data).toContain('<html lang="pl">');
    expect(plRes.data).toContain('<title>Ozdobne drzewo</title>');

    const deRes = await exportChart('print-html', svg, [400, 300], 'de_DE.UTF-8');
    expect(deRes.data).toContain('<html lang="de">');
    expect(deRes.data).toContain('<title>Zierbaum</title>');

    const fallbackRes = await exportChart('print-html', svg, [400, 300], 'ja-JP');
    expect(fallbackRes.data).toContain('<html lang="en">');
    expect(fallbackRes.data).toContain('<title>Fancy Tree</title>');
  });
});
