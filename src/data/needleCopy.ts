import { authoredDialogue } from "./authoredDialogue.ts";
import type { InteractionCopy } from "./conversations.ts";
import type { ChapterContent } from "./types.ts";
export const NEEDLE_CHAPTER: ChapterContent = {
  closing:
    "At the concert, Ada plays the whole song. One note wobbles. She plays the next one " +
    "anyway. When everyone claps, she's glad she stuck with it.",
  dialogue: {},
  earthTitle: "One Note at a Time",
  name: "Threading the Needle",
  nextSteps: [
    "Explore",
    "Find Elder Loom",
    "Fly the rings",
    "Fly the rings",
    "Fly the rings",
    "Fly the rings",
    "Beat Crossbow",
    "Get the holodisk",
    "Head home",
  ],
  objectives: [
    "Explore the galaxy",
    "Meet Elder Loom",
    "Clear the Practice Channel’s two rings",
    "Clear the Bobbin’s three rings",
    "Clear the Braid’s five rings",
    "Clear the Eye’s six rings",
    "Beat Crossbow",
    "Collect the holodisk",
    "Go home to Earth when ready",
  ],
  opening:
    "Ada is practicing her recorder for the school concert. The same bit squeaks every " +
    "time. She lowers the recorder. 'Maybe I just can't play it.'",
  openingBranches: [
    "If she quits now, nobody will hear the squeaks. But nobody will hear her song either.",
    "Ada's music teacher plays so smoothly. Ada wonders if she ever squeaked too.",
  ],
  openingChoices: ["Think about quitting.", "Wonder how anyone gets good at it."],
  openingClue: "An old pilot gives flying lessons here. Look for a ship beside two rings.",
  resolution:
    "Back in her room, Ada is still holding the recorder. One gate at a time, Elder " +
    "Loom said. Ada tries just the tricky bit, slowly.",
  resolutionBranches: [
    "Every evening, Ada plays the hard part five times, slowly. By the end of the week, she's down to one squeak.",
    "Her teacher shows her how to cover the holes gently. 'Everyone squeaks at first,' she says. 'I did too.'",
  ],
  resolutionChoices: ["Practice the hard part every day.", "Ask her teacher for help."],
  resolutionRejoin: [{ speaker: "dad", text: "Hey, that bit sounded smoother today." }],
};

/** Elder Loom's talk after the practice run, naming the next course. */
function practiceComplete(next: string): InteractionCopy {
  return {
    lines: [
      { speaker: "loom", text: "There. Two gates, one at a time." },
      { id: "short-channel-helped", speaker: "ada", text: "The short channel helped." },
      { speaker: "loom", text: next },
      { speaker: "ada", text: "I'll take each gate nice and slow." },
    ],
    party: "loom",
    topicExit: { label: "Talk about the Eye", target: "short-channel-helped" },
    topics: [
      {
        id: "disk-location",
        label: "Where is the disk?",
        lines: [{ speaker: "loom", text: "In the Eye, our narrowest channel." }],
        returnTo: "topics",
      },
      {
        id: "safe-pace",
        label: "Can I go faster?",
        lines: [{ speaker: "loom", text: "No. Take your time through every channel." }],
        returnTo: "topics",
      },
    ],
  };
}

export const NEEDLE_COPY: Readonly<Record<string, InteractionCopy>> = {
  arrival: {
    lines: [
      {
        speaker: "loom",
        text: "Welcome to Needle, young pilot. Take your time here. Our channels are narrow.",
      },
      {
        id: "looking-for-disk",
        speaker: "ada",
        ...authoredDialogue("I'm looking for a ", { icon: "holodisk", text: "shining disk" }, "."),
      },
      { speaker: "loom", text: "It drifted into the Eye, our narrowest channel." },
      { speaker: "ada", text: "How do I get to it?" },
    ],
    party: "loom",
    topicExit: { label: "Ask about the disk", target: "looking-for-disk" },
    topics: [
      {
        id: "avi-pilots",
        label: "Who flies here?",
        lines: [
          {
            speaker: "loom",
            text: "We Avi fly between the star clouds through channels thin as thread.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "pilot-training",
        label: "How do pilots learn?",
        lines: [{ speaker: "loom", text: "One gate at a time." }],
        returnTo: "topics",
      },
    ],
  },
  collect: {
    lines: [
      {
        speaker: "astra",
        ...authoredDialogue("Collect the ", { icon: "holodisk", text: "holodisk" }, "."),
      },
    ],
    party: "astra",
    topics: [],
  },
  practice: {
    lines: [
      {
        speaker: "loom",
        ...authoredDialogue(
          "Go slowly. You'll need to thread every gate to reach the ",
          { icon: "holodisk", text: "disk" },
          ".",
        ),
      },
      { id: "shorter-course", speaker: "ada", text: "Can I try a shorter channel first?" },
      {
        speaker: "loom",
        text: "Follow the green flag to the Practice Channel. That's where the first ring is.",
      },
      { speaker: "ada", text: "Okay. Two gates. I can take my time." },
    ],
    party: "loom",
    topicExit: { label: "Ask for a shorter course", target: "shorter-course" },
    topics: [
      {
        id: "practice-purpose",
        label: "Why practice?",
        lines: [
          {
            speaker: "loom",
            text: "The Eye is our narrowest channel. Learn the gates here first.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "practice-gate-count",
        label: "How many practice gates?",
        lines: [{ speaker: "loom", text: "Two. One gate at a time." }],
        returnTo: "topics",
      },
    ],
  },
  practiceComplete: practiceComplete("The Eye is waiting."),
  practiceCompleteBobbin: practiceComplete(
    "Two longer channels to go before the Eye. First, the Bobbin.",
  ),
  practiceCompleteBraid: practiceComplete("The Braid is next. After that, the Eye."),
};
export const NEEDLE_COURSE_COPY = {
  approach: "Ease off before the ring. When it turns green, glide through.",
  cleanRun: "Clean run",
  cleanRunFinish: "Clean run! Every ring on the first try.",
} as const;
/** Approved practice approaches. These change guidance, never the gate or reward rules. */
export const NEEDLE_LEARNING = {
  changeLabel: "Change practice approach",
  /** Elder Loom's words over the radio after each course's last ring, naming the next one. */
  courseComplete: {
    bobbin: "Three rings, and you never rushed. Now find the Braid. It has five.",
    braid: "Five rings. You're ready, young pilot. The Eye is waiting.",
    practice:
      "There. Two gates, one at a time. Next, the Bobbin. Three rings, far from here. " +
      "I've marked it for you.",
  },
  crossbow: "That's Crossbow, Navigator. It's guarding my disk.",
  eyeComplete: "I did it! One at a time, all six gates!",
  feedback: {
    label: "Tell me how I did.",
    response: "Try the first gate. I'll tell you what I notice.",
  },
  independent: {
    label: "Let me try on my own.",
    response: "All right. You can ask me for help whenever you like.",
  },
  prompt: "How would you like to practice?",
  show: {
    label: "Show me first.",
    response: "Watch the approach. Slow down before the ring, then keep your course.",
  },
  success: "That was steady. Keep that pace.",
  tooFast: "Slow down before the ring. Then try again.",
} as const;
