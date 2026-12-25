# Architecture and Development

Summaries of the decisions behind this page:
[source and content ownership](../docs/summaries/source-and-content-ownership.md) and
[saves and sessions](../docs/summaries/saves-and-sessions.md).

## Platform

- **Stack:** Phaser 4, TypeScript and Vite.
- **Hosting:** Cloudflare Workers static assets, no Worker script (`cloudflare.config.ts`).
- **Targets:** landscape phone browsers with twin touch joysticks, and desktop browsers with keyboard controls.
- **Tooling:** Node 24.24.0, Vitest, ESLint with the shared house rules, Prettier, markdownlint, Dependabot, and the Test and AI attributions workflows.

## Site

Vite builds the HTML inputs in [`pages/`](../pages/) and serves the landing page at
`/` and the game at `/play/`. [`vite.config.ts`](../vite.config.ts) uses game-kit's
`gameViteConfig` (`@andornaut/game-kit/build/gameConfig`) with the plugin
inputs in [`src/build/index.ts`](build/index.ts): the
dev server's `/play` redirect (`sitePages`), hashed icons and the service worker's
precache. See [development](../docs/guides/development.md) for local build and delivery links.

## Architecture

Player-facing rules live in the [gameplay rules](../gameplay/rules.md); this section
describes their implementation.

### Source layout

- **Entry:** [`src/entry/`](entry/) contains the landing and play entries, crash
  listener, page lifecycle, and service worker entry. [`bootstrap.ts`](entry/bootstrap.ts)
  starts phone launch and the loading UI before importing [`main.ts`](entry/main.ts),
  which creates the Phaser game at the 720 × 360 base view in device pixels and
  supplies one live frame-turn reader to Controls.
  [`lifecycle.ts`](entry/lifecycle.ts) sleeps the game loop while the page is hidden.
- **Model:** [`src/model/`](model/) holds the Phaser-free game state, flight,
  combat, economy and stories. It defines the save schema and restore port in
  [`saveSchema.ts`](model/saveSchema.ts). [`src/model/index.ts`](model/index.ts)
  exposes the state, rules and shared types without the game runtime, and
  [`src/model/game/index.ts`](model/game/index.ts) exposes `GameModel` and the
  views it projects.
- **Saving:** [`src/saving/index.ts`](saving/index.ts) exposes the save codec,
  integrity checks and browser store, and supplies the Model restore port.
- **Lib:** [`src/lib/index.ts`](lib/index.ts) exposes the engine-free helpers the
  other layers share: number and heading arithmetic, plane vectors and the play
  view's projection, seeded hash units, the guards that read parsed JSON and the SVG text
  normalizer Art's build shares.
- **Data:** [`src/data/`](data/) holds the authored content: galaxies, ships,
  weapons, enemies, story pages, conversations and the base view (`screen.ts`).
- **Game:** [`src/game/`](game/) holds the play scene (`scene.ts`), the
  `scene*.ts` modules it delegates to (assets, interface, backdrop, objects,
  enemies, world, HUD, effects, jump and sprites), its cameras and touch chrome.
- **Art adapters:** [`src/art/index.ts`](art/index.ts) exposes Phaser-free
  helpers for scenery, sprite keys, stations, weapons and other scene art.
- **Input:** [`src/input/`](input/) holds keyboard and stick state (`state.ts`)
  and the controls that wire them to the scene and the interface (`controls.ts`).
- **UI:** [`src/ui/`](ui/) holds the HTML interface drawn over the canvas: the
  start screen, cards, storybook, station, map, settings, HUD and touch sticks.
  [`src/ui/index.ts`](ui/index.ts) is its entry for the scene. The crash screen
  ([`src/ui/crash/`](ui/crash/)) and the startup loading views
  ([`src/ui/loading/`](ui/loading/)), which load before the game, and control
  help ([`src/ui/controlHelp/`](ui/controlHelp/)), which the landing page build
  also reads, have entries of their own, as does each dedicated UI area.
  [`src/ui/layout/index.ts`](ui/layout/index.ts) exposes shared geometry and
  layout tokens. Its core area, [`src/ui/layout/core/index.ts`](ui/layout/core/index.ts),
  holds the tokens, units, play view frame and card and control frames that the
  crash and startup paths load before the game.
  [`src/ui/layoutDom/index.ts`](ui/layoutDom/index.ts) adds browser
  measurements and button skin helpers for the loaded game. The UI stylesheet
  reads the layout's style strings through
  [`src/ui/layout/styles/index.ts`](ui/layout/styles/index.ts), which keeps raw
  CSS and stylesheet-only code out of the layout entries.
- **Page:** [`src/loading/`](loading/) drives the kit's DOM progress bar,
  and [`src/pwa/`](pwa/) holds cache policy and install and update flows.
- **Audio:** [`src/platform/index.ts`](platform/index.ts) exposes `FeedbackSound`,
  the feedback tones and the owner of the music player (`Music`).
- **Build:** [`src/build/`](build/) holds the Node-only code the Vite build runs:
  the landing page and web manifest, the Phaser build, the stylesheet module, the
  icons, the precache and the security headers. No runtime module imports it.
- **Phaser boundary:** only `src/entry/main.ts` and the Phaser modules
  (`PHASER_MODULES` in [`eslint.config.mjs`](../eslint.config.mjs)) import
  Phaser, the kit's `phaser/` modules or one another, enforced by ESLint's
  `no-restricted-imports` and, by resolved path, `import-x/no-restricted-paths`. The model, data, layout, interface and the rest
  of `src/game/` are Phaser-free, so they unit-test without a renderer.
- **Layers:** [ESLint](../eslint.config.mjs) places every
  module of `src/` and `tools/` in a layer of the shared source-structure bands,
  lowest first: lib (`src/lib/` and the build label) and data, model, saving, art (`src/art/`), layout and input state,
  platform (loading, PWA and audio),
  ui, scene, entries, then support (build, tests, tools). Outside tests, imports point down only,
  including type-only imports, and outside tests and tools reach another area only through its `index.ts`; authored
  data files are imported directly. The repository lint reports runtime cycles, and
  erased type-only edges may close a cycle within a layer. The layer table and rules are in
  [`tools/eslint-import-layers.ts`](../tools/eslint-import-layers.ts). The rules also follow
  the browser tools' `import(new URL("...", import.meta.url))` loads of `src/` modules. Tests
  and `tools/` may import past an area's `index.ts`. `src/ui/layoutDom/` is not an encapsulated area: the
  crash screen's action root imports `viewScaleBridge.ts` directly, because the area's
  `index.ts` also re-exports the full layout.
- **Test helpers:** [`src/testing/`](testing/) is importable only from tests and
  `src/testSetup.ts`: `launch.ts` pins launch seeds and drives a model through the
  opening and story pages, and `publicArt.ts` reads Art's manifests from
  `public/art/`. [`src/tests/`](tests/) holds the repository-level tests (hooks,
  check startup, kit consumption, page lifecycle) and the tests of `tools/`.

Discrete UI controls bind to their owning Game Kit action root, which dispatches
tap/hold gestures; surfaces check bindings with `assertBound` after building their
controls. See [action roots and bindings](../docs/design/ui/ui-layout-tree.md#action-roots-and-bindings).

Target sensing and edge markers do per-frame work independent of how many targets Ada
knows. One registry (`TargetMarkerRegistry` in
[`targetMarkers.ts`](model/targetMarkers.ts)) decides knowledge and markers. Each
frame it evaluates only the targets that can change: those filed within the marker
range in a wrap-aware grid ([`targetSensing.ts`](model/targetSensing.ts)), loaded and
just-unloaded objects, moving waypoints, indicated, revealed, tracked and scanned
targets, and targets whose knowledge was written or that just became known. A change
to anything else that decides knowledge (the galaxy's records, sites or encounter)
evaluates every target that frame. Penny's sensing reads the landmarks and sites in
the same grid cells around Ada.

### Assets and build

- **Shared kits:** game-kit and art-kit are installed from their
  version-pinned GitHub release tarballs in `package.json`, with checksum integrity
  in `package-lock.json`.
- **Icons:** the build writes each icon in [`src/build/pages/icons.ts`](build/pages/icons.ts) again
  under a content-hashed name in `/assets/` and points the built pages and manifest
  there.
- **Build label:** `gameViteConfig` defines `__APP_VERSION__` and `__COMMIT__`;
  [`src/buildLabel.ts`](buildLabel.ts) formats them for the Settings card's last
  line. The checks pass the checked revision as the build's commit.

## Code style

- An omitted Boolean (optional parameter, option-object key, optional prop or field, config,
  CLI option or environment variable) means false.
- Where callers want true, keep the name and pass true explicitly, or name the other state
  with a positive word (`flat` for `lit: true`, `hidden` for `visible: true`, `manual` for
  `auto: true`), or use an enum. Never use a `no`, `disable`, `skip` or `without` prefix or a
  double negative.
- Required Booleans, computed values, state with no omission case and external schemas
  (TypeScript, npm, Cloudflare, DOM) are exempt.
- Saved data (player settings, save files, stored records) keeps its stored names or migrates.
- A change updates docs, callers and tests together and leaves outputs unchanged.

## Save data

The persistence contract distinguishes an interrupted flight from leaving a galaxy:

- Every launch opens on the start screen. After closing mid-flight, Continue
  resumes the saved flight, including its geography and encounter seeds,
  position, cargo, shield, equipped weapon, tow and danger.
- Leaving a galaxy ends its flight. Re-entering uses the saved geography seed
  and site policy for that galaxy. The new flight draws its own encounter seed. The chart, story progress, known destinations, discovered
  stations, deposited resources, activity counters, Stardust, owned weapons, levels,
  ship upgrades and paint schemes persist. Voluntary travel keeps undeposited ore
  aboard for the next flight.
- Shield depletion jumps Ada home and ends the flight. Its open-space enemies,
  pickups, undeposited ore and any tow are lost. The galaxy's saved geography,
  weapons, levels, Stardust and accepted quests persist. She lands at night,
  sleeps while Astra recharges overnight, and wakes in the morning.

Flight snapshots are stored locally in this browser. If browser storage is
unavailable, play continues with a nonblocking save warning. The warning clears
after a successful write; failed writes preserve the last persisted snapshot.

With the game open in two tabs, a tab does not replace a save another tab wrote
after it loaded: its writes fail with the same save warning until it reloads,
which loads the other tab's progress. Browsers without the Web Locks API keep
last-writer-wins.

A saved shield, shield recharge credit, chart reminder time or overnight sleep
time above its current limit is lowered to the limit on load, as ammunition is,
so a tuning change keeps the save. Negative, non-finite and wrongly typed values
reject the save.

The Saving codec validates the flight snapshot. The store uses `localStorage`
with a primary save key and a separate repair backup key. Device settings (move
stick, aim stick, sound, FPS counter and reduced motion) are stored under their
own keys ([`src/ui/deviceSettings.ts`](ui/deviceSettings.ts)), outside the save.

## Phone

The production build writes `/sw.js`, the kit's router service worker scoped to
`/`, and the build's manifest and pointer under `/.game-kit/`. The manifest lists
every file with its SHA-256 and size: the game page at `/play/`, the build output
it loads, the web app manifest and its icons, every file under `public/art/`
except `app-icon/`.
Each update group ([`src/build/precache/precachePlugin.ts`](build/precache/precachePlugin.ts)) ships
as a gzip archive at `/.game-kit/group-<sha256>.bin`, served as emitted without
HTTP coding. `/.game-kit/build.json` is served
`no-store`, and each manifest and group archive as immutable (Game Kit's
`GAME_FILE_RULES`, written by `securityHeadersPlugin` in [`vite.config.ts`](../vite.config.ts)).

The page's launch ([`src/pwa/index.ts`](pwa/index.ts)) runs from the boot shell
before the game module downloads. A production launch requires Service Worker,
Cache Storage and `DecompressionStream`; without one of them the page shows the
kit's unsupported error with no Retry. A first visit installs the complete build
under the one loading bar, verifying each file, then plays from the cache; a
failed download shows Loading failed, and Retry resumes from the files already
stored. Where the browser refuses the router or storage is full, the install fails
the same way, with Retry. The router downloads nothing: it serves each window its build from the
cache. Later launches play at once and check the pointer in the background, at
launch, on resume and on entering or leaving the start screen; an update fetches only the changed files and stages them
apart from the active build. A complete staged build activates silently at the
next launch, before game construction or save access. When staging completes
during a session, the Update now card shows on any screen and pauses play:
Update now closes the card, saves, then switches with no download; Back, Escape,
the close X and Cancel continue play on the active build. An update staged while
required loading runs holds its card until that loading finishes. The landing page at `/` registers the router without installing,
so an app installed from it opens offline once the game has installed a build.
The page and router share one clean, full Git build identity; missing or dirty
identity rejects a production build.

The play page's lightweight HTML shell shows the existing ship and the kit's
pending loading bar before game modules download. The live bar shows the first
install's download and the boot reads as one value, and covers module and
save-read waits. Image
decoding keeps it pending until the prepared screen replaces the splash. A crash
during module download remains fenced when startup continues. Explicit Retry reloads
one document after a game-module import rejection or startup without a reclaimable
Phaser instance. Other required-file and first-install failures retry in place.
The reload preserves saved data and preferences and retains the normal launch/update
fences; it does not activate a build or modify asset URLs.

A loading bar along the view's top edge, above every other layer, shows the loads
the player waits for. The boot preload and a galaxy's art as its first flight
starts fill it left to right; it holds full for 250 ms and fades out over 150 ms,
then its element is removed. While an update stages in the background it fills
with the staging progress; Update now's switch and a forced update for a newer
save show a segment 30% of the width travelling across it until that work ends. Art loaded on demand
during play (scenery, rocks, ship parts, paint) shows nothing, and with nothing
waited for there is no bar. Its cream fill and ink track sit on a 1 px ink rule,
so it reads on every galaxy's field.

Home and the galaxy map load the jump they offer ahead of it
([`src/game/sceneAhead.ts`](game/sceneAhead.ts)): the galaxy Continue opens,
with the art around Ada and the parts of the flight's first frame, or the
galaxy selected on the map. Loading starts once the choice has stayed the same
for 300 ms with the page untouched and its own files in, takes at most 3 ms of
a frame and nothing in a late one, and shows no bar. Another choice, or
leaving, drops what has not started, and one galaxy loaded ahead but not flown
keeps its textures at most. The jump queues only what is left, so it is the
same with none of the art here. Once a file fails, loading ahead stops until
another choice or a touch, and the jump asks for the missing files again. A
hidden page and a browser that asks to save data load nothing ahead.

From the tap on Jump until the warp covers the map, each frame gives 6 ms to
the new galaxy's world, and once that is done, to one part of its first frame.

A jump's warp covers the new flight for its first frames, and those spread the
work of drawing it ([`src/game/coveredArrival.ts`](game/coveredArrival.ts)):
the flight, its backdrop and its outlines first draw one frame after another,
and art made once is made one piece a frame. 60 ms before the warp opens the
flight draws in full, whatever is left, with the landmarks, debris and trails
whose art is here: they load before a galaxy's other sheets. Reduced motion
covers too few frames for this, so its first frame draws everything.

Both pages link `/manifest.webmanifest`, which installs the game at `/play/`.
The build writes each icon in `src/build/pages/icons.ts` again under a content-hashed
name in `/assets/` and points the built pages and manifest there, so a redrawn
icon reaches an installed app; the source pages and manifest keep plain URLs.
`src/pwa/index.ts` exposes the install state, its change listener, the install
prompt and the browser whose own menu installs the game (iOS and Firefox for
Android). The dev server registers no service worker. The landing page's
Install button runs on `src/entry/landing.ts`, which loads only the kit's
install and launch modules: it shows while the browser can install the game, and
opens the browser's prompt or that browser's menu steps.

## Dev tools

- **Cheats:** the browser-tab cheats are defined in [gameplay/cheats.md](../gameplay/cheats.md)
  and implemented in [`src/ui/cheats/cheats.ts`](ui/cheats/cheats.ts) and
  [`src/model/cheats.ts`](model/cheats.ts).
- **Launch worlds:** `ADA_LAUNCH_SEED=<n>` replays tests in another launch-seed world
  on demand, through the launcher's `exec` form in
  [isolated checks](../docs/reference/development.md#native-commands-and-make); the test
  category runs only the default world.
- **Pacing:** [`tools/pacing-sim.ts`](../tools/pacing-sim.ts) simulates Stardust
  pacing headlessly for Gameplay review. `--galaxy` takes 1 to 6. Only Sunflower,
  Cartwheel and Whirlpool have route guard fights, and Andromeda and Phantom have no
  measured typical income, so no pacing target.
- **Layout:** [`tools/layout-dump.ts`](../tools/layout-dump.ts) dumps every computed
  UI layout result as canonical JSON.
- **Browser smoke:** [`tools/browser-check.mjs`](../tools/browser-check.mjs) runs
  [`tools/browser-smoke.mjs`](../tools/browser-smoke.mjs) against a gated build; see
  [check commands and evidence](../docs/reference/development.md).

The shield's lighter outer pill contains one opaque dark rectangle behind both
bars. The main border has the same gap to the dark rectangle's top, left and
right as the gap from its bottom to the cream moving fill and from that fill's
bottom to the dark rectangle's bottom. The recharge fill spans the main border's
outer left and right edges at capacity. The main fill keeps its inner inset, and
each fill's current progress remains independent. The icon
retains its field-dependent outline. Shield timing and meter semantics are unchanged.
