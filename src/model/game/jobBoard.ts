import { ACTIVITIES } from "../../data/activities.ts";
import { JOB_TUNING, type JobType } from "../../data/jobs.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { isPostedLead } from "../jobs.ts";
import { sentence } from "../sentence.ts";
import { fill } from "../shop.ts";
import type { JobOffer } from "../types.ts";

/** A job board row: the held job (Active, with Drop) or an offer, refused while Ada is busy. */
export interface JobRow {
  readonly id: string;
  /** A station job, or the galaxy's active repeatable activity. */
  readonly kind: "activity" | "job";
  /** The row's icon: the job's type, or `activity`. */
  readonly type: JobType | "activity";
  readonly title: string;
  readonly detail: string;
  readonly reward: number;
  readonly state: "held" | "offer" | "busy" | "dropped";
  readonly stationNotice?: string;
  readonly dropWarning?: string;
}

interface JobBoardViewContext {
  readonly activity: Readonly<{
    detail?: string;
    held: boolean;
    id: string;
    reward: number;
    shipmentOre?: number;
  }> | null;
  readonly busy: boolean;
  readonly droppedRemote?: JobRow;
  readonly dropLosesProgress?: boolean;
  readonly galaxy: GalaxyNumber;
  readonly held: JobOffer | undefined;
  readonly remoteIssuer?: string;
  readonly jobText: (job: JobOffer) => { readonly detail: string; readonly title: string };
  readonly label: (key: string) => string;
}

/**
 * Projects the hub activity, posted leads, and ordinary offers in slot order. A held job
 * on this board keeps its slot. A held job from outside this board takes the first row.
 */
export function dockedJobRows(context: JobBoardViewContext, board: readonly JobOffer[]): JobRow[] {
  const { activity, busy, galaxy, held, jobText, label } = context;
  const progressWarning = context.dropLosesProgress ? label("jobDropProgressWarning") : "";
  const row = (job: JobOffer, state: JobRow["state"]): JobRow => ({
    ...jobText(job),
    ...(state === "held" && progressWarning ? { dropWarning: progressWarning } : {}),
    id: job.id,
    kind: "job",
    reward: job.reward,
    state,
    type: job.type,
  });
  const activityRow: JobRow[] = activity
    ? [
        {
          detail:
            activity.detail ??
            (activity.id === "miningContract" && activity.shipmentOre !== undefined
              ? fill(label("contractShipmentGoal"), { need: activity.shipmentOre })
              : sentence(label(ACTIVITIES[galaxy]?.goal ?? ""))),
          ...(activity.held && progressWarning ? { dropWarning: progressWarning } : {}),
          id: activity.id,
          kind: "activity",
          reward: activity.reward,
          state: activity.held ? "held" : busy ? "busy" : "offer",
          title: ACTIVITIES[galaxy]?.name ?? "",
          type: "activity",
        },
      ]
    : [];
  const offerState = busy ? "busy" : "offer";
  const local = held && board.find(({ id, station }) => id === held.id && station === held.station);
  const offers = board.filter((offer) => offer.id !== held?.id || offer === local);
  const posted = [
    ...offers.filter(isPostedLead),
    ...offers.filter((offer) => !isPostedLead(offer)),
  ];
  const rows = [
    ...(context.droppedRemote ? [context.droppedRemote] : []),
    ...activityRow,
    ...posted.map((offer) =>
      held && offer === local ? row(held, "held") : row(offer, offerState),
    ),
  ];
  if (!held) {
    return rows;
  }
  const activeIndex = rows.findIndex(({ kind, state }) => kind === "job" && state === "held");
  if (activeIndex < 0) {
    const active = row(held, "held");
    const station = context.remoteIssuer;
    return [
      station
        ? {
            ...active,
            dropWarning: [progressWarning, fill(label("jobDropRemoteWarning"), { station })]
              .filter(Boolean)
              .join(" "),
            stationNotice: fill(label("jobAcceptedAt"), { station }),
          }
        : active,
      ...rows,
    ];
  }
  if (activeIndex >= JOB_TUNING.paneRows) {
    // A later posting can fill the visible rows. Keep Drop reachable in the last visible slot.
    const [active] = rows.splice(activeIndex, 1);
    rows.splice(JOB_TUNING.paneRows - 1, 0, active!);
  }
  return rows;
}
