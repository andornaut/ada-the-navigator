# Development

Commands, checks, the container profile, CI and browser checks. Use the
[development guide](../guides/development.md) to start a local checkout and [delivery](delivery.md)
for the gate, the hosted workflow and deployment. The
[summary](../summaries/checks-and-delivery.md) gives the reasons behind the checks.

## Native commands and Make

The npm `build`, `check`, `lint`, `test` and `typecheck` scripts call the recipes
in `tests/container/check` directly.
`npm run test:game-kit` launches the isolated profile through
`tests/container/run`. Only `typecheck` and `bundle` can run outside the check
container: `npm run check`, `npm run lint` and `npm test` exit 2 on the host and
name the Make command to run instead. `npm run build` and `npm run typecheck`
need the dependencies installed first and exit 2 without them. Local admission (`tests/container/admit`) requires one-minute load below twice
the CPU count and otherwise exits 75. The container limits are
four CPUs, four test workers and 4 GiB of memory.

| Command                                | Work                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------- |
| `npm run check`                        | `check`: `lint`, `test` and `build`, in `CHECK_TASKS` order             |
| `npm run typecheck`                    | `typecheck`: TypeScript alone, runnable in a plain Node container       |
| `npm run lint`                         | `lint-only`: ShellCheck 0.12.0, Prettier, ESLint and Markdown lint      |
| `npm test`                             | `test`: Art inventory, Vitest (up to four workers), and art tool tests  |
| `npm run test:game-kit`                | Five Game Kit consumer suites in the isolated container                 |
| `npm run build`                        | `bundle`: Vite, writing the Build Output `.cloudflare/output/v1/`       |
| `make check`                           | Complete container profile, the default Make target                     |
| `make lint`, `make test`, `make build` | Optional aliases for this repository's categories                       |
| `make typecheck`                       | `typecheck` in the check container, the first delivery gate step        |
| `make smoke`                           | `test:boot`: the three boot smoke suites, the second delivery gate step |

`typecheck` covers `tsconfig.json` (the game, `cloudflare.config.ts` and
`vite.config.ts`) and `tsconfig.node.json` (`art/build.ts`, `art/tools/` and
`tools/`).

Hook verification creates its own scratch Git repository and preserves the
caller's working files and index. `--output <proof.json>` selects explicit hook
evidence; the default output remains in owned scratch. The container's `lint` category is
`typecheck`, the hook proof and `lint-only`; its `build` category is `bundle`.
The recipes hold the direct commands the container and the npm scripts use;
the pinned Prettier, ESLint and markdownlint tools run through the
`lint:node` and `lint:markdown` package.json scripts that own their pins.

The test category runs the suite once, with every test case on a pinned
launch-seed sequence (`src/testSetup.ts`), and runs no routine alternate-world
pass. Contract and property tests and the fixed acceptance batch pin
seed-dependent behaviour. The check recipes do not forward `ADA_LAUNCH_SEED`,
so replay a specific world on demand through the writable launcher:

```bash
tests/container/run exec env ADA_LAUNCH_SEED=<n> \
  node node_modules/vitest/vitest.mjs run --configLoader runner <test files>
```

Test files share each worker's loaded modules unless they replace a module, a
global or the clock, which `src/build/testProjects.ts` reads from their source, or
are on its list of large files.
`src/testGlobals.ts` undoes a shared file's spies, freezes the game's data and
fails a file that leaves a global, the clock or the environment changed. It
cannot see a cache inside a module: a shared file calls a function that caches by
part of its arguments only with the arguments the game uses.

Default Vitest runs the pacing tool's bounded contracts. Run the full generation
parity sweep and scripted pacing assertions on demand in the isolated container:

```bash
make test ARGS='--mode pacing-review src/tests/pacingSim.test.ts'
```

The test category also checks the UI font subsets: `src/tests/uiStrings.test.ts` reads
every string the game page can set in AdaUI (the export `node tools/ui-strings.ts` writes
for the font producer) and fails on a character the shipped WOFF2 files do not map.

## Container profile and CI

The launcher `tests/container/run` builds the repository's custom
dependency-cache image from the explicit `tests/container/context` inputs.
`tests/container/Dockerfile` runs the checks on the Node.js version in `.nvmrc`,
locally and in CI, and its build fails when the pinned digest holds another version. The launcher requires a
`docker build` that offers `--resource` and `--ulimit` and exits 2 without them.
Read-only Make categories extract into `/work/source` on the existing `/work`
tmpfs.

`tests/container/run exec <command> [arguments]` runs one command in the
writable checkout, for example `node art/build.ts --regenerate world`. It
bind-mounts the checkout at `/opt/check/work` and a scratch tmpfs at
`/opt/check/scratch` (`TMPDIR`), so Node resolves the image's locked
`/opt/check/node_modules` from sources and their temporary copies. The same
image directory is mounted read-only at the checkout's `node_modules` (a Docker
image mount, Docker Engine 28 or later), so checkout-relative reads such as
`node_modules/@andornaut/game-kit/package.json` resolve the locked
dependencies. It masks any host `node_modules` directory; a symlinked one is
refused. When the directory is absent, the launcher creates the empty mount
point and removes it after the container exits. The command runs as the host
user with bridge networking, after load admission, without the check recipes.
Git metadata is masked. A `container-exec-active` marker in the Git directory
blocks other launcher runs until the container is confirmed absent.

A launcher run that finds the marker, or cannot confirm its own container is
gone, exits 125 and prints the marker path. The marker's `state` file names
the run and its scratch directory. Run
`docker ps --all --filter label=project.check.run=<run>`: while it lists a
container, keep the marker; once it lists none, remove the marker directory
and that scratch directory.

Ctrl-C, `TERM` or `HUP` stops a launcher run: it removes its container and
exits 130, 143 or 129.

Make exports the category list, build/test output paths and resource admission
callback. The launcher calls `tests/container/admit` before every image and
category start, with a five-second limit. It preserves revision, source hash,
dirty inventory and `SOURCE_DATE_EPOCH` provenance, and rejects changed source.
Unfiltered `make test` and the test phase of `make check` use one container
for the shipped art inventory and the unit and art tool suites. The inventory
checks exclusive ownership, missing and extra files, nonempty regular files,
JSON syntax and that the art receipts match their inputs and outputs. The test suites check runtime art contracts and font coverage.
Focused runs execute the named tests without the aggregate inventory.

The unfiltered test stage has a 600-second wall-clock deadline after
dependency provisioning. It covers container setup, shipped Art validation,
and all routine tests in both local and hosted checks. A timeout fails the test
stage. The launcher logs its monotonic elapsed time and preserves any
lower configured limit. Lint and the production build are separate stages.

Use `tests/container/run test:art SET...` for deterministic verification of
[affected art sets](../../art/README.md#rebuild-and-verification). Omit the sets
for an explicit full rebuild comparison.
`CHECK_MEMORY` can lower the 4 GiB limit for the image build and check container.
`make check` exports no artifacts. Explicit `make build` exports `.cloudflare/output/v1/`;
explicit `make test` exports only configured
`TEST_OUTPUTS`, empty by default. Exports validate and replace ignored generated
paths, removing stale content.

The `Test` workflow (`.github/workflows/test.yml`) runs on every pushed branch
and on pull requests to `main`. `Lint` runs `make lint` for every change.
A successful delivery admission on the exact main push selects
`make test`, and the [protected delivery producer](delivery.md#hosted-delivery-workflow)
owns `make build` and the production artifact. Other pushes, pull requests,
and a failed or inconclusive admission probe keep `make test build`.

The `Changes` job compares a push with its previous commit, or a pull
request with its base. `Test` reports as skipped for a verified, nonempty
diff entirely under `docs/`. A forced push, a new branch, a manual run,
a base that is not an ancestor or a failed `Changes` job runs `Test`.
Both Make jobs set up Node.js from `.nvmrc` and use pinned Docker and Buildx.
`tools/ci-evidence.mjs` records the command, exit code and source fingerprints.
On stderr, it logs a `ci-evidence` event with each action's elapsed time, and
`tests/container/run` logs a `source-snapshot` event for the source snapshots
taken before and after the checks.
Both jobs retain their logs and receipts as CI artifacts. A successful
`make test build` also retains the verified Build Output copy as `build-output/`. `AI attributions` is a separate
workflow.

See [container compatibility](container-adoption.md) for runner boundaries.

The source Dockerfile's `toolchain` stage pins its Node.js image and ShellCheck
0.12.0 by digest. The default `check` stage adds the locked dependencies
(`npm ci --ignore-scripts`) and the inner dispatcher; Make and
`tools/checks.mjs` build it on demand. Native and Make lint both use
`lint-only`, including ShellCheck. No runtime download provisions ShellCheck.

## Detached receipt compatibility

Use the Node.js version in `.nvmrc` (or another that `package.json` `engines`
allows) and Docker. The orchestrator
runs on the host; hook verification, lint, type checks, tests and builds run
inside Docker.

```bash
node tools/checks.mjs start all
```

This starts a detached container and prints its name. The mode defaults to
`all`, also with `--ci` alone. Collect it after completion:

```bash
node tools/checks.mjs collect ada-check-UUID
```

Replace `ada-check-UUID` with the printed name. Exit 75, with one line on
stderr, means it is still running; collect again at the next review boundary. Other nonzero exits mean failure.
Evidence is copied into `.check-results/<name>/` before the completed container
is removed. Logs, exit status and source fingerprints remain there for review.
A changed fingerprint invalidates the result.

Startup failures record the container name, confirmed ID and recovery instructions
in `.check-results/<name>/startup.json`. Only an owned container confirmed never
started is removed automatically. Running or uncertain containers are retained;
follow the recorded collection instructions before retrying.

`start` first builds the Make profile's check image from `tests/container/context`
and `tests/container/Dockerfile`, after `tests/container/admit build-image`, with
the same build limits and per-repository `local-check` tag as the launcher, so Docker
reuses Make's layers. The image supplies ShellCheck and the locked dependencies;
the container runs without a network and copies source into writable `/tmp/work`
scratch. `startup.json` records the image ID. The `lint` mode dispatches inner `lint`;
`all` dispatches inner `lint`, `test` and `build`. This includes hook
acceptance/rejection, types, the full tests and the build.
All categories invoke `tests/container/check` directly, without Make or Docker
inside the container. Its recipes are the only category command source.
Published kit API coverage belongs to the application tests.

Containers use UID/GID 19001, the checkout supplemental group, `HOME=/tmp`,
four CPUs and a four-worker test limit. The checkout mount
is read-only. The container layer is disposable writable scratch. An explicit source-file allowlist is copied to writable `/tmp`
scratch; Git metadata, nested worktrees, dependency directories, instruction
files and credential files are excluded. Host files receive no writable mount.
Logs and build outputs leave through `docker cp`. The gate copies the Build
Output `.cloudflare/output/v1/` into evidence as `build-output/` for the bus and
the browser harness. It passes the checked
revision as `CHECK_REVISION`; the inner checks build with it as
`WORKERS_CI_COMMIT_SHA` unless the environment already sets it, so the build
names its commit without Git metadata.

Local starts run `tests/container/admit` first and are refused when it rejects. `--ci` skips only
this local resource check and requires `GITHUB_ACTIONS=true` plus
`RUNNER_ENVIRONMENT=github-hosted`.

Do not change source between start and collect. Fingerprints include allowed
source content and Git's dirty-file inventory before and after the run.
Unsupported source paths cause a refusal and must be reviewed before being added
to the allowlist.

## Removing old evidence and images

Remove only what this repository's checkouts made, and nothing while one of their runs is live.

| Remove                     | First confirm                                                                                                                                                                | Then                          |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| A collected run's evidence | `docker ps --all --filter name=ada-check- --filter name=ada-browser- --filter name=ada-captures-` does not list `<name>`, and no uncollected browser run was started from it | `rm -r .check-results/<name>` |
| The shared check image     | `docker ps --all --filter ancestor=<tag>` lists no container                                                                                                                 | `docker image rm <tag>`       |

All worktrees share one `<tag>`. This command prints it from any of them:

```bash
printf 'local-check:%s\n' "$(printf '%s' "$(git rev-parse --path-format=absolute --git-common-dir)" \
  | sha256sum | cut -c1-16)"
```

`docker image rm` without `--force` refuses an image a container still uses. The
next launcher run rebuilds the image. A dependency change moves the tag, and the
host's scheduled image prune removes the untagged image it leaves.

## Browser smoke checks

After collecting a successful `all` gate, use its evidence directory
containing the Build Output copy `build-output/`, whose
`workers/default/assets/` the preview serves:

```bash
node tools/browser-check.mjs start .check-results/ada-check-UUID
```

Replace `ada-check-UUID` with the collected gate name. The browser harness
requires successful gate evidence with a stable fingerprint matching the current
source. It prints an `ada-browser-UUID` name; collect that run with:

```bash
node tools/browser-check.mjs collect ada-browser-UUID
```

Exit 75, with one line on stderr, means the browser is still running. A run fails after 900 seconds
(`tools/smoke-limit.mjs`), and its preview server stops 30 seconds later.
Collection saves browser and preview
logs, browser evidence and `verification.json` in `.check-results/<browser-name>/`
before removing the browser and preview containers and their internal network.
Evidence includes `desktop.png`, `phone.png`, `events.json` and `result.json`.
`webgl-limits.json` records the browser's WebGL `MAX_TEXTURE_SIZE`, and the
smoke fails below 2048, the edge every art sheet fits.
Both the source fingerprint and built-artifact hash must remain unchanged.

The harness uses a local static preview and Playwright in isolated containers,
with UID/GID 19001, the checkout supplemental group, `HOME=/tmp`, at most four
CPUs per container and read-only source/artifact mounts. The preview runs on the
gate's check image, recorded in its `startup.json`. Fetch
`mcr.microsoft.com/playwright/mcp:v0.0.83` before starting. Browser starts obey the
same local load restriction as the source gates.

The production launch requires a service worker, so Chromium treats the plain
HTTP preview origin as secure (`launchBrowser` in `tools/browser-support.mjs`).
A run fails on every failed request except an update group archive
(`/.game-kit/group-<sha256>.bin`) aborted by a page closing mid-download.

### Layout views

Layout is verified in two views, defined in `src/testing/deviceViews.ts` and
shared by the unit tests, the smoke and the capture sets. Logical size depends
only on the aspect ratio (`s = min(cssW / 720, cssH / 360)`), so the 2:1 view is
the smallest logical view any screen gets. The notched phone is the narrowest
usable notched iPhone in landscape, with that device's real safe-area insets.

| View            | CSS viewport | Device pixel ratio | CSS insets (left, right, top, bottom) | Logical view | Logical insets         |
| --------------- | ------------ | -----------------: | ------------------------------------- | ------------ | ---------------------- |
| `720x360`       | 720 × 360    |                  1 | none                                  | 720 × 360    | none                   |
| `874x402-notch` | 874 × 402    |                  3 | 62, 62, 0, 21                         | 782.69 × 360 | 55.52, 55.52, 0, 18.81 |

The views are Game Kit's `layoutViews("landscape", SCREEN)`. The game reads
safe-area insets only from the page frame's `--inset-*` (Game Kit
`followFrameInsets`), and HUD and edge controls clear their edge offsets (left
and right both the larger side inset). The Kit FPS readout reads
`env(safe-area-inset-*)` directly. A check that needs the notched phone's
insets opens its viewport and emulates them with `setFrameInsets`
(`tools/browser-support.mjs`), which sets `--inset-*` on `<html>` and overrides
`env()` through Chromium's `Emulation.setSafeAreaInsetsOverride`. The checks
open the notched phone at its device pixel ratio 3: a capture set's context
takes at least that ratio at its viewport, so a set that asks for 2 device px
per CSS px gets 3 there, and the smoke's long-lived page switches to it with
`setDeviceView` (`tools/browser-support.mjs`). Checks that read screenshot
pixels convert by the crop's device px per CSS px. "The notched phone" below
means that view with its insets and ratio.

### Art review captures

Art's review screenshots run separately from the gating smoke, against the same
gate evidence and in the same containers:

```bash
node tools/browser-check.mjs start --captures .check-results/ada-check-UUID [set ...]
node tools/browser-check.mjs collect ada-captures-UUID
```

The run (`tools/browser-captures.mjs`) has its own 120 second limit, so name a
few capture sets per run. A `job-copy` set takes about a minute, so name one per
run, and name one `pressed` view per run. An unknown name fails and lists every set.

Each fixture is a canonical save. The flight is held still until every enemy
and rock in view draws Art's frames (`data-enemies` and `data-asteroids` on
`#game-status`). Frames are then taken at stepped times on a paused page clock.

Every run fails on a page error, a failed request, an error response or a
fixture that never draws Art's frames. Many sets also assert the conditions
listed with them below. Art reviews the images.

Unless a set names other views, "both views" below means `720x360` and the
notched phone, and `<view>` in a name is `720x360` or `874x402-notch`.

With no set named, the run takes these four:

| Set        | Captures                                                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `heavies`  | The heavies by mount tier, the salvaged heavies with every weapon destroyed, the enemy weapons at full and reduced motion, and the upgrade pickup's climb |
| `rocks`    | Galaxy one's rock spin and footprint overlay                                                                                                              |
| `keylines` | The light-field keylines                                                                                                                                  |
| `hub`      | Cartwheel's hub over its keylines, at 1280x720 and on the notched phone                                                                                   |

Most other sets are in `tools/browser-captures-batch.mjs`. These take the visible
art: `fleet`, `fleet-tops`, `fleet-craft`, `hostile`,
`stations-sunflower-cartwheel`, `stations-whirlpool-needle`,
`stations-andromeda-phantom`, `pickups`, `landmarks`, `needle`, `craft`,
`backdrops`, `ship`, `weapons`, `weapons-flat`, `effects` and `controls`.

#### Enemies and combat

- `escort-formations` lets the game's own formation code place Sunflower's
  growers guard frigate with its support fighters, Andromeda's nearest hostile
  station with its swarm defenders and a Phantom wreck's platform with its swarm
  drones, at both views. It saves each capture's escort count in
  `escort-formations.json`.
- `ambient-capital` takes Needle's Manta dreadnought and Phantom's Forked
  fortress on the notched phone, each in an ambient pack with three interceptor
  escorts, two frames 1 second apart.
- `enemy-ranges` releases a Phantom battle of fifteen ships holding their
  ranges, four frames 1.5 seconds apart, at 1280x720 and on the notched phone.
- `station-defeat` destroys Andromeda's nearest hostile station and takes its
  first bursts, main burst, separated sections and released Stardust at both views.
- `enemy-facing` releases a fighter crossing past Ada, a fighter pulling out of a
  burst, a fighter strafing in its band, a frigate turning away while its turrets
  fire astern and a retaliator holding its band with its nose on Ada while its
  launcher fires.
- `keep-moving` releases an idle pack of three retaliators sharing one home, a
  fighter returning home and a Mining Freighter beside a large rock, six frames
  300 ms apart.
- `ship-motion` releases an engaged swarm craft hidden behind a large rock in a
  roomy Sunflower field as it clears its line of fire, keeps its nose on Ada
  through a brief loss of sight and fires, fifteen frames 300 ms apart.
- `heavy-front-lasers` releases Sunflower's frigate and capital and Phantom's
  flagship cruising nose on to Ada at two headings with only the front Laser
  armed, then each with that port destroyed, four frames 150 ms apart.
- `enemy-weapons` releases a Cartwheel retaliator, Phantom's frigate, capital and
  flagship, both Phantom platform variants and Andromeda's hostile station nose
  on to Ada with every weapon firing at its galaxy's level, each 450 ms in, whole
  and close up.
- `enemy-weapons-battle` takes a Phantom interceptor closing nose on inside
  engagement range, whole and close up, then a busy Phantom battle.
- `enemy-hull-bars` takes Sunflower's and Phantom's engaged frigate and capital,
  with no rock within 600 world units, with their hull bars at two headings each,
  and each view again without its heavies (`-field`). It fails unless each bar's
  ink sits 3 logical px, within 0.5, above the first pixel the heavies change.
- `enemy-missiles` holds the enemy Rapid and Heavy Missiles, each at two headings,
  still on Sunflower and Phantom, with a close-up of each.
- `enemy-render-scale` places a pack of three fighters under a plain id beside one
  under a rolled ambient pack's id at 844x390, 2 device px per CSS px, for review
  that every hull draws with its jets.
- `enemy-render-cost` places six rolled packs of three fighters at the same view
  and saves the wall time the page takes to run 60 frames of its clock, five
  times after a warm-up, in a fixture file.
- `hostile-tops` takes each family's hostile station still and with a pod and the
  dome firing, and the Claim platform still and with both guns firing, at 2 device
  px per CSS px with a close-up of each.
- `mines` takes three mines beside their ship on Cartwheel and Phantom, eight
  frames 120 ms apart through a pulse.
- `boss-moves` takes the flagship's engine flare into its charge and Broad Wing's
  dark flight from its warning to its return. `boss-moves-reduced` takes the same
  with reduced motion.
- `boss-markers` takes the edge markers of Cartwheel's carrier and Phantom's
  flagship among their escorts and a route guard at both views.

#### Flight and HUD

- `course-clock` shows Needle's ring course clock with every weapon at both views,
  before a first best time and mid-run. It fails if the clock leaves the top row
  or touches another HUD part.
- `markers` takes the edge markers of an identified enemy, heavy, route guard and
  hostile station, and of an enemy Ada has only sensed, marked as an enemy, on
  Cartwheel's light field and Phantom's dark field, with Phantom's flagship as the
  story's target there. It then takes Phantom's field with Ada, a fighter, a
  frigate, a plain and a crystal rock, the pickups and the edge markers at once,
  each in its ink edge.
- `zone-markers` takes the markers of an ore field, a mined-out one and a search
  area with nothing tracked, from inside each and from beyond the screen, at both
  views, and the mined-out field on the map.
- `sense-range` takes flight and the Local Map after Ada flies east for 60 seconds
  in a fresh Sunflower game, on the notched phone and at 1280x720, with the map
  also at its largest and smallest scale.
- `weapon-selected` (1280x720) and `weapon-selected-720` (720x360) take the weapon
  HUD on Sunflower and Phantom with Rapid Missile selected, focused and pressed,
  Multi-Laser focused and every disc disabled, in normal and forced colors.
- `final-level-hud` takes the HUD and the Ship card with every upgrade at its last
  level, at both views, and the card again in forced colours.
- `phaser-ring` fires the Phaser right and up-left with a close-up of its root, then
  takes the weapon HUD at 1280x720 with each weapon equipped in turn in Sunflower
  and Phantom, and the change to Laser after the last round. `phaser-ring-720`
  takes that weapon HUD at 720x360.
- `palette` (720x360) and `palette-notch` (the notched phone) take the meaning
  colours: a refused Shop confirmation, flight with the shield low, threat marks on
  Phantom's dark field, and Needle's next ring gate at a go, caution and too-fast speed.
- `resources` takes the Stardust and ore pickups on a dark and a light field, then
  their icons on the Ship card, the station welcome, Shop, its purchase
  confirmation, Jobs, Trade, and the Quests list and detail.
- `approach-ring` takes Ada 150 and 170 world units from the centre of Sunflower's
  station, inside and outside Talk range, where Use offers Dock.
- `use-proximity` takes the notched phone: Ada in open space after closing the
  growers' question at the growers, where Use offers nothing, then Ada 150 world
  units from Sunflower's nearest station, where Use offers Dock.
- `ada-0602-galaxy-warp` jumps from Galaxies to Whirlpool at 720x360 and takes the
  ignition, the full cover, both flashes and the arrival. It fails unless the chart
  and the flight each flash once, in that order, at different points under opaque
  cover. `ada-0603-warp-landmarks` takes the same jump with three rocks at fixed
  places around Ada, at 2 device px per CSS px.
- `ada-0388-polish` takes the Menu disc, the Settings close X and the Pause disc
  enabled and disabled, and the Ship card's disabled empty Carrying and Towing rows.

The nose sets (`nose-laser`, `nose-scattershot`, `nose-multi-laser`,
`nose-rapid-missile`, `nose-heavy-missile` and `nose-phaser`) fire one weapon into
open space at headings 0 to 56 of 64 in steps of 8: Ada's idle hull, then the first
four frames after the trigger.

#### World objects

- `crystal-rocks` lays plain rocks beside small-crystal variants of the same shapes
  at game scale in each galaxy outside Cartwheel, every variant in one of them, and
  Cartwheel's first ore field, each rock full of crystals.
- `ore-field-labels` takes a tracked ore field with its rocks and mined out.
  `ore-field-dust` takes the field in both states from its middle and its edge, at
  both views.
- `asteroid-density` takes the generated rocks around one open point in each
  galaxy, in route order. `asteroid-clumps` takes the same open point in each
  galaxy, then a close-up with the largest clump generated there just above Ada.
- `lamp-lanes` takes Andromeda's lamps at both views: the first one dark, a lit one
  with Ada in its light and the middle one with its drones.
- `ring-gate-axes` takes Ada mid-gate in two of Needle's practice and Eye ring
  gates whose authored frames (chosen by each gate's projected `gameAxis`) lie
  furthest apart, at 2 device px per CSS px with a close-up of each.
- `ring-speed-signs` takes the next ring's speed sign in its green, yellow and red
  bands.
- `landmark-kinds` takes Ada beside the nearest of each galaxy's own two landmark
  kinds. `charting-line` takes her crossing the charting circle in each galaxy.
- `placements` takes the salvage beacons, Whirlpool's nursery beacon and
  Andromeda's spare beacon after their reveal, at 2 device px per CSS px with a
  close-up of each.

#### Ada's ship and icons

The ship-fix sets run at 2 device px per CSS px, each view with a close-up of
Ada's canopy, tail and plume roots.

- `ship-fixes` takes the start screen. `ship-fixes-l`, `ship-fixes-m` and `ship-fixes-s` take her
  plumes at 1, 0.6 and 0.25 of her top speed, forward and in reverse, at headings
  0, 16, 32 and 48 of 64: eight fixtures per set.
- `ship-keyline` takes her one ink keyline round hull and plumes: her forward
  plumes at those headings at 0.6 of her top speed in Sunflower's light field and
  Phantom's dark one, then the start screen ship and the Galaxy Map ship.
- `ship-shape` takes her flight at headings 0, 16, 32 and 48 at 0.6 of her top
  speed, the start screen, the holodisk moment's first page aboard, with Art's
  frames over the start screen's ship, and the aboard page after it, which draws
  the ship alone, each ship view with a close-up of her canopy and tail.
- `holodisk-icon` lays the served holodisk item icons at their own size and at 8
  times on the ink chip and on cream.

#### Map

- `map-ring` selects a charted landmark on the Local Map in Sunflower and Phantom
  at both views, then Sunflower's two landmarks at three other offsets from Ada,
  which place the chip on other fractional pixels. It runs at 2 device px per CSS
  px (3 on the notched phone) and saves each page and a close-up of the selected
  chip. `map-ring.json` holds the offset of the outermost pixel in the selection
  lime left, right, up and down from the chip's centre. The set fails if a
  direction has no lime, if the lime's radius on either axis is more than 1 logical
  px from 13, or if selection changes the chip's size.
- `map-selected-faces` takes the Galaxies markers for a locked galaxy, Earth and a
  numbered galaxy, and a tracked Local Map place, at rest, selected and focused, at
  both views in normal and forced colours. It fails if selection resizes a face or
  lacks the selection fill, if the tracked indicator overlaps the header, or if a
  drag moves two places by different amounts.
- `map-tracked` takes the HUD and the Local Map with a story, job and manual track
  and with none, at both views, and fails unless each map marks exactly the
  tracked chip.
- `map-repeat` takes the repeat badge at 800x360 on the edge marker and map chip of
  an outpost offering the supply run, then of Cartwheel's hub with a posted lead,
  and the hub again in forced colours.
- `map-leads` takes a station with a posted lead at 800x360 on the map and in
  flight, then both in forced colours.
- `map-followups` takes Phantom's flagship at 800x360 as an edge marker and as the
  story chip on the map.
- `map-explored-sunflower`, `map-explored-cartwheel` and `map-explored-phantom` take
  flight and the Local Map at 800x360 at the start, along a route and after a wide
  loop. `map-poi-sunflower` and `map-poi-phantom` take the map after that loop and
  save its counts of stations, mapped places and exploration sites.
- `map-landmark-kinds` takes the landmarks of `landmark-kinds` on the Local Map at
  800x360, each charted and selected.
- `map-currents` takes Whirlpool's Local Map at 720x360 at its farthest, a middle and
  its closest zoom.
- `map-bounds` zooms the Local Map fully out at 720x360 in Sunflower and Phantom and
  drags it to each edge and corner.
- `story-spacing-sunflower` takes Sunflower's three known outposts on the Local Map
  at 1280x720, 1200 world units apart (`before`) and in the seeded layout (`after`),
  at the opening zoom and two steps out.
- `gk0124-shells` takes the Local Map at both views idle, panned, with a place
  selected and with its close X focused by Tab, then Galaxies with Whirlpool
  selected and with its close X focused. The map's close X then takes a press moved
  within the drag threshold, a press dragged off and back, a pan from the field
  below it released over it and a tap after that pan. `gk0124-shells-<view>.json`
  records whether the map stayed open after each.

#### Quests and jobs

- `quest-titles` opens Quest details at both views for the widest story titles
  (Cartwheel's carrier and regulars, and Needle's Practice Channel steps),
  Sunflower's tool kit, Hammer and spare parts steps, the return home in Cartwheel
  and in Sunflower with the next galaxy still locked, and an accepted posted lead.
- `quest-bodies` opens held jobs naming the widest known stations at both views:
  deliveries in Sunflower and Andromeda, whose routes put To on a second row,
  Sunflower's widest supply run and Needle's ring course with a best time.
- `quest-tracking` takes Sunflower's story step and a survey at 800x360: flight, the
  Quests list, both details with Track pressed on the survey, and flight again.
- `quest-tracking-label` presses a tracked search's edge chip and its label at
  800x360, with the target off and on screen. It fails unless both open the same
  quest, Track and Untrack keep the details open and the marker goes when tracking
  stops.
- `chart-sales` takes Quests, the station welcome and flight after Undock at 720x360
  with two charts sold (`before`) and unsold (`after`). `chart-track` tracks an
  unsold chart's sale on the notched phone, then takes the list, flight and the map.
- `quest-handover` takes the two deliveries that hand over a holodisk, Sunflower's
  spare parts and Andromeda's beacon parts, at both views.
- `job-completion-dialogue` completes a survey with Use at 800x360 and takes the
  completion line with its issuer's portrait.
- `repeatable-labels` takes the Repeatable mark at 800x360 on the supply run's offer,
  the hub's mining contract row and the held supply run's Quests row.
- `target-card` opens Sunflower's nearest station's target details at both views in
  three cases, and fails on the conditions [below](#target-card-checks).
- `activity-keep` takes a held supply run's Talk at Sunflower's workshop, Rivet's
  objective with Drop and Keep activity, at both views (`activity-keep-<view>.png`).
- `salvagers-yard` plays Sunflower's tool kit hand-off at 800x360 on a touch device:
  the map with the food aboard, Use and Continue at the workshop, the map with the
  salvagers' yard revealed and selected without a Travel action, and the yard's
  tracked edge marker in flight.
- `rescue-delivery` opens a pending Sunflower seed-pod tow on Continue. Touch and
  keyboard Deliver exercise the normal and reduced-motion effects, the receiving
  contact and reward, and Dock returning at the receiving station.
- `jobs-board` opens the hub's Jobs page on a full board (a held job, the mining
  contract, a posted lead and three offers) at 720x360 and 1280x720, and fails when
  the pane shows other than the first four rows or clips one.
- `jobs-active-padding` compares the held job's row with a busy one at 1280x720 and
  720x360. It fails if
  their text clearances differ by 1 logical px or more, if the held row lacks its
  teal outline, or if the busy row's action is not refused.

`quest-titles` and `quest-bodies` save `<set>-<view>-<fixture>.png` and
`<set>.json`, with the scroll body's client and scroll heights and each route's
box, endpoint press areas and arrow. They fail on any of these:

- a title over its line limit (one, or two in `quest-bodies`)
- a description over two lines, or a described step without its description
- a reward without objective rows off the box's middle
- a box that scrolls

`job-copy-<view>-<galaxy>` docks at the galaxy's nearest seeded station with its
chapter resolved. The board holds one offer of each job type the galaxy gives, each
with the longest item, landmark or destination its board can show. The set measures
the Jobs rows, each offer's Accept and Drop, a refused Accept and each job's Quests
detail. It then holds the galaxy's repeatable activity (Cartwheel's single-shipment
mining contract) and measures its row, Drop, a refused Accept and Quests detail.
`tools/browser-job-copy.mjs` counts each description and checklist item in its own
text column. The set saves `job-copy-<view>-<galaxy>.json` and fails on any of these:

- text over two lines or clipped
- a Jobs pane showing other than its board's first four rows
- a box on the page that scrolls
- a footer on more than one row

##### Target card checks

`target-card` opens the station's details outside docking range, as a held
delivery's tracked pickup (Quest, Untrack, Dock and Close) and as a tracked point
(Untrack, Dock and Close), and off screen as the same pickup with nothing tracked
(Quest, Track, Dock and Close). It saves `target-card-<fixture>-<view>.png` and
`target-card.json`, in logical px, which holds:

- the card, its title, each footer face and the natural face width of every label
  the card can show
- `titleWraps`, each station or landmark name the tracked badge moves to a second
  title line
- `widestThree`, the widest reachable set of three actions as one row

It fails on any of these:

- other footer labels, four faces off two rows or three off one
- a footer face not 48 high on one line, or a label wider than a grid column
- a set of three wider than the footer, or a body that scrolls
- a tracked badge missing when tracked, shown when untracked, other than
  `SPACING.markGap` after the title text or off centre with the title as one group
- a one-row footer (`row` in the JSON) not centred as one group, `BUTTON_GAP` apart
  with equal margins and Close last

#### Station pages

- `docked-payout-<view>` takes a chart sale's notice over the station welcome and
  Jobs, then flight after Undock. It fails if the notice covers the balances or the
  close X, takes a press or shows again in flight.
- `shop-rows` takes the hub's Shop at 300 and 2000 Stardust, at 1280x720 and on the
  notched phone, in normal and forced colours, with the Shield upgrade's details. It
  fails if the rows or details show the wrong level marks.
- `ada-0390-station-header` docks at Cartwheel's hub with 999999 Stardust and 9999
  ore at 1280x720, 720x360 and on the notched phone and saves the header's figures
  in a fixture file. It fails if the title breaks inside a word, takes more than two
  lines, overflows, meets the balances or leaves the card's centre.
- `ada-0642-station-pages-<view>` docks at Cartwheel's hub with its introduction due
  in Talk, before and after its galaxy's projects unlock, and takes each page the
  footer offers. Each saves, in logical px, the page's card, footer faces and the
  gaps between them, body, board panes (heading gap, row heights and gaps, text
  columns and cut lines) and every box that scrolls in a fixture file. They report
  against art/layout.md "Station pages" and "Job board row" without failing on a
  difference.
- `ada-0493-station-shops` (the notched phone) and its `-720`, `-1280` and `-1920`
  variants dock at Sunflower's four nearest stations and Cartwheel's hub for the
  first welcome, and take the welcome, the Shop and Jobs where the footer offers
  them. They save each station's footer actions and each pane page's body height,
  row clearance above the footer separator, inner width and panes in logical px,
  with every box that scrolls, in a fixture file. They fail if a station lacks Shop
  or Jobs, a pane page scrolls, a row overlaps the separator, a Shop's panes are not
  Gear then Ammo, or a pane departs from art/layout.md "Shop panes", with the inner
  width checked against its table.
- `ada-0494-projects-intro` docks by Use at Sunflower's nearest station at 720x360
  before its projects unlock and on the first docking after, saving the welcome and
  the Jobs page each time. It then saves each line of Astra's relayed projects
  message on the first flight after unlock, with the Projects page once shown. It
  fails if the footer shows a Projects tab before unlock or none after, if the Jobs
  tab and page do not read "Jobs" or the Projects tab and page do not read
  "Projects" and "Community projects", if the keeper's projects line shows before
  unlock or is missing after, or if a relayed line does not show.
- `station-footer-gap` docks at Cartwheel's hub at 1280x720 and on the notched
  phone, with the Shop's Gear pane holding four rows. On the welcome, Talk, Jobs,
  Trade and Shop it reads the drawn pixels between the separator and each footer
  button's top, and between the button's bottom and the card frame, and every box in
  the body that scrolls. The current page's own button is not read. It then reads
  the Ship card's footer for comparison and saves the figures in a fixture file. It
  fails if either gap of a Station button is more than 1 logical px from the
  layout's own value, anything in the body scrolls, or the Gear pane does not show
  its four rows whole.
- `station-welcome-fit` (the notched phone) and `station-welcome-fit-1280`
  (1280x720) dock at each galaxy's nearest station and Cartwheel's hub, whose title
  wraps to two lines, take the welcome and Talk, and fail if anything in either body
  scrolls.
- `station-welcome-longest` takes the welcomes with the most text, a first docking
  with the projects line and a chart sale, in both layout views, and fails if
  anything in the body scrolls.
- `shop-row-centring` docks at Cartwheel's hub on the notched phone and crops each
  control: the Shop's Gear rows Owned, priced, held pressed, focused and
  unaffordable, an ammo row, a job row, the footer's Talk and Undock, Undock pressed
  and disabled, the Paused card's Map, Resume and Resume disabled, and, at 720x360, a
  story page's compact Skip, shown over the choice that hides it. It reads each face
  from the drawn rows and each part from its box, with text from its first cap top to
  its last baseline, and every Shop and Jobs row's text lines against their text
  column. It saves the figures and fails if a part's centre sits more than 0.5 from
  its face's, or a line reaches past its column or overflows it without an ellipsis.
- `gc0063-station` saves in `gc0063-station.json`, in logical px, the footer faces, gaps, total width and span
  of the hub with its chapter resolved, the same footer with the Talk face and with
  the Projects face hidden in the page, and the title room (card, header, title,
  balances and close X), at both views. `gc0063-flight` saves in `gc0063-flight.json` the map's Quests,
  Galaxies and Back faces and the Ship card's rows with any box that scrolls or
  clips, for the ordinary and a populated inventory.

The two-button sets take their footers at 1280x720 and on the notched phone, in
normal and forced colours:

- `two-button-centre` takes the Restart confirmation, Drop and a job's Quests detail
  (Track and Back).
- `two-button-centre-station` takes Cartwheel hub's welcome topic list, its first
  topic's answer and a Shop purchase confirmation.
- `two-button-centre-paging` takes a first launch's storybook on its first page and
  the page after it, then the paged Achievements and Quests list. It fails unless
  Previous keeps its row's left edge, a linear Next its right edge, and each pager
  centres on the full footer with the primary Close at its right edge and any other
  action at its left.

The first two save their footer faces in a fixture file. They fail unless a
two-action footer centres its pair, the primary on the right `BUTTON_GAP` from the
secondary and the spare width equal on each side within the Kit's odd unit and a
device pixel, or unless the Station welcome keeps its services and Undock at the
footer's edges and the answer's Previous and Next at their row's edges.

#### Conversations and friend stories

- `claim-allies-<view>` takes Mica and Pip in the Captain Claim fight: the jump in,
  their slots, the fight, the arrival line, the jump out and the hub with and without
  Mica's ship. `claim-talk-<view>` takes each page of the talk that charts the
  carrier and fails if one scrolls.
- `ally-visits-<view>` takes a project's details with the longest new friend line,
  which fail if they scroll, the crane ship's first meeting, which fails if the
  speech box covers her, visit, farewell and jump out in Sunflower, and the nursery
  whale's song in Whirlpool.
- `growers-greeting` opens Clover's first greeting at Sunflower's growers in the
  Interaction card at both views, then its topic list again after the first topic's
  answer (`growers-greeting-<view>-return.png`) and after the story option
  (`growers-greeting-<view>-done.png`). It fails unless the first two lists offer
  their topics in place of Next and show no Previous.
- `place-tags` takes the place tag in the conversation box on four friend calls, Clover's,
  Elder Loom's, Mica's and Pip's, at both views. `place-tag-unknown` takes
  it on Astra's lead to a place still unknown.

The friend sets take each story at both views and fail if Quest Details scrolls:

| Set                | Story                                                                                                                                                                                                          |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `friend-sunflower` | Clover's, at Sunflower's growers: the offer, the Quests list and Quest Details, the pod at rest and towed, the arrival, the talk and the giant sunflower                                                       |
| `friend-cartwheel` | Mica's, from Cartwheel's hub: the offer in the Talk tab, Quest Details, the pilot's ship among its drones, the pilot's talk, the tow, the arrival, the hub's talk and the ship waiting behind the miner's      |
| `friend-whirlpool` | Marlo's, at the whale family: the offer, Quest Details, the calf following Ada, the dark Echo Stone, the talk, the swim home, Marlo's call, the lit stone and the smallest calf playing in front of the family |
| `friend-needle`    | Reed's, at Needle's Bobbin: the offer, Quest Details, Reed at the green flag and behind Ada, the talk, the bump at the last ring, and the ribbons with Reed's glider                                           |
| `friend-andromeda` | Pip's late letter: the offer, Quest Details, the first lamp, the drones at the middle one, the Last Lamp with Glim's ship, the talk, the ship on its way, and the lamp and the settlers' station afterwards    |
| `friend-phantom`   | The Admiral's ball: the offer, Quest Details, the glint in the search area, the ball aboard, the talk and the ball game beside the settlement                                                                  |

`station-talk-<view>` docks with an exchange due in Talk: Cartwheel hub's
introduction and docking approach, and Wick's arrival and owning-up exchanges at an
Andromeda settlers' station. It takes each exchange's first line, which offers its
topic list, the list again after the first topic's answer, and the list after the
story option. It saves these in `station-talk-<view>.json`, in logical px:

- the panel's fill, outline and edges
- its tab, portrait and words from the body's content box
- every choice and paging face, each choice label's line count and the choice column
- every box that scrolls

It fails on any of these:

- a first line that shows Next, or a list that shows Previous
- a panel that draws a fill or outline or leaves the body's content box
- a choice that wraps
- a choice column that is not its widest choice or paging row rounded up to a whole
  unit, capped at half the columns' room past the column gap
- paging faces other than two `SPACING.gap` below the last choice face, or outside
  the column
- a page with more than two choices beside Previous or Next, or three without
- anything that scrolls

#### Storybook

The story sets (`tools/browser-captures-story.mjs`) take each view: `base`
(720x360), `phone` (the notched phone), `desktop-960` (960x540), `desktop`
(1280x720) and `desktop-1920` (1920x1080). In this section `<view>` is one of those
in `story-scenes`, `story-glows` and `story-strips`.

- `story-scenes-<view>` continues a held story at each Earth story background's first
  page and records the shown background, the panel top and the canvas rect in
  `story-scenes-<view>.json` beside each shot. `story-scenes-<view>-a` and `-b` split
  it in halves to stay within the run's limit.
- `story-strips-<view>-0`, `-1` and `-2` each open a third of the story runs at their
  first page and record the run's measured panel tops by background in
  `story-strips-<view>-<part>.json`.
- `story-glows-<view>` takes each boarding rock glow's steps and the sleep page's
  glow.
- `story-pages` takes Whirlpool's and Cartwheel's two-choice opening pages and Ada's
  room at both views (`story-pages-<page>-<view>.png`).
- `story-calls-base` and `story-calls-phone` take every page of each story call in
  flight (`story-calls-<call>-<page>-<view>.png`).
- `story-resize` opens Sunflower's home resolution, a story page with choices, at
  1280x720 and resizes it to 720x360 on a paused clock, then the reverse, each after
  a fresh open at the size it reaches, and requires the resized text column to match
  the fresh one's width.
- `ada-0659-story-press` holds a story page's Next and a first choice pressed on the
  notched phone.
- `memory-celebration` takes the glow on each of Astra's holodisk pages on the notched
  phone, then the burst at set times. It fails if the words or the glow leave the
  view or the burst does not clear.
- `aboard-field` takes each aboard page type (an ordinary page, the holodisk moment at
  its last frame and the jump home) on Sunflower and Phantom on the notched phone and
  at 1920x1080, with each canvas rect and the ship's frame box on the aboard canvas in
  `aboard-field-<view>.json`. `aboard-field-phone` and `aboard-field-desktop-1920` take
  one view each.
- `aboard-field-cost` records the main thread's task and script time per frame on an
  ordinary aboard page and in flight in the same galaxy, at both views, in
  `aboard-field-cost.json`.
- `aboard-warp-close` continues into Astra's questions page at both views on a paused
  clock, stepped to the switch, and takes three frames of the closing warp disc
  converging on the aboard title ship (`aboard-warp-close-<1|2|3>-<view>.png`).
  `aboard-warp-close.json` gives each view's ship frame box and centre, the story
  panel and its text column in logical px of the warp's view, and each frame's time
  past the switch.
- `astra-questions` opens the first launch's questions page, reached from the page
  before it, at both views, and fails unless Previous and the Sit down primary share
  one row (tops within 1 CSS px) with neither face past the panel or the view nor its
  label cut off. It also opens the Outposts chapter's opening question and its first
  answer. Each page saves `astra-questions-<page>-<view>.png`. `astra-questions.json`
  gives each page's Previous and primary face boxes in CSS px, its panel's CSS box,
  and its text column, rule and choice column in logical px.
- `earth-previous` takes Previous at both views from the prologue's first page over the
  scene boundary to Grandma's farewell and the opening branch Ada came through, and
  from Astra's questions page, returned to after an answer, to the page before it. It
  saves `earth-previous-<run>-<page>-<view>.png` and fails on any other page.

#### Cards, focus and input

- `settings` takes Settings at both views, with Install offered and without, as
  `settings-<view>-<install|plain>.png`. It fails if the body or its rows scroll, a
  footer part sits within 8 logical px of a button, the button count is wrong or a
  difficulty choice does not change its note.
- `switch-disabled` opens Settings from the start screen's Menu, marks Sound (on) and
  Reduced motion (off) disabled as a disabled switch row does, and saves Settings at
  1280x720 and 720x360 at rest and with Aim, an enabled neighbour, focused. It fails
  unless each disabled row shows its switch's disabled frame, its title, note and
  state in `#9a96ad` and its icon as a `#9a96ad` mask, Tab, ArrowDown and ArrowUp from
  Aim never reach a disabled row, and each enabled row keeps its own frame, colours
  and icon.
- `ada-0659-svg-glyphs` opens Settings the same way at both views and saves it at rest,
  with the close X focused by Tab and pressed, and with the close X disabled beside
  disabled Sound and Reduced motion rows, each with crops of the close X and the switch
  column. `ada-0659-svg-glyphs-2x` and `ada-0659-svg-glyphs-4x` take the crops alone at
  2 and 4 device px per CSS px (3 and 4 on the notched phone).
- `ada-0390-achievements-insets` opens Achievements at 1280x720, 720x360 and on the
  notched phone and saves the content rect after the Kit's inward rounding, the card,
  the body and its rows in a fixture file. It fails if the list scrolls or does not
  show three rows.
- `update-card` opens the Kit update offer card through the real update path at both
  views. After the first install, the routed `/.game-kit/build.json` names a new
  version whose manifest lists the same files, so staging copies every entry by digest.
  Continue leaves the start screen, which asks for an update check, the page clock runs
  past the check cooldown and the card opens over the flight. It saves
  `update-card-<view>.png` with the card as it opens, `update-card-<view>-focus.png`
  after Tab and `update-card.json` with each footer button's box in logical px. It
  fails unless each button takes the width the Kit footer arranged for it, the two
  `BUTTON_GAP` apart, Tab keeps the focus on the card and Update now closes it.
- `focus-and-galaxy-action` takes Resume focused on the Paused card, Back on Settings,
  the Galaxies destination action with a short and a long galaxy name, a station's Talk
  choice and a purchase confirmation's Cancel and Buy. It fails if the longer name does
  not widen the action or a focused button lacks the Kit ring.
- `held-key-focus` holds keys as trusted key events, a press, three auto-repeats and the
  release, on a page (Settings from the start screen's Menu) and on a dialog (the
  storybook's resolution page, which asks a choice). A held ArrowDown or Tab must move
  focus on the press and on every repeat; a held Enter or Space must toggle a switch
  once and choose a story choice once. It saves the focus sequences and activation
  counts as `held-key-focus.json`.

The focus-ring sets take each control keyboard-focused at both views, in normal and
forced colours, the page and a crop 16 px around the control. They save the ring's
geometry as JSON and fail if the ring covers a label's text. Art reviews the ring
before and after a change to it.

- `focus-ring-home`: the start screen's Menu disc, the Menu card's Settings entry, and
  every Settings switch row, Back and the close X. It also saves
  `focus-ring-home-<view>-settings-fit.json`.
- `focus-ring-flight`: the Pause disc, a weapon disc, the Paused card's Resume and the
  Local Map's close X.
- `focus-ring-station`: the footer's Shop page button and the first row of each Shop
  stock pane, docked at Cartwheel's hub.

The focus-order sets compare the Tab order of each surface with its expected order at
1280x720 and 720x360, save `<set>.json` and fail on a mismatch:

- `focus-order`: the start screen, a first launch's storybook pages, Restart, the Menu,
  Settings, Cheats with its reset confirmation, and Achievements.
- `focus-order-flight`: the HUD, Paused, the Ship card and its detail cards, Quests and a
  job's detail, the Map and Galaxies.
- `focus-order-station`: Cartwheel hub's welcome, Talk, Shop, Jobs, Trade and a purchase
  confirmation, then Drop's confirmation at a Sunflower station.

The policy sets take each surface at 1280x720 and a small view, in normal and forced
colors. On every shown button they compare the computed paint unfocused and with
keyboard focus, and fail on a focus that adds no ring or that changes any other paint,
such as a fill or label colour.

- `ui-policy` covers the start screen and the Menu and Settings cards (Back focused, the
  Menu disc and close X disabled) at 1280x720 and 720x360, and a storybook page at
  1280x720 and on the notched phone. The page's copy is focused when it scrolls and has
  no Tab stop when it fits. On the notched phone the columns' room must be at the
  panel's inner width and the choice column no wider than the text.
- `ui-policy-flight` covers the HUD (the weapon and pause discs disabled), the Paused
  card, the Ship card's disabled empty rows, the map (its close X disabled) and
  Cartwheel hub's station pages, with the docking bay funded and no Stardust, at
  1280x720 and 720x360. In forced colors every line of the shop's locked packs must
  resolve to GrayText.

The pause-keyboard sets drive the keyboard alone at 1280x720 and 720x360, save their
results as `<set>.json` and fail on any miss:

- `pause-keyboard` runs in flight with two delivery jobs. Escape opens Pause. On the
  Paused card, the Ship card, Quests, the Map, Galaxies, Achievements, Settings, Cheats
  and its reset confirmation and the start screen's Menu, ArrowDown and ArrowUp (and on
  Paused ArrowRight and ArrowLeft) must reach every control in the order Tab takes,
  wrapping at either end. Galaxies leaves Left and Right to its chart. Enter or Space
  opens each surface from Pause, Space opens a Ship detail card, and Space and Enter
  each toggle a Settings switch once. Escape backs out one layer and returns focus to
  the control that opened it, Escape on Pause resumes, and Escape on the start screen
  opens the Menu.
- `pause-keyboard-station` docks at Cartwheel's hub and checks the arrow keys on the
  welcome, Shop, Jobs and Trade, Enter opening each page, Escape returning to the
  welcome with focus on the service, Escape on the welcome undocking and Escape in
  flight opening Pause.

`pressed-<view>` (`tools/browser-captures-pressed.mjs`) holds each control whose press
feedback the action root owns, on the paused clock so no hold fires, in normal and
forced colours:

- the Status pill's Stardust and Shield, and an unselected weapon disc
- a Ship card row, and the Ship card's close X by pointer and by a held Space key
- a Local Map tool disc
- a Station Shop, Jobs and Projects row and a held job's row in Sunflower's resolved
  nearest station

Each capture saves `pressed-<control>-<view>-<normal|forced>.png` of the whole view and,
with the game canvas hidden, since the flight behind the HUD differs between runs,
`pressed-<control>-<view>-<normal|forced>-html.png`. `pressed-<view>.json` records each
control's box in CSS px, the device pixel ratio and its press marks (`data-ui-pressed`,
`data-weapon-pressed`, `:active`) as shot, for a paired pixel comparison of two
revisions.

`pressed-crash-<view>` holds the crash screen's Reload the same way, by pointer and by a
held Space key, after the page dispatches its own error event (so the run records no
page error), and saves `pressed-crash-<view>.json`.

#### Idle frames

`idle-frames` opens each screen at 720x360 with the FPS readout on, lets it settle 1.5
seconds without input, then counts the page's animation frame callbacks, Phaser's loop
steps among them, over 2 seconds. It saves `idle-frames-<screen>.png` and
`idle-frames.json`.

| Screens | Which                                                                                                                                                                                                         | Fails when                                                                              |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Idle    | The Start screen, the prologue's first Earth page, the galaxy map at Earth opened from the boarding scene's aboard page, the Paused card with its Settings, Local map and Galaxy map, and a station docked at | It takes more than 3 callbacks or its readout does not show Idle throughout             |
| Running | Flight, that aboard page and flight shown again after the page was hidden                                                                                                                                     | It takes fewer than 30 callbacks or its readout shows no rate                           |
| Hidden  | Flight with `visibilityState` and `hidden` overridden and `visibilitychange` dispatched, since headless Chromium keeps the page visible                                                                       | It takes more than 3 callbacks or its readout leaves the rate it showed as the page hid |

Browser smoke coverage supports prototype integration review; it does not
establish story completeness or gameplay balance. Review the collected results
for the exact source revision before claiming a behavior is verified.

### Update observer archive capture

An installed-update observer hashes the staged archive from its original
transfers with `archiveCapture` (`tools/archive-capture.ts`). It attaches each
CDP session that carries the archive parts, the page's and the service
worker's, before staging starts. Each part's response streams to the observer
as it arrives (`Network.streamResourceContent`), so the observer never reads a
body back from the inspector cache, fetches nothing again and leaves the
renderer, service worker and caches unchanged. `verify()` combines the parts in
archive order and requires one finished transfer per part and the build's
archive size and SHA-256.

## Dependency overrides

WORKAROUND: The `katex` override addresses [GHSA-238p-pmpm-9mq7](https://github.com/advisories/GHSA-238p-pmpm-9mq7).
Remove it once `micromark-extension-math` depends on a fixed version.
