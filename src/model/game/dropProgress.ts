import { taskQuestId } from "../questDetails.ts";
import type { FlightState, OptionalTask } from "../types.ts";

/** Observable progress on the current task that its Drop path resets. */
export function hasDropProgress(
  task: OptionalTask | undefined,
  flight: Pick<FlightState, "calf" | "galaxy" | "taskGuidance" | "tow">,
): boolean {
  if (!task) {
    return false;
  }
  if (task.kind === "job") {
    switch (task.type) {
      case "delivery":
        return task.carrying === true;
      case "rescue":
        return flight.tow !== undefined;
      case "hunt":
        return task.entered === true;
      case "survey":
        // Scanning the target completes the job immediately.
        return false;
    }
  }
  switch (task.id) {
    case "guideCalf":
      // A waiting calf can also drift in a current.
      return Boolean(
        flight.calf &&
        (flight.calf.following ||
          flight.taskGuidance?.completed.some(
            ({ object, task: id }) =>
              object === "activity:calf" && id === taskQuestId(flight.galaxy, task),
          )),
      );
    case "threadNeedle":
      return (task.lit ?? 0) > 0;
    case "courierRun": {
      const { courier, start } = task;
      return Boolean(
        courier &&
        ((start && (courier.position.x !== start.x || courier.position.y !== start.y)) ||
          (courier.approach === "scout" && courier.scout !== "depart")),
      );
    }
    case "miningContract":
    case "supplyRun":
    case "dockRepairRun":
      // A shipment completes in one transaction. Mining ore stays aboard; delivery items start aboard.
      return false;
  }
  return false;
}
