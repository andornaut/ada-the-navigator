import type { JobType } from "../data/jobs.ts";
import type { TaskCategory } from "../data/taskCategories.ts";
import type { Vec } from "../data/types.ts";
import type { ContextQuestDetails } from "./questObjectLinks.ts";
import type { TargetSymbol } from "./targetMarkers.ts";

type PennyCategory = "station" | "objective" | "discovery";

export interface PennyPoint extends Vec {
  readonly category: PennyCategory;
  readonly id: string;
  readonly known: boolean;
  readonly symbol: TargetSymbol;
  readonly jobType?: JobType;
  /** An ore field with no rock left: a grey pin. */
  readonly minedOut?: true;
  /** A zone's label, which its marker shows tracked or not (gameplay/quests.md "Zone markers"). */
  readonly zone?: string;
}
export interface PennyMarker extends PennyPoint {
  readonly identified: boolean;
  /** Its target's activity is offered or active: the repeat badge, upper left. */
  readonly repeat?: true;
  /** A friend here waits to tell Ada their story: the heart, in the repeat badge's place. */
  readonly friend?: true;
  readonly onScreen?: boolean;
  /** A hit target for visible Use artwork only, independent of tracker eligibility. */
  readonly useCalloutOnly?: true;
  readonly taskCategory?: TaskCategory;
  readonly trackedLabel?: string;
  readonly zoneLabel?: string;
}

interface MarkerPointDetails extends Pick<PennyMarker, "category" | "identified" | "symbol"> {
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
