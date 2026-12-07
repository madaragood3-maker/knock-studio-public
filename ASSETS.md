# Third-party assets

Every file below is recorded with its source, its licence and the credit the licence asks for. Nothing in this
repository is used without a licence that permits commercial use. If an asset cannot be listed here with a
licence, it is not in the project.

## Surface textures (`public/tex/`)

| File | Source | Licence | Credit |
| --- | --- | --- | --- |
| `rocky_terrain_02_diff.jpg` | Poly Haven, `rocky_terrain_02` | CC0 1.0 | Poly Haven (polyhaven.com) |
| `rocky_terrain_02_rough.jpg` | Poly Haven, `rocky_terrain_02` | CC0 1.0 | Poly Haven (polyhaven.com) |

The normal map used on the rock is generated at load time from the albedo above (`src/engine/tex/pbr.ts`), so it
carries the same licence as its source.

## Fonts (`public/fonts/`)

| File | Source | Licence |
| --- | --- | --- |
| `Cairo-ExtraBold.woff2` | Cairo, the Cairo Project | SIL Open Font License 1.1 |

## Code

The engine is this repository's own code. Three.js and Remotion are consumed as npm dependencies under their own
licences (MIT and the Remotion licence respectively); they are not vendored here.

## Rules for adding an asset

1. Prefer CC0. CC-BY is acceptable when the credit is written here and kept in the project.
2. Never add an asset whose licence you cannot state, and never add one that forbids commercial use.
3. Record the file name exactly as it is stored, so the licence can be traced back from the file.
4. If a needed asset is only available paid, stop and report the price before spending anything.
