# Isolated checks

## Native commands and Make

Most npm scripts call the check recipes in `tests/container/check` directly.
`npm run test:game-kit` launches the isolated profile through
`tests/container/run`. Only `typecheck` and `bundle` can run outside the check
container: `npm run check`, `npm run lint` and `npm test` exit 2 on the host and
name the Make command to run instead. `npm run build` and `npm run typecheck`
need `npm ci` first and exit 2 without it. Local admission (`tests/container/admit`) requires one-minute load below twice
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
| `make boot-smoke`                      | `test:boot`: the three boot smoke suites, the second delivery gate step |

Hook verification creates its own scratch Git repository and preserves the
caller's working files and index. `--output <proof.json>` selects explicit hook
evidence; the default output remains in owned scratch. Normal staged-file
formatting and fixes are unchanged. The container's `lint` category is
`typecheck`, the hook proof and `lint-only`; its `build` category is `bundle`.
The recipes hold the direct commands the container and the npm scripts use.

The test category runs the suite once, with every test case on a pinned
launch-seed sequence (`src/testSetup.ts`), and runs no routine alternate-world
pass. Contract and property tests and the fixed acceptance batch pin
seed-dependent behaviour. The check recipes do not forward `ADA_LAUNCH_SEED`,
so replay a specific world on demand through the writable launcher:

```bash
tests/container/run exec env ADA_LAUNCH_SEED=<n> \
  node node_modules/vitest/vitest.mjs run --configLoader runner <test files>
```

Default Vitest runs the pacing tool's bounded contracts. Run the full generation
parity sweep and scripted pacing assertions on demand in the isolated container:

```bash
make test TEST_ARGS='--mode pacing-review src/tests/pacingSim.test.ts'
```

The test category also checks the UI font subsets: `src/tests/uiStrings.test.ts` reads
every string the game page can set in AdaUI (the export `node tools/ui-strings.ts` writes
for the font producer) and fails on a character the shipped WOFF2 files do not map.

## Container profile and CI

The launcher `tests/container/run` builds the repository's custom
dependency-cache image from the explicit `tests/container/context` inputs.
`tests/container/Dockerfile` pins the Node.js image the checks run on, locally
and in CI; the host tools use the version in `.nvmrc`. The launcher requires a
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

Make exports the category list, build/test output paths and resource admission
callback. The launcher calls `tests/container/admit` before every image and
category start, with a five-second limit. It preserves revision, source hash,
dirty inventory and `SOURCE_DATE_EPOCH` provenance, and rejects changed source.
Unfiltered `make test` and the test phase of `make check` use one container
for the shipped art inventory and the unit and art tool suites. The inventory
checks exclusive ownership, missing and extra files, nonempty regular files and
JSON syntax. The test suites check runtime art contracts and font coverage.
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
`make test`, and the [protected delivery producer](delivery-artifact.md)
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
Both jobs retain their logs and receipts as CI artifacts. A successful legacy
build also retains the verified Build Output copy as `build-output/`. `AI attributions` is a separate
workflow.

See [container compatibility](container-adoption.md) for runner boundaries.

## Delivery gate

`delivery-kit.json` lists the delivery gate as two host commands, `make typecheck`
and `make boot-smoke`. Delivery Kit runs each in order with `sh -c` in a
detached worktree of the exact commit, after its source admission, and the first
failure stops the gate. Delivery Kit starts no container of its own. Each Make
target runs one category through `tests/container/run`, so the gate uses the
same load admission (one-minute load below twice the CPU count), source snapshot, read-only
copy, disabled networking and limits (four CPUs, four test workers, 4 GiB) as
the other Make categories, and writes nothing to the worktree. `make typecheck`
runs `typecheck`; `make boot-smoke` runs `test:boot`, Vitest on
`src/build/pages/bootProgress.test.ts`, `src/entry/bootstrap.test.ts` and
`src/loading/startup.test.ts`. The gate omits the build: the hosted delivery
workflow builds and deploys the Build Output.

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
the same build limits and per-checkout `local-check` tag as the launcher, so Docker
reuses Make's layers. The image supplies ShellCheck and the locked dependencies;
the container runs without a network and copies source into writable `/tmp/work`
scratch. `startup.json` records the image ID. The `lint` mode dispatches inner `lint`;
`test` and `all` dispatch inner `lint`, `test` and `build`. This includes hook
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
`RUNNER_ENVIRONMENT=github-hosted`. Hosted CI uses the same Docker isolation and
emits the `Lint` and `Test` checks.
The separate `AI attributions` workflow uses the canonical attribution action.

Do not change source between start and collect. Fingerprints include allowed
source content and Git's dirty-file inventory before and after the run.
Unsupported source paths cause a refusal and must be reviewed before being added
to the allowlist.

## Cloudflare build and deployment checks

`cloudflare.config.ts` defines the existing assets-only Worker `ada-the-navigator`
with compatibility date `2026-11-10`, its shared account and custom domain, and
logs and traces enabled. No application Worker entrypoint is configured.

Game Kit's `gameViteConfig` builds the site with `@cloudflare/vite-plugin` from
that file into the Cloudflare Build Output `.cloudflare/output/v1/`: `config.json`,
`workers/default/worker.config.json` and the site files in
`workers/default/assets/`. The [hosted delivery workflow](delivery-artifact.md)
validates that tree, dry-runs `cf deploy --prebuilt` and deploys it with its
own locked `cf` version. The container's `build` category runs only `bundle`.

The Delivery Kit root runner, installed at the Games Workspace root, uses the same
gate and push path for the exact local `main` commit on scheduled and
user-authorized ad hoc deliveries. After each push, the runner waits until
every push workflow run on the exact commit, except `delivery-artifact.yml`,
has passed with every job passed or skipped. The hosted workflow deploys the
admitted artifact after every other push run on the commit passes and the
remote commit matches. When a later push cancels the commit's push runs, both
report the delivery as superseded, not failed, and do not deploy it.
The game coordinator submits approved ad hoc deliveries with
`delivery-kit delivery ship ada-the-navigator --key KEY`. Persisted desired control
governs admission to both kinds of delivery.

`delivery-kit.json` schedules hourly deliveries with `cron` `0 * * * *` in the
system time zone and sets `deploy.mode` to `cloudflare`. It names no app:
Delivery Kit takes the app `ada-the-navigator` from the Coordination Kit entry
whose path holds the file. It sets no `loadLimit`, so the runner's load limit is
twice the CPU count. Delivery Kit takes the remote, the delivered
branch and the GitHub repository from the checkout's only remote and its remote
HEAD. A pushed range that changes only Markdown, `art/` or `gameplay/`
files (`deploy.skipPattern`) does not deploy. When all changed paths are under
`docs/` and no deployment is pending, the runner pushes the exact commit and
starts CI without a local gate or deployment. Delivery messages go to this app's
Coordination Kit address; `runner start --notify` adds other
recipients. The monitor schedule and existing OAuth authentication remain
in place. Credentials are not part of the repository. No manual deployment is
part of this procedure.

## Browser smoke checks

After collecting a successful `all` or `test` gate, use its evidence directory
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
CPUs per container and read-only source/artifact mounts. Fetch
`mcr.microsoft.com/playwright/mcp:v0.0.83` before starting. Browser starts obey the
same local load restriction as the source gates.

The production launch requires a service worker, so Chromium treats the plain
HTTP preview origin as secure (`launchBrowser` in `tools/browser-support.mjs`).
A run fails on every failed request except an update group archive
(`/.game-kit/group-<sha256>.bin`) aborted by a page closing mid-download.

The smoke has a 900 second limit.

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
few capture sets per run. With no set named it runs `heavies`, `rocks`,
`keylines` and `hub`: the heavies by mount tier, the salvaged heavies with
every weapon destroyed, the enemy weapons at full and reduced motion, the upgrade pickup's
climb, galaxy one's rock spin and footprint overlay, and the light-field
keylines. The visible-art sets (`tools/browser-captures-batch.mjs`) are `fleet`,
`fleet-tops`, `fleet-craft`, `hostile`, `stations-sunflower-cartwheel`,
`stations-whirlpool-needle`, `stations-andromeda-phantom`, `pickups`,
`landmarks`, `needle`, `craft`, `backdrops`, `ship`, `weapons`, `weapons-flat`,
`effects` and `controls`. `escort-formations` lets the game's own formation code place
Sunflower's growers guard frigate with its support fighters, Andromeda's nearest
hostile station with its swarm defenders and a Phantom wreck's platform with its
swarm drones, at 720x360 and on the notched phone, and saves each
capture's escort count in `escort-formations.json`. `enemy-facing` releases a fighter crossing past Ada, a
fighter pulling out of a burst, a fighter strafing in its band, a frigate
turning away while its turrets fire astern and a retaliator holding its band
with its nose on Ada while its launcher fires. `keep-moving` releases an idle
pack of three retaliators sharing one home, a fighter returning home and a
Mining Freighter beside a large rock, six frames 300 ms apart. `ship-motion`
releases an engaged swarm craft hidden behind a large rock in a roomy Sunflower
field as it clears its line of fire, keeps its nose on Ada through a brief loss
of sight and fires, fifteen frames 300 ms apart. `resources` captures the Stardust and ore pickups on a
dark and a light field and every UI view that draws their icons. `jobs-board`
opens the hub's Jobs pane on a full board (a held job, the mining contract, a
posted lead and three offers) beside its unfunded projects at 720x360 and
1280x720, and fails when the pane shows other than the first four rows or clips
one. `job-copy-<view>-<galaxy>` (views `874x402-notch` and `720x360`) docks at the galaxy's nearest seeded station with its chapter
resolved, so Jobs shares the page with Projects. The board holds one offer of
each job type the galaxy gives, each with the longest item, landmark or
destination its board can show. The set measures the Jobs rows, each offer's
Accept and Drop, a refused Accept and each job's Quests detail. It then holds
the galaxy's repeatable activity (Cartwheel's single-shipment mining contract)
and measures its row, Drop, a refused Accept and Quests detail.
`tools/browser-job-copy.mjs` counts each description and
checklist item in its own text column. The set saves
`job-copy-<view>-<galaxy>.json` and fails on text over two lines or clipped, a
Jobs pane showing other than its board's first four rows, a box on the page
that scrolls or a footer on more than one row. A set takes about a minute, so
name one per run. `quest-titles` opens Quest details at 720x360 and on the
notched phone for the widest story titles (Cartwheel's regulars and Needle's
Practice Channel steps), Sunflower's tool kit and spare parts steps and an
accepted posted lead. `quest-bodies` opens held jobs naming the widest known
stations at both views: deliveries in Sunflower and Andromeda, whose routes put
To on a second row, and Sunflower's widest supply run. Each set saves
`<set>-<view>-<fixture>.png` and `<set>.json`, with the scroll body's client and
scroll heights and each route's box, endpoint press areas and arrow, and fails
on a title over its line limit (one, or two in `quest-bodies`), a description
over two, a described step without its description or a box that scrolls. `idle-frames`
opens each screen at 720x360 with the FPS readout on, lets it settle 1.5 seconds
without input, then counts the page's animation frame callbacks, Phaser's loop
steps among them, over 2 seconds. Idle screens are the Start screen, the
prologue's first Earth page, the galaxy map at Earth opened from the boarding
scene's aboard page, the Paused card with its Settings, Local map and Galaxy
map, and a station docked at. Running screens are flight, that aboard page and
flight shown again after the page was hidden. The hidden page is flight with
`visibilityState` and `hidden` overridden and `visibilitychange` dispatched,
since headless Chromium keeps the page visible. It saves
`idle-frames-<screen>.png` and `idle-frames.json` and fails when an idle screen
takes more than 3 callbacks or its readout does not show Idle throughout, when
a running screen takes fewer than 30 or its readout shows no rate, or when the
hidden page takes more than 3 or its readout leaves the rate it showed as the
page hid. `pressed-<view>` (views `720x360` and `874x402-notch`)
(`tools/browser-captures-pressed.mjs`) holds each control whose press feedback
the action root owns, on the paused clock so no hold fires, in normal and
forced colours: the Status pill's Stardust and Shield, an unselected weapon
disc, a Ship card row, the Ship card's close X by pointer and by a held Space
key, a Local Map tool disc, and a Station Shop, Jobs and Projects row and a held
job's row in Sunflower's resolved nearest station. Each capture saves
`pressed-<control>-<view>-<normal|forced>.png` of the whole view and, with the
game canvas hidden, since the flight behind the HUD differs between runs,
`pressed-<control>-<view>-<normal|forced>-html.png`. `pressed-<view>.json`
records each control's box in CSS px, the device pixel ratio and its press
marks (`data-ui-pressed`, `data-weapon-pressed`, `:active`) as shot, for a
paired pixel comparison of two revisions.
`pressed-crash-<view>` holds the crash screen's Reload the same way, by pointer
and by a held Space key, after the page dispatches its own error event (so the
run records no page error), and saves `pressed-crash-<view>.json`. Name one
view per run. `ada-0659-policy`, `ada-0659-policy-flight` and
`ada-0659-policy-story` take each view on the notched phone, at its device pixel
ratio 3, and at 720x360: the start screen's Menu, Settings with the FPS counter off and on and the
website's Menus table; the Paused card and the galaxy map after D, L, H and A with
Jump focused; and a first storybook page's Menu. `ada-0388-polish` takes the Menu disc, the Settings close X and the Pause disc
enabled and disabled, the Ship card's disabled empty Carrying and Towing rows, and
the warp iris's rim and ink ring at each iris step of the jump to Whirlpool. `markers`
takes the edge markers of an identified enemy, heavy, route guard and hostile
station and an unidentified contact on Cartwheel's light field and Phantom's dark
field, with Phantom's flagship as the story's target there, then Phantom's field
with Ada, a fighter, a frigate, a plain and a crystal rock, the pickups and the
edge markers at once, each in its ink edge. `heavy-front-lasers`
releases Sunflower's frigate and capital and Phantom's flagship cruising nose on
to Ada at two headings with only their front Lasers armed, then each with one
port destroyed, four frames 150 ms apart. `enemy-weapons` releases a Cartwheel
retaliator, Phantom's frigate, capital and flagship, both Phantom platform
variants and Andromeda's hostile station nose on to Ada with every weapon
firing at its galaxy's level, each 450 ms in, whole and close up.
`enemy-hull-bars` takes Sunflower's and Phantom's engaged frigate and capital,
with no rock within 600 world units, with their hull bars at two headings
each, and each view again without its
heavies (`-field`), asserting each bar's ink sits 3 logical px, within 0.5,
above the first pixel the heavies change. `enemy-weapons-battle` takes a
Phantom interceptor closing nose on inside engagement range, whole and close
up, then a busy Phantom battle. `crystal-rocks`
lays plain rocks beside small-crystal variants of the same shapes at game scale
in each galaxy outside Cartwheel, every variant in one of them, and Cartwheel's
first ore field, each rock full of crystals. `approach-ring` takes Ada 150 and
170 world units from the centre of Sunflower's station, inside and outside Talk
range, where Use offers Dock.
`use-proximity` takes the notched phone: Ada in open
space after closing the growers' question at the growers, where Use offers
nothing, then Ada 150 world units from Sunflower's nearest station, where Use
offers Dock.
`target-card` opens Sunflower's nearest station's target details at 720x360 and
on the notched phone, outside docking range, as a held delivery's tracked pickup
(Quest, Untrack, Dock and Close) and as a tracked point (Untrack, Dock and
Close), and off screen as the same pickup with nothing tracked (Quest, Track,
Dock and Close). It saves `target-card-<fixture>-<view>.png` and
`target-card.json` with the card, its title, each footer face and the natural
face width of every label the card can show, in logical px; `titleWraps`, each
station or landmark name the tracked badge moves to a second title line; and
`widestThree`, the widest reachable set of three actions as one row. It fails
on other footer labels, four faces off two rows or three off one, a footer face
not 48 high on one line, a label wider than a grid column, a set of three wider
than the footer, a body that scrolls, or a tracked badge missing when tracked,
shown when untracked, other than `SPACING.markGap` after the title text or off
centre with the title as one group, or a one-row footer (`row` in the JSON) not
centred as one group, `BUTTON_GAP` apart with equal margins and Close last.
`growers-greeting` opens Clover's first greeting at Sunflower's growers in the
Interaction card on the notched phone and at 720x360, then its topic list again
after the first topic's answer (`growers-greeting-<view>-return.png`), and fails
unless each list offers its topics in place of Next and shows no Previous.
`activity-keep` takes a held supply run's Talk at Sunflower's workshop, Rivet's
objective with Drop and Keep activity, on the notched phone and at 720x360
(`activity-keep-<view>.png`).
`salvagers-yard` plays Sunflower's tool kit hand-off at 800x360 on a touch device: the map
with the food aboard, Use and Continue at the workshop, the map with the salvagers' yard
revealed and selected without a Travel action, and the yard's tracked edge marker in flight.
`rescue-delivery` opens a pending Sunflower seed-pod tow on Continue. Touch
and keyboard Deliver exercise the normal and reduced-motion effects, the
receiving contact and reward, and Dock returning at the receiving station.
`ring-gate-axes` takes Ada mid-gate in two of Needle's practice and Eye ring
gates whose authored frames (chosen by each gate's projected `gameAxis`) lie
furthest apart, at 2 device px per CSS px with a close-up of each.
`asteroid-density` takes the generated rocks around one open point in each
galaxy, in route order. `asteroid-clumps` takes the same open point in each
galaxy, then a close-up with the largest clump generated there just above Ada.
The story sets take each view: `base` (720x360), `phone` (the notched phone),
`desktop-960` (960x540), `desktop` (1280x720) and `desktop-1920` (1920x1080).
`story-scenes-<view>` continues a held story at each Earth story background's
first page and records the shown background, the panel top and the canvas rect
in `story-scenes-<view>.json` beside each shot; `story-scenes-<view>-a` and `-b`
split it in halves to stay within the run's limit. `story-glows-<view>` takes
each boarding rock glow's steps and the sleep page's glow.
`story-strips-<view>-0`, `-1` and `-2` each open a third of the story runs at
their first page and record the run's measured panel tops by background in
`story-strips-<view>-<part>.json`. `aboard-field` takes each aboard page type (an
ordinary page, the holodisk moment at its last frame and the jump home) on
Sunflower and Phantom on the notched phone and at 1920x1080, with each
canvas rect and the ship's frame box on the aboard canvas in
`aboard-field-<view>.json`; `aboard-field-phone` and `aboard-field-desktop-1920`
take one view each. `aboard-field-cost` records the main thread's task and script
time per frame on an ordinary aboard page and in flight in the same galaxy, at both
views, in `aboard-field-cost.json`. `aboard-warp-close` continues into Astra's
questions page at 720x360 and on the notched phone on a paused clock, stepped
to the switch, and takes three frames of the closing warp disc converging on
the aboard title ship (`aboard-warp-close-<1|2|3>-<view>.png`);
`aboard-warp-close.json` gives each view's ship frame box and centre, the story
panel and its text column in logical px of the warp's view, and each frame's
time past the switch. `astra-questions` opens the first launch's
questions page, reached from the page before it, at 720x360 and on the notched
phone, and fails unless Previous and the Sit down primary share one row (tops
within 1 CSS px) with neither face past the panel or the view nor its label cut
off. It also opens the Outposts chapter's opening question and its first answer.
Each page saves `astra-questions-<page>-<view>.png`; `astra-questions.json` gives
each page's Previous and primary face boxes in CSS px, its panel's CSS box, and
its text column, rule and choice column in logical px. `earth-previous` takes
Previous at 720x360 and on the notched phone from the prologue's first page over
the scene boundary to Grandma's farewell and the opening branch Ada came
through, and from Astra's questions page, returned to after an answer, to the
page before it, saving `earth-previous-<run>-<page>-<view>.png`, and fails on
any other page. `story-pages` takes Whirlpool's and Cartwheel's two-choice
opening pages and Ada's room at 720x360 and on the notched phone
(`story-pages-<page>-<view>.png`).
`gc0063-flight` and
`gc0063-station` take 720x360 and the notched phone in logical px:
`gc0063-flight.json` holds the map's Quests, Galaxies and Back faces and the
Ship card's rows with any box that scrolls or clips, for the ordinary and a
populated inventory; `gc0063-station.json` holds the footer faces, gaps, total
width and span of the hub with its chapter resolved, the same footer with the Talk face and with the Projects face hidden in the
page, and the title room (card, header, title, balances and close X). `ui-policy` and `ui-policy-flight` take each surface at
1280x720 and 720x360, in normal and forced colors. On every shown button they
compare the computed paint unfocused and with keyboard focus, and fail on a focus
that adds no ring or that changes any other paint, such as a fill or label colour. `ui-policy` covers the
start screen, the Menu and Settings cards (Back focused, the Menu disc and close X
disabled) and a storybook page (its copy focused, and on the notched phone the
columns' room at the panel's inner width, the choice column no wider than the text). `ui-policy-flight` covers the HUD (the weapon and pause
discs disabled), the Paused card, the Ship card's disabled empty rows, the map
(its close X disabled) and Cartwheel hub's station pages, with the docking bay
funded and no Stardust; in forced colors every line of the shop's locked packs
must resolve to GrayText.
`weapon-selected` (1280x720) and `weapon-selected-720` (720x360) take the
weapon HUD on Sunflower and Phantom with Rapid Missile selected, focused and
pressed, Multi-Laser focused and every disc disabled, in normal and forced
colors.
`station-talk-720x360` and `station-talk-874x402-notch` (the notched phone) each
dock with an exchange due in Talk: Cartwheel hub's introduction and docking approach and Wick's arrival and owning-up exchanges
at an Andromeda settlers' station. It takes each exchange's first line, which
offers its topic list and fails if it shows Next, and the list again after the
first topic's answer, fails if either list shows Previous, and saves the panel's fill, outline and edges, its tab, portrait and
words from the body's content box, every choice and paging face, each choice
label's line count, the choice column and every box that scrolls in
`station-talk-<view>.json`, in logical px. It fails if the panel draws a fill or outline
or leaves the body's content box, a choice wraps, the choice column is not its
widest choice or paging row rounded up to a whole unit, capped at half the columns'
room past the column gap, the paging faces sit other
than two `SPACING.gap` below the last choice face or outside the column, a page
offers more than two choices beside Previous or Next or three without, or
anything scrolls.
`enemy-missiles` holds the enemy Rapid and Heavy Missiles, each
at two headings, still on Sunflower and Phantom, with a close-up of each. `story-resize` opens Sunflower's home resolution, a story page
with choices, at 1280x720 and resizes it to 720x360 on a paused clock, then the
reverse, each after a fresh open at the size it reaches, and requires the
resized text column to match the fresh one's width. The action footer sets `ada-0390-cheats`, `ada-0390-settings`
and `ada-0390-ship-paint` open their card at 1280x720 and 720x360 and take it
idle and with its footer action pressed. `ada-0390-pagers` opens each paged card
at both sizes on its first page, with Next pressed, then on its last page.
`ada-0390-modal-frame` takes each card family moved to the Kit modal frame at
both sizes, idle and with its primary footer action pressed.
`ada-0390-hud-discs` crops each Game Kit HUD disc at both sizes: idle, its
pressed strip held mid-strip and at its held frame, disabled, and in forced
colours; Exit only where it shows. Use shows in Talk range of Sunflower's
nearest station, with its refused face and the whole view.
`ada-0390-achievements-insets` opens Achievements at 1280x720, 720x360 and on
the notched phone, saves the content rect after the Kit's inward rounding, the
card, the body and its rows in a fixture file, and fails if the list scrolls or
the rows differ from two.
`ada-0390-station-header` docks at Cartwheel's hub with 999999 Stardust and
9999 ore at 1280x720, 720x360 and on the notched phone, saves
the header's figures in a fixture file, and fails if the title breaks inside
a word, meets the balances or leaves the card's centre.
`ada-0390-station-footer` docks at Cartwheel's hub at both sizes: the welcome,
Talk's topic list, idle and with Undock held, then the first topic's answer,
Shop, Jobs, Trade and a purchase confirmation.
`ada-0642-station-pages-720x360` and `-874x402-notch` (the notched phone) dock at Cartwheel's hub with its introduction due in Talk, before
and after its galaxy's projects unlock, and take each page the footer offers.
Each saves, in logical px, each page's card, footer faces and the gaps between
them, body, board panes (heading gap, row heights and gaps, text columns and
cut lines) and every box that scrolls in a fixture file. They report against
art/layout.md "Station pages" and "Job board row" without failing on a
difference.
`ada-0390-screens-station`, `ada-0390-screens-map`, `ada-0390-screens-galaxy`,
`ada-0390-screens-story` and `ada-0390-screens-cheats` take each screen whose
action rows or body moved to the shared action footer or the Kit layout nodes,
on the notched phone, idle and with keyboard focus on a button:
Cartwheel hub's welcome greeting and Talk's first two pages; Sunflower's Local
Map; the galaxy map's Jump, then a locked galaxy and Earth; a first launch's
storybook at its first page, its second and the opening's choice page (its
first choice taken), then the prologue's first named action, the boarding
topic list and its closing named action; and the Cheats card from the Paused
card. Each saves every shown action row's buttons, and the Cheats columns'
buttons, in focus order, with their faces, in a fixture file for a paired
comparison before and after a migration.
`ada-0659-art-policy-story`, `ada-0659-art-policy-dialogue` and
`ada-0659-art-policy-weapons` take the same storybook pages, the supply run's
Talk offer, and the weapon HUD on Sunflower and
Phantom with Rapid Missile selected (at rest, the selected and an idle disc
focused, every disc disabled, in normal and forced colours) on the notched
phone and at 720x360, idle and with a button focused. The story and
dialogue sets save their action rows and choice stacks in a fixture file.
`ada-0493-station-shops` (the notched phone) and its `-720`, `-1280` and
`-1920` variants dock at Sunflower's four nearest stations and
Cartwheel's hub for the first welcome, take the welcome, the Shop and Jobs where
the footer offers them, and save each station's footer actions
and each pane page's body height, row clearance above the footer separator,
inner width and panes in logical px, with every box that scrolls, in a fixture
file. They fail if a station lacks Shop or Jobs, a pane page
scrolls, a row overlaps the separator, a Shop's panes are not Weapons or
Equipment then Ammo, or a pane departs from art/layout.md "Shop panes", with
the inner width checked against its table.
`ada-0494-projects-intro` docks by Use at Sunflower's nearest station at
720x360 before its projects unlock and on the first docking after, saving the
welcome and the Jobs page each time, then saves each line of Astra's relayed
projects message on the first flight after unlock, with the Projects page
once shown. It fails if the footer shows a Projects tab before unlock or none
after, if the Jobs tab and page do not read "Jobs" or the Projects tab and page
do not read "Projects" and "Community projects", if the keeper's projects line
shows before unlock or is missing after, or if a relayed line does not show.
`station-footer-gap` docks at Cartwheel's hub at 1280x720 and on the notched
phone, with the Shop's Equipment pane holding four rows. On the
welcome, Talk, Jobs, Trade and Shop it reads the drawn pixels
between the separator and each footer button's top, and between the button's
bottom and the card frame, and every box in the body that scrolls, then reads
the Ship card's footer for comparison. It saves the figures in a fixture file
and fails if a Station page's two gaps differ by more than 1 logical px,
anything in its body scrolls, or the Equipment pane does not show its four rows
whole. `station-welcome-fit` (the notched phone) and
`station-welcome-fit-1280` (1280x720) dock at each galaxy's nearest station
and Cartwheel's hub, whose title wraps to two lines, take the welcome and Talk,
and fail if anything in either body scrolls.
`shop-row-centring` docks at Cartwheel's hub on the notched phone, and crops
each control: the Shop's Equipment rows
Owned, priced, held pressed, focused, In use and unaffordable, an ammo row, a
job row, the footer's Talk and Undock, Undock pressed and disabled, the Paused
card's Map, Resume and Resume disabled, and, at 720x360, a story page's compact
Skip, shown over the choice that hides it. It reads each face from the drawn rows and each
part from its box, with text from its first cap top to its last baseline, and
every Shop, Jobs and projects row's text lines against their text column. It
saves the figures and fails if a part's centre sits more than 0.5 from its
face's, or a line reaches past its column or overflows it without an ellipsis.
`two-button-centre` takes the Restart confirmation, Drop and a job's Quests
detail (Track and Back), and `two-button-centre-station` Cartwheel hub's
welcome topic list, its first topic's answer and a Shop purchase confirmation,
each at 1280x720 and on the notched phone, in normal and forced colours. Each
saves its footer faces in a fixture file and fails unless a two-action footer
centres its pair, the primary on the right `BUTTON_GAP` from the secondary and
the spare width equal on each side within the Kit's odd unit and a device
pixel, or unless the Station welcome keeps its services and Undock at the
footer's edges and the answer's Previous and Next at their row's edges. `two-button-centre-paging` takes a
first launch's storybook on its first page and the page after it, at the same
views, and fails unless Previous keeps its row's left edge and a linear Next its
right edge; then the paged Achievements and Quests list, and fails unless each
pager centres on the full footer with the primary Close at its right edge and
any other action at its left. `enemy-render-scale` places a pack of three
fighters under a plain id beside one under a rolled ambient pack's id at
844x390, 2 device px per CSS px, for review that every hull draws with its
jets. `enemy-render-cost` places six rolled packs of three fighters at the same
view and saves the wall time the page takes to run 60 frames of its clock, five
times after a warm-up, in a fixture file. The
nose sets
(`nose-laser`, `nose-scattershot`, `nose-multi-laser`, `nose-rapid-missile`,
`nose-heavy-missile` and `nose-phaser`) fire one weapon into open space at
headings 0 to 56 of 64 in steps of 8: Ada's idle hull, then the first four
frames after the trigger. Each fixture is a canonical save. The flight is held still
until every enemy and rock in view draws Art's frames (`data-enemies` and
`data-asteroids` on `#game-status`). Frames are then taken at stepped times on a
paused page clock. A capture run fails only on a page error, a failed request or
a fixture that never draws Art's frames; Art reviews the images.

`pause-keyboard` drives the keyboard alone at 1280x720 and 720x360, in flight
with two delivery jobs: Escape opens Pause, then on the Paused card, the Ship
card, Quests, the Map, Galaxies, Achievements, Settings, Cheats and its Rewind
confirmation and the start screen's Menu, ArrowDown and ArrowUp (and on Paused
ArrowRight and ArrowLeft) must reach every control in the order Tab takes,
wrapping at either end. Galaxies leaves Left and Right to its chart. Enter or
Space opens each surface from Pause, Space opens a Ship detail card, Space and
Enter each toggle a Settings switch once, Escape backs out one layer and
returns focus to the control that opened it, Escape on Pause resumes, and
Escape on the start screen opens the Menu. `pause-keyboard-station` docks at
Cartwheel's hub and checks the arrow keys on the welcome, Shop, Jobs &
Projects and Trade, Enter opening each page, Escape returning to the welcome
with focus on the service, Escape on the welcome undocking and Escape in
flight opening Pause. Each saves its results as `<set>.json` and fails on any
miss. `held-key-focus` holds keys as trusted key events, a press, three
auto-repeats and the release, on a page (Settings from the start screen's Menu)
and on a dialog (the storybook's resolution page, which asks a choice). A held
ArrowDown or Tab must move focus on the press and on every repeat; a held Enter
or Space must toggle a switch once and choose a story choice once. It saves the
focus sequences and activation counts as `held-key-focus.json`.
`update-card` opens the Kit update offer card through the real update path, at
720x360 and on the notched phone: after the first install, the routed
`/.game-kit/build.json` names a new version whose manifest lists the same files,
so staging copies every entry by digest. Continue leaves the start screen, which
asks for an update check, the page clock runs past the check cooldown and the
card opens over the flight. It saves `update-card-<view>.png` with the card as
it opens, `update-card-<view>-focus.png` after Tab and `update-card.json` with
each footer button's box in logical px, and fails unless each button takes the
width the Kit footer arranged for it, the two `BUTTON_GAP` apart, Tab keeps the
focus on the card and Update now closes it.
`switch-disabled` opens Settings from the start screen's Menu, marks
Sound (on) and Reduced motion (off) disabled as a disabled switch row does, and
saves Settings at 1280x720 and 720x360 at rest and with Aim, an enabled
neighbour, focused. It fails unless each disabled row shows its switch's
disabled frame, its title, note and state in `#9a96ad` and its icon as a
`#9a96ad` mask, Tab, ArrowDown and ArrowUp from Aim never reach a disabled row,
and each enabled row keeps its own frame, colours and icon.
`ada-0659-svg-glyphs` opens Settings the same way on the notched phone and at
720x360 and saves it at rest, with the close X focused by Tab and
pressed, and with the close X disabled beside disabled Sound and Reduced
motion rows, each with crops of the close X and the switch column.
`ada-0659-svg-glyphs-2x` and `ada-0659-svg-glyphs-4x` take the crops alone at
2 and 4 device px per CSS px (3 and 4 on the notched phone).
`ada-0659-gk0124-platform` (the notched phone) and
`ada-0659-gk0124-platform-720` (720x360) take Settings from the start screen's
Menu and its install steps card where the browser offers one, the landing page and
its install steps dialog, the flight as it opens and settled with 1,234,567
Stardust and 12,345 ore, the Ship card, the Local Map and Galaxies.
`ada-0659-gk0124-form` (the notched phone), `ada-0659-gk0124-form-720`
(720x360) and `ada-0659-gk0124-form-turned` (320x640, a portrait touch page that
turns the frame) take Settings from the start screen's Menu, then after each switch
in turn, its install steps card where the browser offers one, and the Cheats card
from a flight's Paused card. Each set saves every shot's row and part boxes, the
Settings scroll extent and the page turn in a JSON file named after the set.
`ada-0659-gk0124-cards-home`, `-flight` and `-station` (the notched phone) and
their `-720` variants (720x360) take every card at rest. Home: the
start screen's Menu, Settings, Achievements and the restart card. Flight, with
two delivery jobs: Pause, the Ship card, Quests and a job's detail, the Local
Map and Galaxies. Station, docked at Cartwheel's hub: the welcome, Talk, Shop,
Jobs and Trade. The Menu, Pause, Station, Local Map and Galaxies
close X are also taken focused by Tab and held down.

`gk0124-shells` takes each view on the notched phone and at 720x360:
the Local Map idle, panned, with a place selected and with its close X focused by
Tab, then Galaxies with Whirlpool selected and with its close X focused. The map's
close X then takes a press moved within the drag threshold, a press dragged off
and back, a pan from the field below it released over it and a tap after that
pan; `gk0124-shells-<view>.json` records whether the map stayed open after each.

`focus-ring-home`, `focus-ring-flight` and `focus-ring-station` take each
control keyboard-focused on the notched phone and at 720x360, in normal and
forced colours, the page and a crop 16 px around the control: the start
screen's Menu disc, the Menu card's Settings entry, a Settings switch row,
Back and the close X; in flight the Pause disc, a weapon disc, the Paused
card's Resume and the Local Map's close X; and docked at Cartwheel's hub the
footer's Shop page button and a Shop stock row. Art reviews the ring before
and after a change to it.

`map-ring` selects a charted landmark on the Local Map in Sunflower and
Phantom at 2 device px per CSS px (3 on the notched phone), on the notched
phone and at 720x360, then Sunflower's two landmarks at three other offsets from Ada, which
place the chip on other fractional pixels. It saves each page, a close-up of
the selected chip, and the ring's styled box and the colour runs right, down,
left and up from the chip's centre in `map-ring.json`, and fails unless each
ray shows the teal band with the chip's ink edge against it and nothing but
ink or an ink and teal blend between them.

The ship-fix sets run at 2 device px per CSS px, each view with a close-up of
Ada's canopy, tail and plume roots. `ship-fixes` takes the start screen and the
warp's settle-24, settle-16 and settle-10 poses. `ship-fixes-l`, `ship-fixes-m`
and `ship-fixes-s` take her plumes at 1, 0.6 and 0.25 of her top speed, forward
and in reverse, at headings 0, 16, 32 and 48 of 64: eight fixtures per set.
`ship-keyline` takes her one ink keyline round hull and plumes: her forward
plumes at those headings at 0.6 of her top speed in Sunflower's light field and
Phantom's dark one, then the start screen ship, the Galaxy Map ship and the
warp's settle-24 pose. `ship-shape` takes
her flight at headings 0, 16, 32 and 48 at 0.6 of her top speed, the start
screen, the holodisk moment's first page aboard, with Art's frames over the start
screen's ship, and the aboard page after it, which draws the ship alone, each ship
view with a close-up of her canopy and tail.

`placements` takes the salvage beacons, Whirlpool's nursery beacon and
Andromeda's spare beacon after their reveal, and `hostile-tops` each family's
hostile station still and with a pod and the dome firing, and the Claim
platform still and with both guns firing, all at 2 device px per CSS px with a
close-up of each. `holodisk-icon` lays the served holodisk
item icons at their own size and at 8 times on the ink chip and on cream.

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

WORKAROUND: Nested Markdown overrides address [GHSA-gg6h-894w-4m9c](https://github.com/advisories/GHSA-gg6h-894w-4m9c)
and [GHSA-238p-pmpm-9mq7](https://github.com/advisories/GHSA-238p-pmpm-9mq7). Remove them once upstream dependencies include the fixes.
