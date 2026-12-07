export const TASK_GUIDANCE_COPY = {
  chart: "Let’s dock at {destination} to sell our charts.",
  confirm: "That step is done.",
  deliver: "Let’s take {item} to {destination}. Use {action} when we get there.",
  explore: "Let’s keep exploring.",
  repeat: "Repeat next step",
  scan: "Let’s go to {destination} and scan {target}.",
  search: "Let’s check the marked search area. Penny can help us look.",
  talk: "Let’s go to {destination} and talk to {contact}.",
  tow: "Let’s tow {item} to {destination}. Use Deliver when we get there.",
  visit: "Next stop, {destination}.",
} as const;

export const TASK_REPEAT_ACKNOWLEDGEMENT = {
  calf: "The calf’s already following us.",
  done: "We’ve taken care of that part.",
  scan: "We’ve already scanned this spot.",
  tow: "The tow line’s already attached.",
} as const;
