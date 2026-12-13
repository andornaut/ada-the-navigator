# Container compatibility

## Check entry points

`make check` is the standard container entry. The optional `lint`, `test` and
`build` aliases support this repository's CI split. Most npm commands execute
directly in the calling environment. `npm run test:game-kit` invokes the capped
launcher for the five consumer suites. CI uses the Make profile
because the repository has a custom Dockerfile with its required dependency
cache and inner dispatcher.

`tests/container/run` has SHA-256
`7109193f5c52089d85bf5794e0d068f3e5ac9b5f68133bbe20fe4c91b9e48084`.
The launcher enforces a 4 GiB ceiling for image builds and containers.
Unfiltered Make test runs give the art rebuild and the test suites separate
container timeouts against one source snapshot.
Read-only Make categories use `/work/source` inside the existing writable `/work`
tmpfs, so identity staging remains on that filesystem. Writable exec retains
`/work`.

## Runner and hook compatibility

The delivery runner and detached receipt adapter keep their direct
`tests/container/check` categories and their recipes. Hook and type
checks belong to `lint`; tests use at most four workers; build writes the
Build Output `.cloudflare/output/v1/`. Source checks build with Node.js
24.24.0. The scheduled runner uses the immutable gate image ID in
`delivery-kit.json`.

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
