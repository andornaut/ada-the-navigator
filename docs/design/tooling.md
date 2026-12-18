# Tooling

The npm build, check, lint, test and typecheck scripts call `tests/container/check`.
Only `typecheck` and `bundle` can run directly. Make starts the check container
from the dependency image CI also uses. Containers start below a one-minute
load of 20 and use at most four CPUs and four test workers.

The `Test` workflow always runs lint. A verified change confined to `docs/`
skips its test job. An admitted main push runs `make test` and delegates the
production build to the protected delivery workflow. Other tested changes run
`make test build`. `AI attributions` runs separately.

The Vite build reads `pages/` and
`public/`, compacts emitted JSON and writes the Cloudflare Build Output to
`.cloudflare/output/v1/`, the only directory the hosted delivery deploys.
`docs/` is never served or packaged.

Reference: [checks](../reference/checks.md), [container adoption](../reference/container-adoption.md),
[download size](../reference/download-size.md), [Developing](../../README.md#developing),
[Deploying](../../README.md#deploying).

## Work items

| ID       | Title                                                                     | Link                               |
| -------- | ------------------------------------------------------------------------- | ---------------------------------- |
| ada-0002 | Prune test runtime per the testing policy                                 | [ada-0002.md](../work/ada-0002.md) |
| ada-0005 | Run only lint and attribution checks for docs-only changes                | [ada-0005.md](../work/ada-0005.md) |
| ada-0006 | Adopt design and work files                                               | [ada-0006.md](../work/ada-0006.md) |
| ada-0018 | Set up the browser starter, kit smoke tests and isolated checks           | [ada-0018.md](../work/ada-0018.md) |
| ada-0020 | Build for Cloudflare assets-only deployment with hourly delivery          | [ada-0020.md](../work/ada-0020.md) |
| ada-0022 | Admit local checks on resource availability and run them through Make     | [ada-0022.md](../work/ada-0022.md) |
| ada-0024 | Align staged checks, CI and lint tooling with the canonical configuration | [ada-0024.md](../work/ada-0024.md) |
| ada-0034 | Precache for offline play with install and update offers                  | [ada-0034.md](../work/ada-0034.md) |
| ada-0042 | Adopt published game-kit and art-kit releases                             | [ada-0042.md](../work/ada-0042.md) |
| ada-0044 | Adopt published delivery-kit releases                                     | [ada-0044.md](../work/ada-0044.md) |
| ada-0046 | Add the headless Stardust pacing simulation                               | [ada-0046.md](../work/ada-0046.md) |
| ada-0051 | Harden the browser smoke harness                                          | [ada-0051.md](../work/ada-0051.md) |
| ada-0071 | Close the three-game tooling gaps and show the build version              | [ada-0071.md](../work/ada-0071.md) |
| ada-0075 | Allow the Web Analytics beacon in the CSP                                 | [ada-0075.md](../work/ada-0075.md) |
| ada-0118 | Compact production JSON and precache galaxies progressively               | [ada-0118.md](../work/ada-0118.md) |
| ada-0126 | Preserve committed source identity in isolated checks                     | [ada-0126.md](../work/ada-0126.md) |
| ada-0131 | Permit optional analytics only on the landing page                        | [ada-0131.md](../work/ada-0131.md) |
| ada-0203 | Cut over to coordination-kit 1 and delivery-kit 5                         | [ada-0203.md](../work/ada-0203.md) |
| ada-0276 | Pin delivery-kit 5.0.1 and coordination-kit 1.0.1                         | [ada-0276.md](../work/ada-0276.md) |
| ada-0288 | Pin game-kit 0.58.1 so Android Chrome installs complete                   | [ada-0288.md](../work/ada-0288.md) |
| ada-0293 | Pin game-kit 0.58.2, delivery-kit 5.0.2 and coordination-kit 1.0.2        | [ada-0293.md](../work/ada-0293.md) |
| ada-0294 | Pin delivery-kit 6.0.0 and coordination-kit 1.2.0                         | [ada-0294.md](../work/ada-0294.md) |
| ada-0299 | Track every user request as a work item and pin coordination-kit 1.3.0    | [ada-0299.md](../work/ada-0299.md) |
| ada-0312 | Pin delivery-kit 6.1.1 and coordination-kit 2.0.1                         | [ada-0312.md](../work/ada-0312.md) |
| ada-0324 | Adopt game-kit 0.59.1 and install the complete build under one loader     | [ada-0324.md](../work/ada-0324.md) |
| ada-0327 | Pin art-kit 0.32.0 for the decoded WebP checks                            | [ada-0327.md](../work/ada-0327.md) |
| ada-0328 | Pin delivery-kit 6.1.2 and coordination-kit 2.1.2                         | [ada-0328.md](../work/ada-0328.md) |
| ada-0331 | Pin delivery-kit 7.0.0 and coordination-kit 3.0.0                         | [ada-0331.md](../work/ada-0331.md) |
| ada-0332 | Retire generated Ada thrust and Classic idle SVGs                         | [ada-0332.md](../work/ada-0332.md) |
| ada-0344 | Use the workspace memory limit for browser and preview containers         | [ada-0344.md](../work/ada-0344.md) |
| ada-0348 | Discover deployed updates after reconnect and resume                      | [ada-0348.md](../work/ada-0348.md) |
| ada-0349 | Check for updates when returning to Start                                 | [ada-0349.md](../work/ada-0349.md) |
| ada-0351 | Reuse keyline textures across animation frames                            | [ada-0351.md](../work/ada-0351.md) |
| ada-0391 | Drop the routine alternate-world test run                                 | [ada-0391.md](../work/ada-0391.md) |
| ada-0393 | Restructure the source into named layers with one entry per area          | [ada-0393.md](../work/ada-0393.md) |
| ada-0403 | Track Docker updates for Ada's check container                            | [ada-0403.md](../work/ada-0403.md) |
| ada-0405 | Reduce redundant tests and suite runtime                                  | [ada-0405.md](../work/ada-0405.md) |
| ada-0408 | Adopt Delivery Kit 8.6.0 with the existing gate                           | [ada-0408.md](../work/ada-0408.md) |
| ada-0413 | Start version discovery earlier and show continuous update progress       | [ada-0413.md](../work/ada-0413.md) |
| ada-0419 | Pause flight for a ready update offer                                     | [ada-0419.md](../work/ada-0419.md) |
| ada-0426 | Fix flight hitches after resume and around Whirlpool currents             | [ada-0426.md](../work/ada-0426.md) |
| ada-0438 | Prepare visible destinations during flight transitions                    | [ada-0438.md](../work/ada-0438.md) |
| ada-0439 | Shrink the playable galaxy chart to 180,000 units                         | [ada-0439.md](../work/ada-0439.md) |
| ada-0498 | Share duplicated helpers and finish the remaining layer moves             | [ada-0498.md](../work/ada-0498.md) |
| ada-0531 | Prune the routine test suite                                              | [ada-0531.md](../work/ada-0531.md) |
| ada-0560 | Refine source layout and cooperating interfaces                           | [ada-0560.md](../work/ada-0560.md) |
| ada-0562 | Refactor Ada's private module boundaries                                  | [ada-0562.md](../work/ada-0562.md) |
| ada-0579 | Pin source and test tooling to Node 24.23.0                               | [ada-0579.md](../work/ada-0579.md) |
| ada-0585 | Pin Markdown checks to markdownlint-cli2 0.24.2                           | [ada-0585.md](../work/ada-0585.md) |
| ada-0588 | Qualify the Delivery Kit 8.10.0 app pin                                   | [ada-0588.md](../work/ada-0588.md) |
| ada-0591 | Prepare the GitHub CI delivery build                                      | [ada-0591.md](../work/ada-0591.md) |
| ada-0592 | Qualify the Delivery Kit 8.10.1 app pin                                   | [ada-0592.md](../work/ada-0592.md) |
| ada-0604 | Use a supported patched minimatch in the lint tooling                     | [ada-0604.md](../work/ada-0604.md) |
| ada-0659 | Audit and adopt reusable Game Kit features                                | [ada-0659.md](../work/ada-0659.md) |
| ada-0660 | Reduce intermittent flight and map slowdowns                              | [ada-0660.md](../work/ada-0660.md) |
| ada-0699 | Audit hidden flight rendering under full-screen overlays                  | [ada-0699.md](../work/ada-0699.md) |
| ada-0661 | Reuse the Delivery Kit Docker setup in CI                                 | [ada-0661.md](../work/ada-0661.md) |
| ada-0662 | Update the Node toolchain to 24.24.0                                      | [ada-0662.md](../work/ada-0662.md) |
| ada-0665 | Prefer unit coverage over repeated integration tests                      | [ada-0665.md](../work/ada-0665.md) |
| ada-0678 | Pin published Delivery Kit 11.1.0                                         | [ada-0678.md](../work/ada-0678.md) |
| ada-0687 | Pin published Delivery Kit 11.2.0                                         | [ada-0687.md](../work/ada-0687.md) |
| ada-0718 | Pin published Delivery Kit 12.2.0                                         | [ada-0718.md](../work/ada-0718.md) |
| ada-0735 | Bring the routine Ada test gate under ten minutes                         | [ada-0735.md](../work/ada-0735.md) |
| ada-0736 | Adopt shared art validation and rebuild selection                         | [ada-0736.md](../work/ada-0736.md) |
| ada-0756 | Adopt Game Kit 0.179.1 focus fixes                                        | [ada-0756.md](../work/ada-0756.md) |
| ada-0758 | Shorten Ada's scheduled pre-push gate                                     | [ada-0758.md](../work/ada-0758.md) |
| ada-0759 | Adopt Delivery Kit 12.3.0                                                 | [ada-0759.md](../work/ada-0759.md) |
| ada-0768 | Pin ShellCheck 0.12.0 in Ada check images                                 | [ada-0768.md](../work/ada-0768.md) |
| ada-0769 | Adopt Delivery Kit 12.4.0                                                 | [ada-0769.md](../work/ada-0769.md) |
| ada-0779 | Memoize enemy fire order with getOrInsertComputed                         | [ada-0779.md](../work/ada-0779.md) |
| ada-0781 | Adopt Art Kit 0.43.0                                                      | [ada-0781.md](../work/ada-0781.md) |
| ada-0782 | Adopt Game Kit 0.180.0                                                    | [ada-0782.md](../work/ada-0782.md) |
| ada-0787 | Adopt Game Kit 0.181.0                                                    | [ada-0787.md](../work/ada-0787.md) |
| ada-0790 | Stop using Delivery Kit source identity                                   | [ada-0790.md](../work/ada-0790.md) |
| ada-0791 | Adopt Art Kit 0.44.0                                                      | [ada-0791.md](../work/ada-0791.md) |
