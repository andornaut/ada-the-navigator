// Committed-art validation across every phase: each stale phase reports its sets and the
// --regenerate phase that refreshes them, so one run lists all the work instead of the first.

/** Output hooks for one phase's validation, as Art Kit's buildCommand takes them. */
export interface ValidationOutput {
  readonly log: (line: string) => void;
  readonly error: (line: string) => void;
}

/** Runs one named phase's validation with the given output hooks and returns its exit status. */
export type ValidatePhase = (output: ValidationOutput, phase: string) => Promise<number>;

const AFFECTED = "Affected art sets: ";
const STALE = "Art validation is stale; use --regenerate";

/** The line naming a stale phase's sets and the command that regenerates them. */
export function staleLine(phase: string, sets: string | undefined): string {
  const command = `node art/build.ts --regenerate ${phase}`;
  return sets === undefined
    ? `Stale: ${phase} (regenerate with: ${command})`
    : `Stale: ${sets} (regenerate with: ${command})`;
}

/**
 * Validates every phase in order, passing other output through unchanged. A phase's Art Kit
 * stale report (its affected sets, then the stale error) becomes one staleLine on `output.error`.
 * Returns the first nonzero status, or 0.
 */
export async function validatePhases(
  output: ValidationOutput,
  validate: ValidatePhase,
  phases: readonly string[],
): Promise<number> {
  let status = 0;
  for (const phase of phases) {
    let affected: string | undefined;
    const result = await validate(
      {
        error: (line) => {
          if (line !== STALE) return output.error(line);
          output.error(staleLine(phase, affected));
          affected = undefined;
        },
        log: (line) => {
          if (line.startsWith(AFFECTED)) affected = line.slice(AFFECTED.length);
          else output.log(line);
        },
      },
      phase,
    );
    if (affected !== undefined) output.log(`${AFFECTED}${affected}`);
    if (status === 0) status = result;
  }
  return status;
}
