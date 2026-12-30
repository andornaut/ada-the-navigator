import type { ComponentNode } from "@andornaut/game-kit/runtime/ui/layoutTree";

import { STATION_JOB_TYPE_LABELS } from "../../data/jobs.ts";
import { TRACKED_BADGE_NAME } from "../trackedBadge.ts";
import type { StationJob, StationLabels } from "./station.ts";

export type StationJobRowSchema = {
  mark: {
    props: {
      readonly className: string;
      readonly text: string;
      readonly tracked: boolean;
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
  tracked = false,
): Extract<ComponentNode<StationJobRowSchema>, { component: "row" }> {
  const held = job.state === "held";
  const showTracked = held && job.kind === "job" && tracked;
  const dropped = job.state === "dropped";
  const repeatable = job.kind === "activity" ? labels.repeatable : undefined;
  const lead = job.name ?? stationJobTypeLabel(job);
  // An activity's one detail is its Repeatable mark; its offer shows the goal as a sentence.
  const detail = repeatable ? "" : job.detail;
  const description = [lead, repeatable ?? detail].filter(Boolean).join(" · ");
  return {
    component: "row",
    key: job.id,
    kind: "component",
    props: {
      ariaLabel: [
        job.title,
        dropped ? undefined : description,
        job.stationNotice,
        held ? labels.jobActive : dropped ? undefined : job.rewardText,
        showTracked ? TRACKED_BADGE_NAME : undefined,
      ]
        .filter(Boolean)
        .join(", "),
      id: job.id,
      state: {
        busy: "unaffordable",
        dropped: "dropped",
        held: "inUse",
        offer: "forSale",
      }[job.state],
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
            detail: job.stationNotice ?? detail,
            ...(lead && !job.stationNotice ? { lead } : {}),
            ...(repeatable ? { repeatable } : {}),
            title: job.title,
          },
        },
        ...(dropped
          ? []
          : [
              {
                component: "mark" as const,
                key: "mark",
                kind: "component" as const,
                props: {
                  className: held ? "ada-owned" : "ada-price",
                  text: held ? labels.jobActive : `+${job.reward}`,
                  tracked: showTracked,
                },
              },
            ]),
      ],
    },
  };
}
