# Pixel Loom authored coverage

With Node 24, run `npm ci --prefix .github/coverage`, then `npm --prefix .github/coverage run report`.
The report covers authored app, demo, model and preview server. Shipped model tests and deterministic DOM/Canvas fixtures exercise real drawing, layer/frame, file I/O, and animation handlers. PNG import/export fixtures do not attest browser codecs or exact raster appearance. Ordinary loopback preview assets are checked separately.
No coverage gate or runtime changes.

For an optional live Chromium check (from the repository root):

```sh
npm ci --prefix .github/coverage --ignore-scripts
npm ci --prefix .github/coverage/browser-tools --ignore-scripts
CHROMIUM_EXECUTABLE=/path/to/chromium node .github/coverage/report.cjs --browser
```

The browser check runs against the shipped and instrumented app over loopback.
It exercises drawing, undo/redo, autosave across reload, and actual PNG export.
The browser counters use the same authored source maps as the regular report.
The default CI report and Pages deployment remain unchanged.


The coverage pass leaves defensive branches in the authored denominator. Both
PNG export buttons supply an explicit boolean, so the internal default argument
is not reached. The browser disables deleting the last frame or layer and
moving a layer past either boundary; those three fallback branches are not
forced by calling disabled button handlers directly.
