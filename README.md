# Fancy Tree (`fancy-tree-oaks`)

Decorative botanical-style descendant family tree plugin for [OAKS v1](https://github.com/PeWu/oaks), powered by [Topola](https://github.com/PeWu/topola).

![Fancy Tree screenshot](assets/screenshot.png)

## Plugin Manifest

Load this plugin in any OAKS v1 shell using its versioned manifest URL:

- **Latest manifest:** https://pewu.github.io/fancy-tree-oaks/v0.1.18/manifest.json

## Features

- **Two decorative styles:** Switch between Classic illustrated circles and engraved Botanical medallions for printable posters and keepsakes
- **Color schemes & depth:** Color by generation, by sex, or monochrome; configurable descendant depth (1–8 generations)
- **Interactive navigation:** Click once to select, double-click or press Enter to smoothly re-root the chart on any descendant, plus keyboard navigation
- **Exports:** Standalone SVG, PNG, PDF, and print HTML
- **Zero-egress offline bundle:** Runs inside `<iframe sandbox="allow-scripts">` with zero external network requests

## Development

```bash
pnpm install
pnpm dev          # Launch OAKS Dev Shell at http://127.0.0.1:4173/
pnpm typecheck    # Strict TypeScript check
pnpm test         # Run Vitest unit & protocol tests
pnpm build        # Bundle dist/plugin.js & emit assembled dist/manifest.json
pnpm validate     # Validate dist/manifest.json schema, SHA-256 & 3 MB size budget
```

## Releases

Pushing a version tag matching `package.json#version` (for example `v0.1.0`) triggers `.github/workflows/release.yml`, which:

1. Typechecks, bundles (`oaks pack --manifest-out dist/manifest.json --bundle-url ...`), and validates `dist/plugin.js` and `dist/manifest.json`.
2. Attaches a GitHub Artifact Attestation (SLSA Build Provenance) via `actions/attest-build-provenance`.
3. Publishes an immutable versioned copy of `plugin.js` and `manifest.json` to GitHub Pages (`https://pewu.github.io/fancy-tree-oaks/<tag>/plugin.js`).

## License

Apache-2.0
