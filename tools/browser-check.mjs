import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  closeSync,
  copyFileSync,
  createReadStream,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { guard, snapshot } from "./checks.mjs";
import { PREVIEW_MARGIN_SECONDS, SMOKE_LIMIT_SECONDS } from "./smoke-limit.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const evidenceRoot = resolve(root, ".check-results");

function docker(args, options = {}) {
  const result = spawnSync("docker", args, { encoding: "utf8", timeout: 30000, ...options });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`docker ${args[0]}: ${result.stderr}`);
  }
  return result.stdout?.trim();
}

function json(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function save(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function artifactHash(directory, excluded) {
  const hash = createHash("sha256");
  function visit(path) {
    if (path === excluded) {
      return;
    }
    const stat = lstatSync(path);
    if (stat.isDirectory()) {
      for (const entry of readdirSync(path).sort()) {
        visit(resolve(path, entry));
      }
    } else if (stat.isFile()) {
      hash.update(relative(directory, path));
      hash.update(readFileSync(path));
    } else {
      throw new Error("Artifact contains a non-regular file");
    }
  }
  visit(directory);
  return hash.digest("hex");
}

function stageCheckout(gate, source, checkout) {
  const { image } = json(resolve(gate, "startup.json"));
  if (!/^sha256:[a-f0-9]{64}$/.test(image ?? "")) {
    throw new Error("Gate evidence is missing an exact dependency image ID");
  }
  for (const name of source.files) {
    const from = resolve(root, name);
    if (existsSync(from)) {
      const to = resolve(checkout, name);
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(from, to);
    }
  }
  if (source.fingerprint !== snapshot().fingerprint) {
    throw new Error("Source changed while preparing the browser checkout");
  }
  const stagedFingerprint = artifactHash(checkout);
  const helper = docker(["create", "--pull", "never", "--entrypoint", "node", image, "--version"]);
  const lock = resolve(dirname(checkout), "dependency-lock.json");
  try {
    docker(["cp", `${helper}:/opt/check/package-lock.json`, lock]);
    const lockBytes = readFileSync(lock);
    if (!lockBytes.equals(readFileSync(resolve(checkout, "package-lock.json")))) {
      throw new Error("Gate dependency image lock differs from the browser checkout lock");
    }
    docker(["cp", `${helper}:/opt/check/node_modules`, checkout]);
    return {
      dependencyImage: image,
      dependencyLock: createHash("sha256").update(lockBytes).digest("hex"),
      stagedFingerprint,
    };
  } finally {
    try {
      rmSync(lock, { force: true });
    } finally {
      docker(["rm", helper]);
    }
  }
}

// The site files in a gate's evidence: the Build Output's assets, which the gate copies from
// .cloudflare/output/v1/ to build-output/.
const SITE = "build-output/workers/default/assets";

// The gating smoke, or Art's review captures (`--captures`): each runs against the gate's built
// artifact in the same isolated containers and is collected the same way.
const RUNS = {
  browser: { prefix: "ada-browser", script: "/source/tools/browser-smoke.mjs" },
  captures: { prefix: "ada-captures", script: "/source/tools/browser-captures.mjs" },
};

function start(argument, mode = "browser", sets = []) {
  guard(false);
  const gate = realpathSync(resolve(root, argument ?? ""));
  if (!gate.startsWith(`${realpathSync(evidenceRoot)}${sep}`)) {
    throw new Error("Gate evidence must be inside .check-results");
  }
  const proof = json(resolve(gate, "verification.json"));
  const source = snapshot();
  if (!proof.stable || proof.exitCode !== 0 || proof.after !== source.fingerprint) {
    throw new Error("Require successful gate evidence for the unchanged source");
  }
  const site = realpathSync(resolve(gate, SITE));
  if (!site.startsWith(`${gate}${sep}`)) {
    throw new Error("Artifact escapes gate evidence");
  }
  if (!lstatSync(resolve(site, "index.html")).isFile()) {
    throw new Error("Missing built index.html");
  }
  const name = `${RUNS[mode].prefix}-${randomUUID()}`;
  const directory = resolve(evidenceRoot, name);
  const checkout = resolve(directory, "checkout");
  mkdirSync(directory, { recursive: true });
  const receipt = { ...source, gate, artifact: artifactHash(site) };
  save(resolve(directory, "source.json"), receipt);
  const network = `${name}-net`;
  const group = String(lstatSync(root).gid);
  const common = [
    "create",
    "--cpus",
    "4",
    "--memory",
    "4g",
    "--pids-limit",
    "512",
    "--init",
    "--user",
    "19001:19001",
    "--group-add",
    group,
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges",
    "--network",
    network,
    "--env",
    "HOME=/tmp",
    "--workdir",
    "/tmp",
    "--entrypoint",
    "node",
    "--mount",
    `type=bind,source=${checkout},target=/source,readonly`,
    "--mount",
    `type=bind,source=${site},target=/site,readonly`,
  ];
  const created = [];
  let networkCreated = false;
  try {
    Object.assign(receipt, stageCheckout(gate, source, checkout));
    save(resolve(directory, "source.json"), receipt);
    docker(["network", "create", "--internal", network]);
    networkCreated = true;
    docker([
      ...common,
      "--name",
      `${name}-preview`,
      "--network-alias",
      "ada-preview",
      // The gate's check image: the Node the checks ran on, already present locally.
      receipt.dependencyImage,
      "/source/tools/browser-check.mjs",
      "serve",
    ]);
    created.push(`${name}-preview`);
    docker([
      ...common,
      "--name",
      name,
      "--shm-size",
      "256m",
      // The gate built this revision, so the Settings build label names it.
      "--env",
      `CHECK_REVISION=${source.head}`,
      "mcr.microsoft.com/playwright/mcp:v0.0.83",
      RUNS[mode].script,
      ...sets,
    ]);
    created.push(name);
    guard(false);
    docker(["start", `${name}-preview`]);
    guard(false);
    docker(["start", name]);
  } catch (error) {
    save(resolve(directory, "startup-error.json"), { message: error.message, created, network });
    try {
      for (const container of created) {
        logs(container, resolve(directory, `${container}.log`));
      }
      for (const container of created) {
        docker(["stop", "--time", "5", container]);
      }
      if (created.length) {
        docker(["rm", ...created]);
      }
      if (networkCreated) {
        docker(["network", "rm", network]);
      }
      rmSync(checkout, { recursive: true, force: true });
    } catch (cleanupError) {
      save(resolve(directory, "cleanup-error.json"), {
        message: cleanupError.message,
        created,
        network,
      });
    }
    throw new Error(`${error.message}; startup evidence: ${name}`, { cause: error });
  }
  console.log(name);
}

function logs(name, path) {
  const fd = openSync(path, "w");
  try {
    docker(["logs", name], { stdio: ["ignore", fd, fd] });
  } finally {
    closeSync(fd);
  }
}

function collect(name) {
  if (!/^ada-(?:browser|captures)-[a-f0-9-]{36}$/.test(name ?? "")) {
    throw new Error("Invalid browser run name");
  }
  const directory = resolve(evidenceRoot, name);
  const before = json(resolve(directory, "source.json"));
  const state = JSON.parse(docker(["inspect", "--format", "{{json .State}}", name]));
  if (state.Running) {
    console.error(`${name} is still running; collect it again later.`);
    process.exitCode = 75;
    return;
  }
  logs(name, resolve(directory, "browser.log"));
  logs(`${name}-preview`, resolve(directory, "preview.log"));
  let missingEvidence = false;
  try {
    docker(["cp", `${name}:/tmp/evidence/.`, directory]);
  } catch (error) {
    if (!/Could not find the file \/tmp\/evidence(?:\/\.)? in container /.test(error.message)) {
      throw error;
    }
    missingEvidence = true;
    writeFileSync(resolve(directory, "evidence-copy.txt"), error.message);
  }
  let after;
  let verificationError;
  let artifact;
  let stagedFingerprint;
  const checkout = resolve(directory, "checkout");
  try {
    after = snapshot();
    artifact = artifactHash(resolve(before.gate, SITE));
    if (before.stagedFingerprint !== undefined) {
      stagedFingerprint = artifactHash(checkout, resolve(checkout, "node_modules"));
    }
  } catch (error) {
    verificationError = error.message;
  }
  const stable =
    before.fingerprint === after?.fingerprint &&
    before.artifact === artifact &&
    before.stagedFingerprint === stagedFingerprint;
  save(resolve(directory, "verification.json"), {
    stable,
    head: before.head,
    before: before.fingerprint,
    after: after?.fingerprint ?? null,
    artifactBefore: before.artifact,
    artifactAfter: artifact ?? null,
    stagedBefore: before.stagedFingerprint ?? null,
    stagedAfter: stagedFingerprint ?? null,
    verificationError: verificationError ?? null,
    missingEvidence,
    exitCode: state.ExitCode,
  });
  docker(["stop", "--time", "5", `${name}-preview`]);
  docker(["rm", name, `${name}-preview`]);
  docker(["network", "rm", `${name}-net`]);
  if (before.stagedFingerprint !== undefined) {
    rmSync(checkout, { recursive: true });
  }
  console.log(directory);
  process.exitCode = stable && !missingEvidence ? state.ExitCode : 1;
}

// The site's _headers rules (securityHeadersPlugin in vite.config.ts) as Cloudflare reads them: a
// path pattern at the line start, where * matches any run of characters, then its indented
// "Name: value" lines. Comments start with #.
function headerRules(text) {
  const rules = [];
  for (const line of text.split("\n")) {
    if (line.trim() === "" || line.trimStart().startsWith("#")) {
      continue;
    }
    if (!/^\s/.test(line)) {
      rules.push({ headers: [], pattern: line.trim() });
      continue;
    }
    const colon = line.indexOf(":");
    if (colon < 0 || rules.length === 0) {
      throw new Error(`Unreadable _headers line: ${line}`);
    }
    rules.at(-1).headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
  }
  return rules;
}

// The headers for a path: every matching rule's, in file order, a repeated name joined with ", "
// as Cloudflare joins them. Cache-Control is left out: the preview serves no-store, so each run
// fetches the files under test.
function headersFor(pathMatches, rules, pathname) {
  const headers = {};
  for (const rule of rules.filter(({ pattern }) => pathMatches(pattern, pathname))) {
    for (const [name, value] of rule.headers) {
      if (name.toLowerCase() !== "cache-control") {
        headers[name] = headers[name] === undefined ? value : `${headers[name]}, ${value}`;
      }
    }
  }
  return headers;
}

async function serve() {
  const { pathMatches } = await import("@andornaut/game-kit/build/securityHeaders");
  const { HEADERS_FILE_NAME } = await import("@andornaut/game-kit/build/securityHeadersPlugin");
  const rules = headerRules(readFileSync(resolve("/site", HEADERS_FILE_NAME), "utf8"));
  const types = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".ico": "image/x-icon",
    ".webmanifest": "application/manifest+json",
  };
  const server = createServer((request, response) => {
    try {
      const url = new URL(request.url, "http://ada-preview:4173");
      if (url.pathname === "/play") {
        response.writeHead(308, { Location: `/play/${url.search}` });
        response.end();
        return;
      }
      const path = resolve(
        "/site",
        `.${decodeURIComponent(url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname)}`,
      );
      if (!path.startsWith("/site/") || !lstatSync(path).isFile()) {
        throw new Error("Missing asset");
      }
      const type = Object.entries(types).find(([extension]) => path.endsWith(extension))?.[1];
      response.writeHead(200, {
        ...headersFor(pathMatches, rules, url.pathname),
        "Content-Type": type ?? "application/octet-stream",
        "Cache-Control": "no-store",
      });
      const stream = createReadStream(path);
      stream.on("error", () => response.destroy());
      stream.pipe(response);
    } catch {
      response.writeHead(404);
      response.end("Not found");
    }
  });
  server.listen(4173, "0.0.0.0");
  // The preview outlives the smoke's own limit, so the smoke always times out first.
  setTimeout(() => process.exit(0), (SMOKE_LIMIT_SECONDS + PREVIEW_MARGIN_SECONDS) * 1000);
}

try {
  const [command, ...rest] = process.argv.slice(2);
  const captures = rest[0] === "--captures";
  // Art review capture sets to run, by name (tools/browser-captures.mjs); none runs the default.
  const [argument, ...sets] = captures ? rest.slice(1) : rest;
  if (command === "start" && argument !== undefined && (captures || sets.length === 0)) {
    if (sets.some((set) => !/^[a-z][a-z0-9-]*$/.test(set))) {
      throw new Error("Capture set names are lowercase words joined by hyphens");
    }
    start(argument, captures ? "captures" : "browser", sets);
  } else if (command === "collect" && rest.length === 1) {
    collect(argument);
  } else if (command === "serve" && rest.length === 0) {
    await serve();
  } else {
    console.error(
      "Usage: node tools/browser-check.mjs start <gate-evidence-directory> | " +
        "start --captures <gate-evidence-directory> [set ...] | collect <run-name>",
    );
    process.exitCode = 2;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
