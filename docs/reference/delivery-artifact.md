# Hosted delivery workflow

[The caller](../../.github/workflows/delivery-artifact.yml) pins
Delivery Kit 9.1.1 at `1d20bec7555c8075b82a428ea6d3c4614e82a43b`.
Its `Protected delivery` job supplies Ada's inputs and the shared workflow
owns admission, artifact retention, CI verification and the protected upload.

## Ada inputs

- `make build` builds the exact checkout with frozen dependencies and exports
  `dist`, including `dist/.game-kit`. Ada's assets-only `wrangler.jsonc` has
  no Worker entrypoint. The deploy job uses the callable's Wrangler lock,
  currently 4.169.0, with `--no-bundle`.
- The required checks are `AI attributions` from `ai-attributions.yml` and
  `Changes`, `Lint`, and `Test` from `test.yml`. They match
  `delivery-kit.json`. The shared job verifies the newest eligible push
  runs for the exact commit.
- The artifact is named `delivery-kit-<run-id>-<producing-attempt>`. It has
  three root entries, `dist/`, `wrangler.jsonc`, and
  `delivery-kit-manifest.json`. A deploy retry in the same run can consume
  its earlier successful producing attempt by ID and digest. A rebuild
  produces a new attempt's artifact.

## Admission and operations

The uncredentialed callable installs Docker 29.9.3 and Buildx 0.38.2 with
the Docker driver. This matches Ada's existing CI tools for the canonical
launcher's `--resource` and `--ulimit` flags.

The build depends on the shared admission action's eligibility result,
and deploy depends on build. Confirmed absent admission skips both jobs.
An indeterminate result stops eligibility. An admitted build still verifies
the exact actor, workflow, revision and tag.

The Test job uses the same pinned admission action on main pushes and keeps
its required context and classifier. A successful `admitted` result runs
`make test` while the shared producer builds the deployable output. A
skipped, absent, indeterminate, or failed probe keeps `make test build`
and its build evidence. Both lanes retain test logs and source receipts.

The Test classifier uses a trusted ancestor and a nonempty all-`docs/` diff
for its docs-only exception. Changes under `art/` and `gameplay/` count as
code there. The current deployment skip pattern in `delivery-kit.json`
controls whether a scheduled departure needs deployment.

The coordinator owns qualification of the numeric `DELIVERY_ADMISSION_ACTOR_ID`,
the protected tag namespace, repository permissions, and the
`production` environment. The caller maps `CLOUDFLARE_API_TOKEN` by name.
The credential stays in the caller repository's protected `production`
environment and is available only to the protected upload. Preserve pending 8.x inputs on their original path and use the
existing idle, drained adoption boundary. The first authorized hosted
departure must establish the exact admission, build, producing attempt,
protected upload, and observed receipt.

The app package pin matches the reusable workflow release.
