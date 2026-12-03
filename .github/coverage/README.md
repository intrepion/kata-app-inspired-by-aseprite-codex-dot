# Pixel Loom authored coverage

With Node 24, run `npm ci --prefix coverage-tools`, then `npm --prefix coverage-tools run report`.
The report covers authored app, demo, model and preview server. Shipped model tests and deterministic DOM/Canvas fixtures exercise real drawing, layer/frame, file I/O, and animation handlers. PNG import/export fixtures do not attest browser codecs or exact raster appearance. Ordinary loopback preview assets are checked separately.
No coverage gate or runtime changes.
