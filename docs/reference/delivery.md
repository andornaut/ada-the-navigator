# Delivery

The delivery gate, the Cloudflare build and deployment, and the hosted delivery workflow.
[Delivery Kit](https://github.com/andornaut/delivery-kit/blob/main/docs/reference/README.md) documents the runner,
its configuration and its commands; [development](development.md) covers the check container the gate uses.

## Delivery gate

`delivery-kit.json` lists the delivery gate as two host commands, `make typecheck`
and `make smoke`. Delivery Kit runs each in order with `sh -c` in a
detached worktree of the exact commit, after its source admission, and the first
failure stops the gate. Delivery Kit starts no container of its own. Each Make
target runs one category through `tests/container/run`, so the gate uses the
same load admission (one-minute load below twice the CPU count), source snapshot, read-only
copy, disabled networking and limits (four CPUs, four test workers, 4 GiB) as
the other Make categories, and writes nothing to the worktree. `make typecheck`
runs `typecheck`; `make smoke` runs `test:boot`, Vitest on
`src/build/pages/bootProgress.test.ts`, `src/entry/bootstrap.test.ts` and
`src/loading/startup.test.ts`. The gate omits the build: the hosted delivery
workflow builds and deploys the Build Output.

## Cloudflare build and deployment checks

`cloudflare.config.ts` defines the existing assets-only Worker `ada-the-navigator`
with compatibility date `2026-11-10`, its shared account and custom domain, and
logs and traces enabled. No application Worker entrypoint is configured.

Game Kit's `gameViteConfig` builds the site with `@cloudflare/vite-plugin` from
that file into the Cloudflare Build Output `.cloudflare/output/v1/`: `config.json`,
`workers/default/worker.config.json` and the site files in
`workers/default/assets/`. The [hosted delivery workflow](#hosted-delivery-workflow)
validates that tree, dry-runs `cf deploy --prebuilt` and deploys it with its
own locked `cf` version. The container's `build` category runs only `bundle`.

The Delivery Kit runner at the Games Workspace root gates and pushes the exact local
`main` commit on scheduled and user-authorized ad hoc deliveries. Its
[runner reference](https://github.com/andornaut/delivery-kit/blob/main/docs/reference/runner.md#deliveries)
covers the CI wait, superseded commits and deployment. The game coordinator submits approved
ad hoc deliveries with `delivery-kit delivery ship ada-the-navigator`.

`delivery-kit.json` schedules hourly deliveries with `cron` `0 * * * *` in the
system time zone and sets `deploy.mode` to `cloudflare`. It names no app and sets no
`loadLimit`, so the [configuration defaults](https://github.com/andornaut/delivery-kit/blob/main/docs/reference/configuration.md)
apply: the app is `ada-the-navigator`, from the Coordination Kit entry whose path holds the
file, and the load limit is twice the CPU count. A pushed range that changes only Markdown,
`art/` or `gameplay/` files (`deploy.skipPattern`) does not deploy. Delivery messages go to
this app's Coordination Kit address. Credentials are not part of the repository. No manual
deployment is part of this procedure.

## Hosted delivery workflow

[The caller](../../.github/workflows/delivery-artifact.yml) and the
[Test workflow](../../.github/workflows/test.yml) pin every Delivery Kit
workflow and action call to the source commit of the Delivery Kit release
installed at the Games Workspace root. Delivery Kit `check` rejects any other
commit.
Its `Protected delivery` job supplies Ada's inputs and the shared workflow
owns admission, artifact retention, CI verification and the protected upload.

### Ada inputs

`make build` builds the exact checkout with frozen dependencies and exports
the Cloudflare Build Output to `.cloudflare/output/v1`, the fixed path the
shared workflow reads, with the site, including `.game-kit/`, in
`workers/default/assets/`. The Worker name defaults to the repository name,
`ada-the-navigator`, which [`cloudflare.config.ts`](../../cloudflare.config.ts)
declares for the assets-only Worker, which has no entrypoint. The deploy job validates the
Build Output and deploys it with the shared workflow's own `cf` lock.

The shared workflow's [reference](https://github.com/andornaut/delivery-kit/blob/main/docs/reference/cloudflare-delivery.md)
covers the wait for the other push workflow runs (`ai-attributions.yml` and `test.yml` here),
superseded deliveries, the artifact and deploy retries. The shared workflow does not read
`delivery-kit.json`.

### Admission and operations

Ada's test and lint jobs use the shared workflow's Docker setup action for the
canonical launcher's `--resource` and `--ulimit` flags. The caller runs on every push to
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

Change the runner only with approval and while every project is idle; `delivery-kit runner stop` waits for that.
