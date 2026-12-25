/** Work in pieces: each `yield` ends one, and the next call to `next` does the following one. */
export type Pieces<T = void> = Generator<undefined, T>;

/** Does every piece left and returns their result. */
export function runPieces<T>(pieces: Pieces<T>): T {
  for (;;) {
    const step = pieces.next();
    if (step.done) {
      return step.value;
    }
  }
}
