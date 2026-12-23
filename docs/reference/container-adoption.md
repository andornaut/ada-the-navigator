# Container compatibility

## Check entry points

`make check` is the standard container entry. The optional `lint`, `test` and
`build` aliases support this repository's CI split. Of the npm commands, only
`build`, `typecheck`, `dev`, `preview`, `format` and `clean` run in the calling
environment; `check`, `lint` and `test` refuse outside the check container. `npm run test:game-kit` invokes the capped
launcher for the five consumer suites. CI uses the Make profile
because the repository has a custom Dockerfile with its required dependency
cache and inner dispatcher.

The [launcher](../../tests/container/run) enforces a 4 GiB ceiling for image
builds and containers. Unfiltered Make tests share one deadline across the art
inventory and test suites. Run `tests/container/run test:art` separately for
a rebuild comparison. See [check commands](development.md#container-profile-and-ci)
for time limits and focused runs.
Read-only Make categories use `/work/source` inside the existing writable `/work`
tmpfs. Writable exec mounts the
checkout at `/opt/check/work` with the image's locked dependencies read-only at
its `node_modules` (see [check commands](development.md#container-profile-and-ci)).

## Runner and hook compatibility

The detached receipt adapter keeps its direct `tests/container/check`
categories and their recipes. The delivery gate runs `make typecheck` and
`make smoke` (see [delivery gate](delivery.md#delivery-gate)). Hook and type
checks belong to `lint`; tests use at most four workers; build writes the
Build Output `.cloudflare/output/v1/`. Source checks run on the Node.js version in
`.nvmrc`: Make and `tools/checks.mjs` pass it to `tests/container/Dockerfile`, whose
build fails when its pinned base image holds another version.

Hook proof uses an owned scratch Git repository and explicit container evidence
output, preserving dirty caller files, hooks and staged changes. Default native
hook evidence stays in owned scratch. Ordinary lint-staged fixes remain enabled.

This source package does not change delivery configuration, schedules, live
control or the loaded resident. Publication and resident actions remain with
their existing owners and approval requirements.

## Evidence

CI executes Make directly and records stable source fingerprints, logs and the
exact exported build. The generic source-tar hash and the detached adapter's
source fingerprint remain distinct formats. Never relabel a result from one
execution path as another. Browser proof requires matching source receipts and
the actual reviewed Build Output copy.
