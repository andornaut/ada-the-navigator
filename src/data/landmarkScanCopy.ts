/** Approved explicit landmark interaction and first visible-landmark instruction. */
export const LANDMARK_SCAN_COPY = {
  action: "Scan",
  instruction: "Fly closer, then press {useIcon} to scan it.",
  outcomeLead: "There's a job waiting at {station}.",
  outcomeLeadHere: "We can take this job here, or later at {station}.",
  outcomePatrol: "Drones are patrolling nearby. Give them room.",
  outcomeQuest: "Quest complete: {quest}.",
  outcomeRemembered: "We've already scanned {target}.",
  outcomeScan: "Scan complete: {target}.",
  outcomeTask: "Task complete: {task}.",
  outcomeWreck: "I got {amount} Stardust out of the wreck.",
  outcomeWreckUpgrade: "I got {amount} Stardust and an upgrade out of the wreck.",
  surveyAbout: "Fly close and scan it.",
} as const;
