# Tooling

The npm build, check, lint, test and typecheck scripts call `tests/container/check`.
Only `typecheck` and `bundle` can run directly. Make starts the check container
from the dependency image CI also uses. Containers start below a one-minute
load of twice the CPU count and use at most four CPUs and four test workers.

The `Test` workflow always runs lint. A verified change confined to `docs/`
skips its test job. An admitted main push runs `make test` and delegates the
production build to the protected delivery workflow. Other tested changes run
`make test build`. `AI attributions` runs separately.

The Vite build reads `pages/` and
`public/`, compacts emitted JSON and writes the Cloudflare Build Output to
`.cloudflare/output/v1/`, the only directory the hosted delivery deploys.
`docs/` is never served or packaged.

Reference: [development](../reference/development.md), [delivery](../reference/delivery.md), [container adoption](../reference/container-adoption.md),
[download size](../reference/download-size.md), [Developing](../../README.md#developing),
[Deploying](../../README.md#deploying).
