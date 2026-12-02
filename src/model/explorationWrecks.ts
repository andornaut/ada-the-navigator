/** The suffix on an exploration site's id that names its frigate wreck. */
export const EXPLORATION_WRECK_SUFFIX = ":salvage";

/** The id of exploration site `siteId`'s frigate wreck. */
export function explorationWreckId(siteId: string): string {
  return `${siteId}${EXPLORATION_WRECK_SUFFIX}`;
}

/** The exploration site an object id names as its frigate wreck, else undefined. */
export function explorationWreckSite(id: string): string | undefined {
  return id.startsWith("poi:") && id.endsWith(EXPLORATION_WRECK_SUFFIX)
    ? id.slice(0, -EXPLORATION_WRECK_SUFFIX.length)
    : undefined;
}
