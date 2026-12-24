import { afterAll, expect, vi } from "vitest";

// Files of the shared project (src/build/testProjects.ts) meet what earlier files in their worker
// left behind. Spies are undone after each file, and a file fails when any other change to a
// global, the clock, the environment or a built-in remains. The game's data is frozen, so a test
// that changes it fails at that line.
const HOLDERS: Readonly<Record<string, object>> = {
  "Array.prototype": Array.prototype,
  Date,
  JSON,
  Math,
  "Number.prototype": Number.prototype,
  Object,
  "Object.prototype": Object.prototype,
  "String.prototype": String.prototype,
  URL,
  console,
  crypto,
  globalThis,
  performance,
  "process.env": process.env,
};

/** Every value a holder offers itself or through its class, by name. */
function valuesHeld(): Map<string, unknown> {
  const values = new Map<string, unknown>();
  for (const [holder, target] of Object.entries(HOLDERS)) {
    const parent = Object.getPrototypeOf(target) as object | null;
    const names = new Set([
      ...Object.getOwnPropertyNames(target),
      ...(parent === null || parent === Object.prototype || parent === Function.prototype
        ? []
        : Object.getOwnPropertyNames(parent)),
    ]);
    for (const name of names) {
      // Vitest keeps its own state per file under these names.
      if (!name.startsWith("__vitest")) {
        values.set(`${holder}.${name}`, Reflect.get(target, name));
      }
    }
  }
  return values;
}

const frozen = new Set<object>();
function freeze(value: unknown): void {
  if (typeof value !== "object" || value === null || frozen.has(value)) {
    return;
  }
  const parent = Object.getPrototypeOf(value) as object | null;
  if (parent === null || parent === Object.prototype || parent === Array.prototype) {
    frozen.add(value);
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
}
const data = import.meta.glob<object>(["/src/data/*.ts", "!/src/data/*.test.ts"], { eager: true });
for (const module of Object.values(data)) {
  Object.values(module).forEach(freeze);
}

const before = valuesHeld();

afterAll(() => {
  vi.restoreAllMocks();
  const after = valuesHeld();
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter(
    (name) => before.has(name) !== after.has(name) || !Object.is(before.get(name), after.get(name)),
  );
  expect(changed, "Put these back, or replace them in a way testProjects.ts isolates").toEqual([]);
});
