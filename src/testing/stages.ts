import { it } from "vitest";

/**
 * Test support: declares one scenario's stages as ordered tests that share the scenario's state,
 * so no single test carries the whole simulation. Vitest runs a file's tests in declaration order
 * in one worker. A stage whose predecessor failed or did not run fails at once, rather than
 * passing against state its predecessor never produced.
 */
export function scenarioStages(): (title: string, body: () => void) => void {
  const titles: string[] = [];
  let completed = 0;
  return (title, body) => {
    const index = titles.push(title) - 1;
    it(title, () => {
      if (completed !== index) {
        throw new Error(`Stage "${title}" needs stage "${titles[completed]}" to pass first`);
      }
      body();
      completed++;
    });
  };
}
