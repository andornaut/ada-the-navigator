/** Approved explicit landmark interaction and first visible-landmark instruction. */
export const LANDMARK_SCAN_COPY = {
  action: "Scan",
  instruction: "Fly closer, then press {useIcon} to scan it.",
  outcomeLead: "There's a job waiting at {station}.",
  outcomePatrol: "Drones are patrolling nearby. Give them room.",
  outcomeQuest: "Quest complete: {quest}.",
  outcomeRecoveredWreck: "I got some supplies out of the wreck.",
  outcomeRemembered: "We've already scanned {target}.",
  outcomeScan: "Scan complete: {target}.",
  outcomeTask: "Task complete: {task}.",
  surveyAbout: "Fly close and scan it.",
} as const;
