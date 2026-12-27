---
title: Source and content ownership
read-when: You add a tuned value, a player string, a layout number or a scene module
updated: 2026-12-25
---

## Current state

Gameplay's documents set the rules, values and wording. `src/data/` holds them as typed data, the
Phaser-free model in `src/model/` applies them, `src/ui/` draws the HTML interface and the
`src/game/` scene modules draw flight. [Architecture](../../src/README.md#architecture) describes
the layers and [Gameplay](../../gameplay/README.md#ownership-and-handoffs) the handoffs.

## Decisions

- Gameplay owns tuning values and Tech reads them through `src/data/` (ada-0019).
- Define a tuned value once and derive the others: projectile, beam and view values come from the
  weapon and simulation data, and copy takes its counts from the caller instead of repeating them in
  the text (ada-0088).
- Gameplay owns the wording. Tech changes a runtime string only to match the approved copy, and
  tests compare part of the strings with the copy documents (ada-0084,
  [storybook copy test](../../src/model/storybookCopy.test.ts)).
- Player text uses US spelling (ada-0214).
- Authored layout numbers live in `src/data/layout.ts`. `src/ui/layout` derives positions from them
  and re-exports them. A test refuses raw pixel sizes elsewhere in `src/ui/` and in `src/style.css`,
  apart from its listed exceptions (ada-0085,
  [raw pixel test](../../src/ui/layout/noRawPixels.test.ts)).
- Art owns the landing page and site styles (`pages/index.html`, `public/site.css`); Tech owns
  routing and the build (ada-0031).
- A scene module takes a `Pick` of the scene members it uses, not the whole scene (ada-0085,
  [sprites](../../src/game/sceneSprites.ts)).
- ESLint holds the layer order, and imports point down, type-only ones included. Outside tests and
  tools, code reaches another area only through its `index.ts`; authored data files are imported
  directly (ada-0393, ada-0560, [source layout](../../src/README.md#source-layout)).
- Model and authored data do not read the clock, entropy or browser storage; the caller passes them
  in. ESLint rejects direct reads (ada-0393, [ESLint config](../../eslint.config.mjs)).
- Saving imports only state readers, places and authored tables of the chapters and the flight, not
  their runtimes, so a save loads without the game runtime (ada-0393,
  [source boundaries test](../../src/tests/sourceBoundaries.test.ts)).
- A helper that several layers need lives once in `src/lib/`. Copies that treat an edge case
  differently, such as a zero vector, stay separate (ada-0498, [lib](../../src/lib/index.ts)).
- Look up a galaxy's art by its stable galaxy ID, not its route position (ada-0062,
  [scope](../../gameplay/rules.md#scope-and-presentation)).
- Difficulty, rewards and prices follow the route position; story, places, roster and art follow the
  galaxy ([scope](../../gameplay/rules.md#scope-and-presentation)).
