import { CONTENT } from "../data/content.ts";

export function trackingLabel(tracked: boolean): string {
  return tracked ? CONTENT.labels.untrack! : CONTENT.labels.track!;
}
