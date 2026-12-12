import type { JobType } from "../data/jobs.ts";
import type { TaskCategory } from "../data/taskCategories.ts";
import type { Vec } from "../data/types.ts";
import type { ContextQuestDetails } from "./questObjectLinks.ts";
import type { TargetSymbol } from "./targetMarkers.ts";

export type PennyCategory = "station" | "objective" | "discovery";

export interface PennyPoint extends Vec {
  readonly category: PennyCategory;
  readonly id: string;
  readonly known: boolean;
  readonly identifiable?: boolean;
  readonly symbol: TargetSymbol;
  readonly jobType?: JobType;
}
export interface PennyMarker extends PennyPoint {
  readonly identified: boolean;
  /** Its target is a posted lead's issuer: the lead badge, upper right, as on its Map chip. */
  readonly lead?: true;
  /** Its target's activity is offered or active: the repeat badge, upper left. */
  readonly repeat?: true;
  readonly onScreen?: boolean;
  /** A hit target for visible Use artwork only, independent of tracker eligibility. */
  readonly useCalloutOnly?: true;
  readonly taskCategory?: TaskCategory;
  readonly trackedLabel?: string;
}

export interface MarkerPointDetails extends Pick<
  PennyMarker,
  "category" | "identified" | "symbol"
> {
  readonly distance: number;
  readonly label?: string;
}

export type MarkerDetails =
  | {
      readonly kind: "quest";
      readonly details: ContextQuestDetails;
      readonly point: MarkerPointDetails;
    }
  | { readonly kind: "point"; readonly point: MarkerPointDetails };
