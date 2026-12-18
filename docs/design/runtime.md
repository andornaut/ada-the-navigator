# Runtime

The game model in `src/model/` holds game state, flight, combat, economy, stories and saves,
free of Phaser; `src/data/` holds the content and tuning contract Gameplay values feed. Galaxies
wrap as tori with periodic world queries; required encounters are planned before optional
generation, and geography persists per playthrough while encounters reset on fresh entry. The
Phaser scene in `src/game/` is split into modules with one job each and draws Art's assets from
per-galaxy manifests. Saves restore only the current version and reset rather than migrate
before version one.

Reference: [Architecture](../../src/README.md#architecture),
[Save data](../../src/README.md#save-data), [rules](../../gameplay/rules.md).
