// The installed-app Exit disc: each Pause pose with Archie's door and arrow in place of the bars.

/** Archie's open door frame and outward arrow, adapted at native size. */
export const EXIT_PATH = "M3 2H12V7H10V4H5V16H10V13H12V18H3ZM7 9H14V6L18.5 10L14 14V11H7Z";

/**
 * The Exit disc for one Pause pose's SVG. The native-size door and arrow balance around the disc
 * centre by painted area, with no pose-specific offset.
 */
export function exitDisc(pause: string): string {
  const disc = pause.replace(
    /<path fill="([^"]+)" d="[^"]+"\s*\/>/u,
    `<path fill="$1" d="${EXIT_PATH}" transform="translate(8.6 7.5)" />`,
  );
  if (disc === pause) throw new Error("The Pause pose is missing its disc glyph path");
  return disc;
}
