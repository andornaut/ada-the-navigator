import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));
const containerId = "c".repeat(64);
const imageId = "d".repeat(64);
const sdkId = "e".repeat(64);
const resolvedSdk = "/opt/check/node_modules/@andornaut/delivery-kit/resolved/public-export.js";
const fakeDocker = `#!${process.execPath}
const { appendFileSync, copyFileSync, readFileSync, writeFileSync } = require('node:fs');
const args = process.argv.slice(2);
const command = args[0];
const scenario = process.env.CHECK_STARTUP_CASE;
const entry = {command, target: command === 'create' ? null : args.at(-1)};
const sdk = command === 'create'
  ? args[args.indexOf('--name') + 1].startsWith('ada-source-sdk-')
  : args.some(value => value.startsWith('${sdkId}'));
if (sdk) entry.sdk = true;
if (command === 'create') {
  entry.image = sdk ? args[args.indexOf('--entrypoint') + 2] : args.at(-5);
  entry.network = args[args.indexOf('--network') + 1];
  if (sdk) {
    entry.user = args[args.indexOf('--user') + 1];
    entry.workdir = args[args.indexOf('--workdir') + 1];
    entry.pull = args[args.indexOf('--pull') + 1];
    entry.readOnly = args.includes('--read-only');
    entry.eval = args.at(-1);
  }
}
if (command === 'cp') entry.source = args[1];
if (command === 'start' && sdk) entry.attached = args.includes('--attach');
appendFileSync(process.env.PROOF_COMMANDS, JSON.stringify(entry) + '\\n');
if (command === 'build') {
  readFileSync(0);
  if (scenario === 'build-fails') { console.error('fixture build failure'); process.exit(31); }
  writeFileSync(args[args.indexOf('--iidfile') + 1], 'sha256:${imageId}\\n');
} else if (command === 'create') {
  if (!sdk && scenario === 'create-fails') { console.error('fixture create failure'); process.exit(17); }
  console.log(sdk ? '${sdkId}' : '${containerId}');
} else if (command === 'cp') {
  if (scenario === 'identity-fails') { console.error('fixture SDK transfer failure'); process.exit(44); }
  copyFileSync(process.env.PROOF_IDENTITY_MODULE, args.at(-1));
} else if (command === 'start' && sdk) {
  if (scenario === 'resolution-fails') { console.error('fixture export resolution failure'); process.exit(45); }
  console.log(scenario === 'resolution-outside-package' ? '/tmp/unexpected.js' : '${resolvedSdk}');
} else if (command === 'start') {
  if (scenario !== 'success') { console.error('fixture start failure'); process.exit(23); }
  console.log('${containerId}');
} else if (command === 'inspect') {
  if (scenario === 'inspect-fails') { console.error('fixture inspection failure'); process.exit(42); }
  const running = scenario === 'running';
  const exited = scenario === 'exited';
  console.log(JSON.stringify({
    id:'${containerId}', status:running?'running':exited?'exited':'created', running,
    startedAt:running||exited?'2026-11-10T00:00:00Z':'0001-01-01T00:00:00Z'
  }));
} else if (command === 'rm') {
  if (!sdk && scenario === 'remove-fails') { console.error('fixture removal failure'); process.exit(43); }
} else { throw new Error('Unexpected Docker command: ' + command); }
`;

// Run the real CLI with controlled Docker responses, inside the existing isolated test gate.
function attempt(scenario: string) {
  const scratch = mkdtempSync(join(tmpdir(), "ada-startup-"));
  const project = join(scratch, "project");
  mkdirSync(join(project, "tools"), { recursive: true });
  cpSync(join(root, "tools/checks.mjs"), join(project, "tools/checks.mjs"));
  mkdirSync(join(project, "tests/container"), { recursive: true });
  writeFileSync(join(project, "tests/container/context"), "tests/container/Dockerfile\n");
  writeFileSync(join(project, "tests/container/Dockerfile"), "FROM scratch\n");
  writeFileSync(
    join(project, "tests/container/admit"),
    '#!/bin/sh\n[ "$CHECK_STARTUP_CASE" != admission-rejects ]\n',
    { mode: 0o755 },
  );
  writeFileSync(join(project, "package.json"), '{"private":true,"type":"module"}\n');
  writeFileSync(join(project, ".gitignore"), ".check-results/\n");
  execFileSync("git", ["init", "--quiet", "--initial-branch", "main"], { cwd: project });
  execFileSync("git", ["add", "."], { cwd: project });
  execFileSync(
    "git",
    [
      "-c",
      "user.name=Fixture User",
      "-c",
      "user.email=fixture@example.invalid",
      "-c",
      "core.hooksPath=/dev/null",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "--quiet",
      "--message",
      "Create fixture checkout",
    ],
    { cwd: project },
  );
  const commandsPath = join(scratch, "commands.jsonl");
  writeFileSync(commandsPath, "");
  writeFileSync(join(scratch, "docker"), fakeDocker, { mode: 0o755 });
  const preload = `import os from 'node:os'; import {syncBuiltinESMExports} from 'node:module';
let calls = 0;
os.loadavg = () => [${JSON.stringify(scenario)} === 'load-rises' && ++calls >= 3 ? 20 : 0,0,0];
syncBuiltinESMExports();`;
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      `data:text/javascript,${encodeURIComponent(preload)}`,
      join(project, "tools/checks.mjs"),
      "start",
      "all",
    ],
    {
      cwd: project,
      encoding: "utf8",
      env: {
        ...process.env,
        CHECK_STARTUP_CASE: scenario,
        PATH: `${scratch}:${process.env.PATH}`,
        PROOF_COMMANDS: commandsPath,
        PROOF_IDENTITY_MODULE: fileURLToPath(
          import.meta.resolve("@andornaut/delivery-kit/build/source-identity"),
        ),
      },
      timeout: 10000,
    },
  );
  if (result.error) {
    throw result.error;
  }
  const name = `${result.stdout}\n${result.stderr}`.match(/ada-check-[a-f0-9-]{36}/)?.[0];
  expect(name).toBeDefined();
  const receipt = JSON.parse(
    readFileSync(resolve(project, ".check-results", name!, "startup.json"), "utf8"),
  );
  const commands = readFileSync(commandsPath, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as { command: string; target: string | null; sdk?: boolean });
  return { commands, receipt, result };
}

function containerCommands(commands: { command: string; target: string | null; sdk?: boolean }[]) {
  return commands.filter(({ command, sdk }) => command !== "build" && !sdk);
}

describe("isolated check startup ownership", () => {
  it("records the created ID and starts it without removing a healthy container", () => {
    const { commands, receipt, result } = attempt("success");
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe(receipt.name);
    expect(receipt.containerId).toBe(containerId);
    expect(receipt.stage).toBe("started");
    expect(receipt.image).toBe(`sha256:${imageId}`);
    expect(receipt.sourceIdentity.commit).toMatch(/^[a-f0-9]{40}$/);
    expect(receipt.sourceIdentity.tree).toMatch(/^[a-f0-9]{40}$/);
    expect(receipt.sourceIdentity.digest).toMatch(/^[a-f0-9]{64}$/);
    const sdkCommands = commands.filter((command) => command.sdk);
    expect(sdkCommands.map(({ command }) => command)).toEqual(["create", "start", "cp", "rm"]);
    expect(sdkCommands[0]).toMatchObject({
      eval: expect.stringContaining(
        'import.meta.resolve("@andornaut/delivery-kit/build/source-identity")',
      ),
      image: `sha256:${imageId}`,
      network: "none",
      pull: "never",
      readOnly: true,
      user: "19001:19001",
      workdir: "/opt/check",
    });
    expect(sdkCommands[1]).toMatchObject({ attached: true, target: sdkId });
    expect(sdkCommands[2]).toMatchObject({ source: `${sdkId}:${resolvedSdk}` });
    expect(sdkCommands.at(-1)?.target).toBe(sdkId);
    expect(commands.filter((command) => !command.sdk)).toEqual([
      { command: "build", target: "-" },
      { command: "create", image: `sha256:${imageId}`, network: "none", target: null },
      { command: "start", target: containerId },
    ]);
  });

  it.each([
    ["resolution-fails", 45, "fixture export resolution failure"],
    ["resolution-outside-package", 1, "resolved outside the installed Delivery Kit"],
  ])(
    "starts no check container when SDK resolution is rejected (%s)",
    (scenario, code, message) => {
      const { commands, receipt, result } = attempt(scenario);
      expect(result.status).toBe(code);
      expect(result.stderr).toContain(message);
      expect(receipt.stage).toBe("identity");
      expect(receipt.cleanup).toBe("not-created");
      expect(containerCommands(commands)).toEqual([]);
      expect(commands.filter(({ sdk }) => sdk).map(({ command }) => command)).toEqual([
        "create",
        "start",
        "rm",
      ]);
    },
  );

  it("starts no check container when the public SDK transfer fails", () => {
    const { commands, receipt, result } = attempt("identity-fails");
    expect(result.status).toBe(44);
    expect(result.stderr).toContain("fixture SDK transfer failure");
    expect(receipt.stage).toBe("identity");
    expect(receipt.containerId).toBeNull();
    expect(receipt.cleanup).toBe("not-created");
    expect(containerCommands(commands)).toEqual([]);
    expect(commands.at(-1)).toEqual({ command: "rm", sdk: true, target: sdkId });
  });

  it("creates nothing when the check image cannot be built", () => {
    const { commands, receipt, result } = attempt("build-fails");
    expect(result.status).toBe(31);
    expect(result.stderr).toContain("fixture build failure");
    expect(receipt.stage).toBe("image");
    expect(receipt.cleanup).toBe("not-created");
    expect(commands.map(({ command }) => command)).toEqual(["build"]);
  });

  it("builds nothing when resource admission rejects the image phase", () => {
    const { commands, receipt, result } = attempt("admission-rejects");
    expect(result.status).toBe(1);
    expect(receipt.containerId).toBeNull();
    expect(commands).toEqual([]);
  });

  it("removes only its owned unstarted container when load rises after creation", () => {
    const { commands, receipt, result } = attempt("load-rises");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("load >=20");
    expect(result.stderr).toContain("startup.json");
    expect(receipt.cleanup).toBe("removed-unstarted");
    expect(containerCommands(commands).map(({ command }) => command)).toEqual([
      "create",
      "inspect",
      "rm",
    ]);
    expect(commands.at(-1)?.target).toBe(containerId);
  });

  it("preserves a failed create's exit status and reports unconfirmed ownership", () => {
    const { commands, receipt, result } = attempt("create-fails");
    expect(result.status).toBe(17);
    expect(result.stderr).toContain("fixture create failure");
    expect(receipt.containerId).toBeNull();
    expect(receipt.recovery).toContain("Creation is unconfirmed");
    expect(containerCommands(commands).map(({ command }) => command)).toEqual(["create"]);
  });

  it("cleans up an unstarted container after Docker rejects start", () => {
    const { commands, receipt, result } = attempt("start-fails");
    expect(result.status).toBe(23);
    expect(receipt.cleanup).toBe("removed-unstarted");
    expect(commands.at(-1)).toEqual({ command: "rm", target: containerId });
  });

  it.each(["running", "exited"])(
    "retains a %s container after an ambiguous start failure",
    (scenario) => {
      const { commands, receipt, result } = attempt(scenario);
      expect(result.status).toBe(23);
      expect(receipt.cleanup).toBe("retained");
      expect(receipt.recovery).toContain(`collect ${receipt.name}`);
      expect(containerCommands(commands).some(({ command }) => command === "rm")).toBe(false);
    },
  );

  it.each(["inspect-fails", "remove-fails"])(
    "does not mask the start error when cleanup %s",
    (scenario) => {
      const { receipt, result } = attempt(scenario);
      expect(result.status).toBe(23);
      expect(result.stderr).toContain("fixture start failure");
      expect(receipt.cleanup).toBe("retained");
      expect(receipt.cleanupError).toContain("fixture");
    },
  );
});
