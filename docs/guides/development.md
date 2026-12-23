# Development

Ada uses [Phaser](https://phaser.io/), TypeScript and Vite. The
[package manifest](../../package.json) and [lockfile](../../package-lock.json) pin art-kit and
game-kit. The [source architecture](../../src/README.md) describes how the game uses them.

## Run locally

Use Node.js 24.24.0 from [`.nvmrc`](../../.nvmrc). The package also supports Node.js 26 starting
at 26.12.0.

```bash
npm ci --ignore-scripts && \
  npm run prepare && \
  npm run dev
```

Open the URL printed by Vite, then follow Play to `/play/`. The website and game share an
origin, and the game keeps its [save data](../../src/README.md#save-data) in that browser.
`npm run prepare` enables the [Husky pre-commit hook](../../.husky/pre-commit), which formats
and checks staged files.

## Checks and builds

Use `make check` to run the full isolated profile, or `make lint`, `make test` and `make build`
for individual categories. They need Docker with a `docker build` that offers `--resource` and
`--ulimit`. See the [development reference](../reference/development.md) for the npm scripts, CI, and build
evidence.

`npm run build`, `preview` and `format` run on the host and need the dependencies installed first.

| Command           | Result                                                                     |
| ----------------- | -------------------------------------------------------------------------- |
| `npm run build`   | Build the website and game into the Build Output `.cloudflare/output/v1/`. |
| `npm run preview` | Build, then serve the Build Output locally through `vite preview`.         |
| `npm run format`  | Apply Prettier and ESLint fixes across the tree.                           |
| `npm run clean`   | Remove generated `.cloudflare/` and `.wrangler/`.                          |

## Delivery

[The Cloudflare configuration](../../cloudflare.config.ts) serves the site files in the Build
Output as [Cloudflare Workers static assets](https://developers.cloudflare.com/workers/static-assets/).
The [delivery reference](../reference/delivery.md) describes the existing
Delivery Kit runner, its schedule and required CI.
