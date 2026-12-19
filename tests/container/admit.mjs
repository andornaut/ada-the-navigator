import { availableParallelism, loadavg } from "node:os";

const [phase, ...extra] = process.argv.slice(2);
if (
  !["build-image", "typecheck", "lint", "test", "build", "exec"].includes(phase) ||
  extra.length
) {
  console.error("Resource admission requires one known phase.");
  process.exit(2);
}
// Admission matches Delivery Kit's default load limit: twice the CPU count.
const limit = 2 * availableParallelism();
const load1 = loadavg()[0];
const allowed = load1 < limit;
console.error(JSON.stringify({ event: "resource-admission", phase, load1, limit, allowed }));
process.exitCode = allowed ? 0 : 1;
