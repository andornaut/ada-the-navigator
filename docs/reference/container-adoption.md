# Container compatibility

## Check entry points

`make check` is the standard container entry. The optional `lint`, `test` and
`build` aliases support this repository's CI split. Native npm commands execute
directly in the calling environment, without Make. CI uses the Make profile
because the repository has a custom Dockerfile with its required dependency
cache and inner dispatcher.

`tests/container/run` has SHA-256
`6284cfd5252877bcc863fabcb8d2f68f7b5375e26f27717c7ed134a751b63968`.
The image build, dependency installation, literal command handling, exports,
network profile, resource admission callback and provenance rules are unchanged.
Read-only Make categories use `/work/source` inside the existing writable `/work`
tmpfs, so identity staging remains on that filesystem. Writable exec retains
`/work`. There is no separate native-command container interface.

## Runner and hook compatibility

The delivery runner and detached receipt adapter keep their direct
`tests/container/check` categories and their recipes. Hook and type
checks belong to `lint`; tests use at most four workers; build writes `dist/`
and performs the Wrangler packaging dry run. Source checks build with Node.js
24.23.0. The scheduled runner uses the immutable gate image ID in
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
the actual reviewed `dist/` copy.
