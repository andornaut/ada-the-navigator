import type { DialogueCategory } from "../data/taskCategories.ts";

type TrackingKind = DialogueCategory | "station" | "other";

const TRACK_LABELS: Readonly<Record<TrackingKind, string>> = {
  job: "Track job",
  other: "Track",
  project: "Track project",
  station: "Track station",
  story: "Track quest",
};

export function trackingLabel(kind: TrackingKind, tracked: boolean): string {
  return tracked ? "Stop tracking" : TRACK_LABELS[kind];
}
