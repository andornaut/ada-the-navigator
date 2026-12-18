# Hosted delivery workflow

[The caller](../../.github/workflows/delivery-artifact.yml) and the
[Test workflow](../../.github/workflows/test.yml) pin every Delivery Kit
workflow and action call to the source commit of the Delivery Kit release
installed at the Games Workspace root. Delivery Kit `check` rejects any other
commit.
Its `Protected delivery` job supplies Ada's inputs and the shared workflow
owns admission, artifact retention, CI verification and the protected upload.

## Ada inputs

- `make build` builds the exact checkout with frozen dependencies and exports
  the Cloudflare Build Output to the default `build_output`,
  `.cloudflare/output/v1`, with the site, including `.game-kit/`, in
  `workers/default/assets/`. `worker_name` is `ada-the-navigator`, the name
  [`cloudflare.config.ts`](../../cloudflare.config.ts) declares for the
  assets-only Worker, which has no entrypoint. The deploy job validates the
  Build Output and deploys it with the shared workflow's own `cf` lock.
- Before upload, the deploy job waits for every other push workflow run on
  the admitted commit to pass: the newest run of `ai-attributions.yml` and
  `test.yml`, with every job passed or skipped. It fails early when one has
  already failed. When a later push to `main` cancels one of those runs, the
  delivery is superseded: it ends without deploying or failing and the later
  commit's delivery decides. The shared workflow does not read
  `delivery-kit.json`.
- The artifact is named `delivery-kit-<run-id>-<producing-attempt>`. It holds
  the validated Build Output directory and a root manifest. A deploy retry in the same run can consume
  its earlier successful producing attempt by ID and digest. A rebuild
  produces a new attempt's artifact.

## Admission and operations

The uncredentialed callable installs Docker 29.10.2 and Buildx 0.39.1 with
the Docker driver. Ada's test and lint jobs use the same setup action for the
canonical launcher's `--resource` and `--ulimit` flags.

The build depends on the shared admission action's eligibility result,
and deploy depends on build. Confirmed absent admission skips both jobs.
An indeterminate result stops eligibility. An admitted build still verifies
the exact actor, workflow, revision and tag. The caller runs on every push to
`main`, and the Delivery Kit runner's CI wait excludes it.

The Test job uses the same pinned admission action on main pushes and keeps
its job names and classifier. A successful `admitted` result runs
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
environment and is available only to the protected upload.

Adopt runner changes only at the approved idle, drained boundary.
