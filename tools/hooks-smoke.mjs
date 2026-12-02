import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== "--output")) {
  throw new Error("Usage: node tools/hooks-smoke.mjs [--output <proof.json>]");
}
const scratch = mkdtempSync(join(tmpdir(), "ada-hooks-"));
const output = args.length ? resolve(args[1]) : join(scratch, "hooks.json");
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
);
env.HUSKY = "1";

/** Runs a command in `cwd`, resolving with its exit status and combined output. */
function run(cwd, command, args) {
  return new Promise((done, fail) => {
    execFile(command, args, { cwd, encoding: "utf8", env }, (error, stdout, stderr) => {
      if (error && typeof error.code !== "number") {
        fail(error);
        return;
      }
      done({ output: `${stdout}${stderr}`, status: error ? error.code : 0 });
    });
  });
}

/** Runs a command in `cwd` that must succeed, resolving with its standard output. */
async function succeed(cwd, command, args) {
  const result = await run(cwd, command, args);
  process.stdout.write(result.output);
  assert.equal(result.status, 0, `${command} ${args.join(" ")} failed`);
  return result.output;
}

/**
 * A scratch repository holding the hook's configuration and the installed pre-commit dispatcher.
 * All prepare, staging, formatting and reset operations belong to it.
 */
async function project(name) {
  const directory = join(scratch, name);
  for (const file of [
    "package.json",
    ".lintstagedrc",
    "eslint.config.mjs",
    "eslint.config.base.mjs",
    "tools/eslint-import-layers.mjs",
    "tools/imports-check.ts",
    ".prettierrc",
    ".prettierignore",
    ".markdownlint-cli2.yaml",
    ".husky/pre-commit",
  ]) {
    const destination = join(directory, file);
    mkdirSync(dirname(destination), { recursive: true });
    cpSync(join(root, file), destination);
  }
  symlinkSync(join(root, "node_modules"), join(directory, "node_modules"));
  await succeed(directory, "git", ["init", "--quiet", "--initial-branch", "main"]);
  await succeed(directory, "npm", ["run", "prepare"]);
  assert.ok(
    existsSync(join(directory, ".husky/_/pre-commit")),
    "prepare must install the pre-commit dispatcher",
  );
  return directory;
}

/** Stages `source` as `fixture` in a fresh project and runs the installed pre-commit hook. */
async function commit(name, fixture, source) {
  const directory = await project(name);
  writeFileSync(join(directory, fixture), source);
  await succeed(directory, "git", ["add", fixture]);
  const hook = await run(directory, "sh", [".husky/_/pre-commit"]);
  return { directory, hook };
}

/** The hook formats a staged file and stages the formatted result. */
async function positive() {
  const fixture = "hook-check.ts";
  const { directory, hook } = await commit(
    "positive",
    fixture,
    "export const hookCheck={ready:true};\n",
  );
  try {
    process.stdout.write(hook.output);
    assert.equal(hook.status, 0, "Hook must accept a formattable file");
    const expected = "export const hookCheck = { ready: true };\n";
    assert.equal(
      readFileSync(join(directory, fixture), "utf8"),
      expected,
      "Hook must format the working file",
    );
    assert.equal(
      await succeed(directory, "git", ["show", `:${fixture}`]),
      expected,
      "Hook must stage its formatted result",
    );
  } finally {
    await reset(directory, fixture);
  }
}

/** The hook rejects a staged ESLint violation. */
async function negative() {
  const fixture = "hook-invalid.ts";
  const { directory, hook } = await commit(
    "negative",
    fixture,
    "export const hookInvalid: any = true;\n",
  );
  try {
    assert.ok(hook.status !== 0, "Hook must reject an ESLint violation");
    assert.match(
      hook.output,
      /@typescript-eslint\/no-explicit-any/,
      "Failure must come from the staged ESLint rule",
    );
  } finally {
    await reset(directory, fixture);
  }
}

async function reset(directory, fixture) {
  await run(directory, "git", ["reset", "--quiet"]);
  if (existsSync(join(directory, fixture))) {
    unlinkSync(join(directory, fixture));
  }
}

// The two proofs use separate scratch repositories, so they run at once.
const [accepted, rejected] = await Promise.allSettled([positive(), negative()]);
const proof = {
  positive: accepted.status === "fulfilled",
  negative: rejected.status === "fulfilled",
};
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${JSON.stringify(proof)}\n`);
console.log(JSON.stringify({ event: "hook-proof", project: scratch, output, ...proof }));
for (const result of [accepted, rejected]) {
  if (result.status === "rejected") {
    throw result.reason;
  }
}
