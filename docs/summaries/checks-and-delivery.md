---
title: Checks and delivery
read-when: You change a check, CI, a container start, a Kit pin or what a delivery deploys
updated: 2026-12-25
---

## Current state

`make lint`, `make test` and `make build` run in a container built from the repository's check
image, which CI uses too. A pushed branch or a pull request to `main` runs the `Test` workflow. The
Delivery Kit runner gates and pushes local `main`, and the hosted delivery workflow builds and
deploys the site. [Development](../reference/development.md) and
[delivery](../reference/delivery.md) hold the commands, limits and steps.

## Decisions

### Checks

- `Test` is skipped only for a change proven to touch nothing outside `docs/`. When the `Changes`
  job fails or cannot classify a change, `Test` runs, because a skipped `Test` passes as a required
  check (ada-0005).
- Local check containers start on resource availability, with no blackout periods. A running
  container exec session also blocks a start (ada-0022,
  [development](../reference/development.md#container-profile-and-ci)).
- The hook proof works in its own scratch Git repository and writes its evidence to a named path or
  that scratch, so a check run leaves the caller's files and index alone (ada-0024).
- Tests launch from a pinned seed sequence, so a flight's world does not vary between runs.
  `ADA_LAUNCH_SEED` replays another world on demand ([test setup](../../src/testSetup.ts),
  ada-0051).
- Art's review captures and the full browser smoke do not gate a delivery. The gate's `make smoke`
  runs only the boot test suites (ada-0051,
  [delivery gate](../reference/delivery.md#delivery-gate)).
- The routine tests have a time limit, so cover a variation with a unit test and keep one integration
  test for each important connection between modules (ada-0665, ada-0735,
  [container profile](../reference/development.md#container-profile-and-ci)).
- The hosted `Test` time varies with runner speed, by a factor of 1.2 to 1.3. Splitting the job into
  shards was deferred, because it departs from the workflow that all the games share (ada-0793).
- The local delivery gate runs only the type check and the boot tests. The full tests, lint and build
  run in the hosted checks, which must pass before the deployment (ada-0758,
  [delivery gate](../reference/delivery.md#delivery-gate)).
- Routine tests compare the shipped art with its receipts and do not rebuild it. Comparing regenerated
  bytes is a separate check on demand (ada-0735, ada-0736,
  [rebuild and verification](../../art/README.md#rebuild-and-verification)).
- The pacing simulation is a review tool for Gameplay and does not gate a delivery. The routine
  tests cover only its bounded contracts (ada-0046,
  [native commands](../reference/development.md#native-commands-and-make)).

### Kits and output

- Game Kit and Art Kit come from their published release archives, pinned by URL and checksum. Kit
  source is not copied into this repository (ada-0042,
  [assets and build](../../src/README.md#assets-and-build)).
- Delivery Kit is not a package dependency. The repository uses it only through the hosted workflows
  and the runner (ada-0790, [delivery](../reference/delivery.md#hosted-delivery-workflow)).
- `docs/` is not served or deployed: the build reads `pages/` and `public/`, and the deployment
  uploads only the Build Output. A page the player needs therefore cannot live in `docs/` (ada-0005,
  [delivery](../reference/delivery.md#cloudflare-build-and-deployment-checks)).
- The hosted workflow builds the admitted commit once and deploys that same artifact after its other
  checks pass (ada-0591, [hosted delivery](../reference/delivery.md#hosted-delivery-workflow)).
- Settings shows the build's version and commit in the same format as the sibling games (ada-0071,
  [build label](../../src/buildLabel.ts)).
- The landing page's security policy permits platform analytics; the game page's does not, because
  the game itself sends none (ada-0131).
