/** Keep the last admitted presentation under a cover, unless its owner requests a read-only update. */
export function createCoveredPaint<T>() {
  let flight: object | null = null;
  let markers: readonly T[] = [];
  return (
    current: object | null,
    covered: boolean,
    eligible: boolean,
    read: () => readonly T[],
    refreshCovered = false,
  ): readonly T[] => {
    if (!eligible || current !== flight) {
      flight = current;
      markers = [];
    }
    if (current && eligible && (!covered || refreshCovered)) {
      markers = read();
    }
    return markers;
  };
}
