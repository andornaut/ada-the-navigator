import type { JobType } from "../../data/jobs.ts";
import type { LabelKey } from "../../data/labels.ts";
import { rematchOf } from "../../data/rematches.ts";
import { fill } from "../shop.ts";
import type { JobOffer } from "../types.ts";

export function projectJobText(
  label: (key: LabelKey) => string,
  placeLabel: (id: string) => string,
  poiName: (id: string) => string | undefined,
  job: Readonly<Pick<JobOffer, "item" | "target" | "type">>,
): { readonly detail: string; readonly title: string } {
  const captain = job.type === "rematch" ? (rematchOf(job.item)?.captain ?? "") : "";
  const titles: Record<JobType, string> = {
    bounty: fill(label("bountyTitle"), { target: job.item }),
    delivery: fill(label("deliveryTitle"), {
      item: job.item,
      place: placeLabel(job.target.id),
    }),
    rematch: fill(label("rematchTitle"), { captain }),
    rescue: fill(label("rescueTitle"), { craft: job.item }),
    search: fill(label("searchTitle"), { item: job.item }),
    survey: fill(label("surveyTitle"), {
      landmark: poiName(job.target.id) ?? "",
    }),
  };
  return {
    detail: fill(label(`${job.type}About`), { captain }),
    title: titles[job.type],
  };
}
