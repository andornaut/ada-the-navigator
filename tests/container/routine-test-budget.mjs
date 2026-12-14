import { spawnSync } from "node:child_process";

const [configured, command, ...args] = process.argv.slice(2);
if (!/^[1-9][0-9]*$/u.test(configured ?? "") || !command) {
  console.error("A routine test command and positive CHECK_TIMEOUT_SECONDS are required.");
  process.exit(2);
}

const seconds = Math.min(600, Number(configured));
const started = process.hrtime.bigint();
// Budget records stay off stdout, which can carry a build or test output archive.
console.error(JSON.stringify({ event: "routine-test-budget-start", budgetMs: seconds * 1000 }));
const result = spawnSync("timeout", ["--signal=KILL", `${seconds}s`, command, ...args], {
  stdio: "inherit",
});
const elapsed = process.hrtime.bigint() - started;
const expired = elapsed >= BigInt(seconds) * 1_000_000_000n;
const exitCode = expired ? 124 : (result.status ?? 1);
console.error(
  JSON.stringify({
    event: "routine-test-budget-complete",
    elapsedMs: Number(elapsed / 1_000_000n),
    expired,
    exitCode,
    signal: result.signal,
    spawnError: result.error?.code ?? null,
  }),
);
process.exitCode = exitCode;
