import { ANDROMEDA_CHAPTER } from "./andromeda.ts";
import { LABELS } from "./labels.ts";
import { NEEDLE_CHAPTER } from "./needleCopy.ts";
import { PHANTOM_CHAPTER, PHANTOM_CLOSING, PHANTOM_RESOLUTION_REJOIN } from "./phantom.ts";
import { PREMISE } from "./premiseCopy.ts";
import {
  APPROACH_RADIUS,
  CALM_RADIUS,
  DESTINATION_EXCLUSION_RADIUS,
  TALK_RANGE,
} from "./ranges.ts";
import { SHIP_PHYSICS } from "./shipPhysics.ts";
import { MOVING_ROCK_TOP_SPEED } from "./spawnTargets.ts";
import { MINING_HUB_NAME } from "./stationCopy.ts";
import type { GameContent } from "./types.ts";
import { BASE_PROJECTILE_SPEED } from "./weaponCatalog.ts";
export const CONTENT: GameContent = {
  chapters: {
    1: {
      closing:
        "On planting day, the neighbors bring tools and plants. Then they roll up their " +
        "sleeves. The garden is finally taking root.",
      dialogue: {
        deliveryComplete: {
          action: "Is there anything else?",
          speaker: "Workshop",
          text: [
            "Now we can repair the growers' equipment. We'll arrange the next ",
            "exchange ourselves. Thank you for introducing us!",
          ].join(""),
          then: "holodiskHandover",
        },
        grower: {
          optional: [
            "We could grow more with help. We haven't spoken much with the other ",
            "outposts.",
          ].join(""),
          speaker: "Grower",
          text: [
            "A visitor! We grow food here, but our equipment needs repairs. ",
            "There's a workshop out here somewhere. Would you take them some food ",
            "and ask for help?",
          ].join(""),
        },
        holodiskHandover: {
          speaker: "Workshop",
          text: "We found this drifting near our outposts. Take it. And thank you.",
        },
        salvager: {
          optional: [
            "We recover things people have lost or left behind. Plenty can be ",
            "used again.",
          ].join(""),
          speaker: "Salvager",
          text: [
            "Useful tools! We have parts to spare, but our food is running low. ",
            "You know some growers? Take these parts to the workshop. We'll ",
            "contact the growers.",
          ].join(""),
        },
        workshop: {
          optional: [
            "We repair tools, ships and growing equipment. Spare parts ",
            "really help!",
          ].join(""),
          speaker: "Workshop",
          text: [
            "We can repair their equipment. We're short of parts, though. The ",
            "salvagers might have what we need. Take them this tool kit.",
          ].join(""),
        },
      },
      earthTitle: "The Community Garden",
      name: "The Outposts",
      objectives: [
        "Explore the galaxy",
        "Take the growers' food to the workshop",
        "Take the tool kit to the salvagers",
        "Bring spare parts to the workshop",
        "Go home to Earth when ready",
      ],
      opening:
        "Ada has gardened with Grandma since she was little. Grandma tells her about a " +
        "community garden that never got started. There's too much for the organizer to do " +
        "alone.",
      openingBranches: [
        "Grandma smiles. 'Planting, watering, finding tools. I'd run out of hands before I'd even found a spade.'",
        "'They'd love that,' Grandma says. 'Some people are just waiting to be asked.'",
      ],
      openingChoices: ["What kind of help do they need?", "I'd like to meet the organizer."],
      resolution:
        "At the empty lot, Ada asks the organizer what the garden needs. There are plants " +
        "to put in, tools to find and beds to water. Grandma offers to show new gardeners " +
        "how to get started.",
      resolutionBranches: [
        "One neighbor can water on weekends. Another has tools to lend. Grandma can teach. " +
          "Ada looks down at the list. There are names next to jobs now.",
        [
          "Ada writes each job on a card: plant, water, fetch tools, teach. Small jobs are ",
          "easier to say yes to, and soon every card has a name.",
        ].join(""),
      ],
      resolutionChoices: ["Ask what each person can offer.", "Divide the work into smaller jobs."],
    },
    2: {
      closing: [
        "Sam joins their lunch table. The next time someone is unkind, Ada ",
        "and her friends stay right beside Sam.",
      ].join(""),
      dialogue: {
        approach: {
          speaker: "Regular visitor",
          text: "There's room for everyone here. Let them dock. We are staying.",
          then: "approachDocking",
        },
        approachDocking: {
          text: "The miner flies in with company, docks and unloads.",
          then: "approachThanks",
        },
        approachThanks: {
          speaker: "Miner",
          text: "Thank you for staying. See you next trip.",
        },
        firstDeposit: {
          speaker: "Ada",
          text: [
            "That pilot cut right in front of the miner! There's plenty of room. ",
            "Why block them?",
          ].join(""),
        },
        hub: {
          optional: [
            "Independent miners bring ore here for transport. There's docking ",
            "space for everyone.",
          ].join(""),
          speaker: "Station",
          text: [
            "Welcome. Shoot asteroids and collect the ore they release. Bring it ",
            "here to deposit it. Partial loads count, and you can travel back ",
            "when you're out of danger.",
          ].join(""),
        },
        miner: {
          optional: "I know how to dock. I just need them to stop blocking me.",
          speaker: "Miner",
          text: [
            "It keeps happening. I've started waiting until they're gone. I'd like ",
            "some company next time. That would help.",
          ].join(""),
        },
        visitors: {
          speaker: "Regular visitor",
          text: [
            "I've seen it. I didn't know what to do. I'll come in with you. We ",
            "can make room and stay nearby.",
          ].join(""),
        },
      },
      earthTitle: "Room for Sam",
      name: MINING_HUB_NAME,
      objectives: [
        "Explore the galaxy",
        "Mine ore and deposit it at the hub",
        "Keep depositing ore and talk with the miner",
        "Ask the regulars to approach together",
        "Join the miner's approach at the hub",
        "Buy the holodisk in the Mining Hub’s Shop",
        "Go home to Earth when ready",
      ],
      opening:
        "At recess, Ada sees her classmate Sam get left out of a game. Some of the other " +
        "kids look away. Ada wonders if they saw it too.",
      openingBranches: [
        "A few kids look uncomfortable. Maybe it bothers them too, Ada thinks. Maybe they " +
          "don't know what to do either.",
        "If that were me, Ada thinks, I'd want someone to come stand with me and ask if I wanted to play.",
      ],
      openingChoices: ["Notice who might help.", "Think about what would help Sam."],
      openingRejoin: [
        { background: "kitchen", text: "At dinner, Ada tells Dad what she saw at school." },
        {
          background: "kitchen",
          speaker: "Dad",
          text: "That's hard to watch. What do you think would help Sam?",
        },
      ],
      resolution:
        "At school, Ada catches Sam on their own. 'I saw what happened. Want to join us?' " +
        "Sam says yes. Ada asks her friends to make room and to back Sam up if anyone " +
        "laughs.",
      resolutionBranches: [
        "Ada's friends shuffle over. Sam steps into the game. Someone laughs, but nobody joins in.",
        [
          "At lunch, Ada and Sam sit together. One by one, Ada's friends join them, ",
          "and the table gets louder and happier.",
        ].join(""),
      ],
      resolutionChoices: ["Make room in the game.", "Sit with them and invite friends."],
    },
    3: {
      closing: [
        "Ada takes Penny out and lets her stop, sniff and explore. They come ",
        "home muddy and happy.",
      ].join(""),
      dialogue: {
        family: {
          speaker: "Whale family",
          text: [
            "Have you seen someone traveling alone? We've been searching. They're ",
            "safe? Please share our coordinates so they can find us.",
          ].join(""),
        },
        freed: {
          optional: [
            "The young ones learn our routes from us. I like familiar voices and ",
            "finding places I haven't seen before.",
          ].join(""),
          speaker: "Whale",
          text: [
            "Thank you. The rocks closed in around me, and I couldn't swim out. ",
            "I don't know where my family went. Would you look for them? ",
            "They'll be searching for me too.",
          ].join(""),
        },
        // Their first talk, when Ada freed him before it.
        freedMeeting: {
          speaker: "Ada",
          text: "A whale in space! And you can talk?",
          then: "freedReply",
        },
        freedReply: {
          optional: [
            "The young ones learn our routes from us. I like familiar voices and ",
            "finding places I haven't seen before.",
          ].join(""),
          speaker: "Whale",
          text: [
            "Yes, and thank you. The rocks closed in around me, and I couldn't swim out. ",
            "I don't know where my family went. Would you look for them? ",
            "They'll be searching for me too.",
          ].join(""),
        },
        // The family's lead as the holodisk waypoint appears, after the reunion.
        holodiskLead: {
          speaker: "Whale family",
          text: "You listened when we needed help. Now listen to us.",
          then: "holodiskLeadSong",
        },
        holodiskLeadSong: {
          speaker: "Whale family",
          text: "A shining disk drifts on the current ahead. Drones guard it. Follow our song.",
        },
        reunion: {
          speaker: "Whale",
          text: "You found my family! Now I know where to go. Thank you for listening.",
          then: "reunionDeparture",
        },
        reunionDeparture: {
          text: "The whale swims off, and soon the family is traveling together again.",
          then: "holodiskLead",
        },
        trapped: {
          speaker: "Ada",
          text: "A whale in space! I'll clear those rocks. My shots won't hurt you.",
        },
        whale: {
          optional: [
            "We travel through space together. There are places we visit and ",
            "currents we follow.",
          ].join(""),
          speaker: "Whale",
          text: [
            "Can you hear me? I can't get through these rocks. Yes, I'm a whale, ",
            "and I can talk. Could you help clear a way?",
          ].join(""),
        },
      },
      earthTitle: "Penny's Walk",
      name: "The Whale Family",
      objectives: [
        "Explore the galaxy",
        "Shoot the rocks trapping Marlo",
        "Talk with the freed whale",
        "Explore to find the whale's family",
        "Share the coordinates with the whale",
        "Defeat the guard, then collect the holodisk",
        "Go home to Earth when ready",
      ],
      opening:
        "Penny waits by the door. Ada would rather keep playing. 'In a minute, Penny.' She " +
        "looks back at her game. Penny stays right where she is.",
      openingBranches: [
        "Penny can ask with her eyes all she likes. That door only opens if someone takes her out.",
        "Ada gets to choose where she goes. If it were up to Penny, would they turn the same way every time?",
      ],
      openingChoices: ["Wonder why walks matter so much.", "Think about what Penny can choose."],
      openingRejoin: [
        {
          background: "frontDoorMom",
          speaker: "Mom",
          text: "Ada, Penny's been waiting by the door all morning.",
        },
      ],
      resolution:
        "Penny is still by the door when Ada gets back. Ada thinks of Marlo, eager to be on " +
        "the move and find the others. She wonders where Penny would go if she could " +
        "choose.",
      resolutionBranches: [
        [
          "Penny's tail goes wild as Ada clips on the leash. 'Come on, girl. Let's see what's ",
          "out there today.'",
        ].join(""),
        "Ada lets Penny choose the way. They take a new path through the park. Every few " +
          "steps, Penny finds a smell worth stopping for.",
      ],
      resolutionChoices: ["Get the leash.", "Let's go exploring."],
    },
    4: {
      ...NEEDLE_CHAPTER,
      resolutionRejoin: NEEDLE_CHAPTER.resolutionRejoin!.map((line) => ({
        ...line,
        ...(line.speaker === "dad" ? { speaker: "Dad" } : {}),
      })),
    },
    5: ANDROMEDA_CHAPTER,
    6: {
      ...PHANTOM_CHAPTER,
      closingLines: PHANTOM_CLOSING.map((line) => ({
        ...line,
        ...(line.speaker
          ? {
              speaker:
                line.speaker === "astra" ? "Astra" : line.speaker === "ada" ? "Ada" : line.speaker,
            }
          : {}),
      })),
      resolutionRejoin: PHANTOM_RESOLUTION_REJOIN,
    },
  },
  labels: LABELS,
  premise: PREMISE,
  // Provisional starting values for playtesting, not fixed balance requirements.
  tuning: {
    approachRadius: APPROACH_RADIUS,
    // The battle square reaches 424 from Ada on the 720-wide view.
    battleMargin: 64,
    chunkSize: 512,
    encounterFreshDistance: 600,
    exclusionRadius: DESTINATION_EXCLUSION_RADIUS,
    flight: {
      arrivalCalm: CALM_RADIUS,
      arrivalGrace: 3,
      damageInterval: 1,
      enemyFireInterval: 2.5,
      enemyHp: 2,
      enemyProjectileLifetime: 4,
      enemyRadius: 14,
      engagementChunks: 1,
      objectsPerChunk: 5,
      // Every pickup reaches 20, about half the ship's length.
      pickupMargin: 20,
      pickupRadius: 10,
      pickupZip: 0.15,
      pieceRadius: 7,
      playerShotDamage: 1,
      projectileLifetime: 2,
      projectileSpeed: BASE_PROJECTILE_SPEED,
      pursuitSpeedFactor: 0.55,
      rockHp: 3,
      rockRadius: 20,
      // A soft knock: 0.4 of the closing speed, at most the top moving-rock speed, and a struck
      // static rock rests within 4 s (gameplay/rules.md "Space encounters and feedback").
      rockRicochet: { maxSpeed: MOVING_ROCK_TOP_SPEED, restitution: 0.4, settleSeconds: 4 },
      sceneryRecoil: 24,
      sceneryRestitution: 0.4,
      shipRadius: 10,
      // Chunk template slot rolls: only a pickup roll places a discovery cache, so the pickup
      // share sets the cache rate, about 0.7% of chunks (gameplay/economy.md "Earning
      // Stardust"). Rocks and enemies come from the spawn planner.
      spawnWeights: { enemy: 0.6185, pickup: 0.0015, rock: 0.38 },
    },
    hazardDamage: 1,
    introFreshDistance: 10800,
    minSpeedFraction: 0.04,
    miningMilestones: [100, 150, 200],
    physics: SHIP_PHYSICS.ada,
    shieldFillSeconds: 20,
    shieldMax: 10,
    shieldRechargeDelay: 15,
    speedCurveExponent: 2,
    // A relaunch spaces destinations at least this far apart, beyond the Map's 1020; a
    // chapter's story places keep their wider spacing (storyPlaces.ts).
    storySpacing: 1200,
    // Talk range, centre to centre (gameplay/rules.md "Ranges").
    talkRange: TALK_RANGE,
    // Marlo calls for help within this distance (gameplay/rules.md, the call-out distance).
    whaleCallOutRange: 900,
    // The closed ring round Marlo (art/whirlpool.md "Marlo's rocks"; HP from gameplay/rules.md).
    whaleDebris: [
      { angle: 0.35, asteroid: "asteroid-l1", distance: 122, frame: 0, hp: 4 },
      { angle: 1.397, asteroid: "asteroid-m1", distance: 100, frame: 5, hp: 2 },
      { angle: 2.444, asteroid: "asteroid-l2", distance: 124, frame: 0, hp: 4 },
      { angle: 3.492, asteroid: "asteroid-m3", distance: 100, frame: 3, hp: 2 },
      { angle: 4.539, asteroid: "asteroid-l3", distance: 124, frame: 0, hp: 4 },
      { angle: 5.586, asteroid: "asteroid-m4", distance: 100, frame: 9, hp: 2 },
    ],
  },
  update: { accept: "Update now", cancel: "Cancel", title: "Update available" },
};
