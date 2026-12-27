# Changelog

## [0.1.19] - 2026-12-27

- Add translations for 13 additional languages (Bulgarian, Czech, German, Spanish, Finnish, French, Hungarian, Italian, Dutch, Portuguese, Russian, Swedish, and Ukrainian), bringing total support to 15 locales across the interface, settings, exports, and plugin descriptions.
- Improve locale matching by extracting the primary language subtag with English fallback, and tighten plugin description wording.

## [0.1.18] - 2026-12-23

- Keep the current zoom level and pan position when switching the color scheme by updating Topola style schemes in place without re-fetching or re-laying out the chart.

## [0.1.17] - 2026-12-23

- Add the new Botanical engraved medallion tree from Topola as a selectable Tree style option alongside the Classic style, with full light/dark theme, color scheme, selection, and print/export support.

## [0.1.16] - 2026-12-23

- Switch the selected person ring to a neutral border with a soft halo using the shared OAKS selection theme tokens.
- Remove the default browser focus border on mouse clicks while keeping keyboard focus outlines visible.
- Upgrade to topola 4.4.0 and @oaksjs/plugin 0.1.10.

## [0.1.15] - 2026-12-22

- Upgrade to topola 4.3.1, @oaksjs/plugin 0.1.9, and @oaksjs/devtools 0.3.4.
- Retry requested root after failed lookup, decouple init readiness from data fetches, track source truncation independently, clear lazy charts on null root, surface layout-limit warnings, and standardize Space/Enter keys.

## [0.1.14] - 2026-12-21

- Upgrade to `@oaksjs/plugin` 0.1.8 to restore node click and double-click interactions in real browsers

## [0.1.13] - 2026-12-21

- Add nocturnal dark-mode styling for sky, grass, foliage, branches, and person circles while keeping SVG, PNG, PDF, and print exports crisp on light paper
- Fix couple-circle selection ring styling, eliminate duplicate re-layouts on selection clicks, and allow smooth pan-dragging starting directly on person circles
- Re-enable auto-refit after double-click re-rooting, recenter when activating the current root person, cap rendered nodes at 20,000, and show localized selection pills for off-graph people

## [0.1.12] - 2026-12-20

- Upgrade to `topola@^4.2.0`, `@oaksjs/plugin@^0.1.6`, and `@oaksjs/devtools@^0.3.2`, using `patchConfig({ schemes })` for zero-relayout selection highlights, `personLabel` for full-name SVG accessibility, and `autoMountPlugin`
- Recover from non-cancelled query errors with a localized in-pane notice or empty state while preserving the last valid chart, and separate `renderedRootId` from `pendingRootId` to prevent root desync on failed/cancelled lazy fetches
- Avoid `getAll()` on lazy sources when `rootPersonId` is null, replace `JSON.stringify` diffing with structural field comparison, validate export scale and canvas context, clamp `descendantGenerations` to `[1, 8]`, and keep `baseGeneration` consistent across re-root paths

## [0.1.11] - 2026-12-20

- Adopt `@oaksjs/plugin@^0.1.5` (`createSvgViewport`, `inlineSvgBlobImages`, `mergeSettings`) for CSP-safe exports, `role="region"` accessibility, focus-visible outlines, `pointercancel`, and clean `#app` teardown
- Forward export options (`options?.scale ?? 2`), align small-chart export base dimensions, validate unsupported export formats, and fix blank circles for surname-only individuals
- Add O(1) person lookup and `rebuildGraph(locale)` in `data.ts`, add Polish `PLUGIN_README.pl.md`, and add Vitest protocol lifecycle tests using `@oaksjs/devtools/test-harness`

## [0.1.10] - 2026-12-20

- Fix selection highlight on single-person and couple circle nodes and enable Topola keyboard navigation
- Adopt `@oaksjs/plugin@^0.1.4` theme, chrome, and `createRenderController()` helpers with full `onDestroy()` chart disposal
- Fix >4096px PNG/PDF export aspect ratio, add `N.N.` fallback, remove unused portrait fetcher, and add Vitest test suite

## [0.1.9] - 2026-12-20

- Require double-click (or Enter / bottom-left pill) to re-root so single clicks always select only

## [0.1.8] - 2026-12-19

- Support light and dark themes via `onThemeChange` and `--oaks-*` CSS tokens.
- Highlight the selected person card on `onSelectedPersonChange` and add a bottom-left selection & re-root pill.
- Standardize the bottom-right zoom/fit toolbar, viewport-centered button zoom, ResizeObserver auto-fit, and centered empty state.

## [0.1.7] - 2026-12-17

- Polish English and Polish UI copy, docs, and manifest

## [0.1.6] - 2026-12-16

- Update Polish re-root button label to "Pokaż drzewo dla tej osoby"

## [0.1.5] - 2026-12-16

- Add Polish title and description to the plugin manifest

## [0.1.4] - 2026-12-14

- Update PDF export library (jsPDF) to 4.2.0

## [0.1.3] - 2026-12-14

- Remove the redundant remote-source partial-dataset notice banner (generations are already controlled explicitly)

## [0.1.2] - 2026-12-13

- Fit the entire tree to the viewport on initial display (zooming in or out so the full chart fits the screen)

## [0.1.1] - 2026-12-13

- Load portrait thumbnails asynchronously in the background after initial chart render so switching visualizations is not blocked on portrait fetches

## [0.1.0] - 2026-12-10

- Initial standalone OAKS v1 release powered by Topola 4.0
- Organic branching descendant layout with color-by-generation, color-by-sex, and monochrome schemes
- Includes visible-neighborhood portrait loading, EN/PL localization, and SVG/PNG/PDF/print exports
