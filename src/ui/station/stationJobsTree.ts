import type { ComponentNode } from "@andornaut/game-kit/runtime/ui/layoutTree";

import { STATION_JOB_TYPE_LABELS } from "../../data/jobs.ts";
import type { StationJob, StationLabels } from "./station.ts";

export type StationJobRowSchema = {
  mark: {
    props: {
      readonly className: string;
      readonly text: string;
    };
    slots: never;
  };
  name: {
    props: {
      readonly detail: string;
      readonly lead?: string;
      readonly repeatable?: string;
      readonly title: string;
    };
    slots: never;
  };
  row: {
    props: { readonly ariaLabel: string; readonly id: string; readonly state: string };
    slots: "parts";
  };
  well: { props: { readonly glyphType: string }; slots: never };
};

export function stationJobTypeLabel(job: Pick<StationJob, "kind" | "type">): string | undefined {
  return job.kind === "job" && job.type !== "activity"
    ? STATION_JOB_TYPE_LABELS[job.type]
    : undefined;
}

/** Native row presentation only; the caller retains the live job/service/action checks. */
export function stationJobRowTree(
  labels: Pick<StationLabels, "jobActive" | "repeatable">,
  job: StationJob,
): Extract<ComponentNode<StationJobRowSchema>, { component: "row" }> {
  const held = job.state === "held";
  const lead = stationJobTypeLabel(job);
  const description = [lead, job.detail].filter(Boolean).join(" · ");
  return {
    component: "row",
    key: job.id,
    kind: "component",
    props: {
      ariaLabel: [job.title, description, held ? labels.jobActive : job.rewardText]
        .filter(Boolean)
        .join(", "),
      id: job.id,
      state: { busy: "unaffordable", held: "inUse", offer: "forSale" }[job.state],
    },
    slots: {
      parts: [
        {
          component: "well",
          key: "well",
          kind: "component",
          props: { glyphType: job.kind === "activity" ? "activity" : job.type },
        },
        {
          component: "name",
          key: "name",
          kind: "component",
          props: {
            detail: job.detail,
            ...(lead ? { lead } : {}),
            // Every activity row leads its detail line with the Repeatable mark (art/shop.md).
            ...(job.kind === "activity" ? { repeatable: labels.repeatable } : {}),
            title: job.title,
          },
        },
        {
          component: "mark",
          key: "mark",
          kind: "component",
          props: {
            className: held ? "ada-owned" : "ada-price",
            text: held ? labels.jobActive : String(job.reward),
          },
        },
      ],
    },
  };
}
