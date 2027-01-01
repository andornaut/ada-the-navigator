import { ANDROMEDA_CHAPTER } from "./andromeda.ts";
import { DIFFICULTY_TUNING } from "./difficulty.ts";
import { EARTH_CHAPTERS } from "./earthChapters.ts";
import { LABELS } from "./labels.ts";
import { NEEDLE_CHAPTER } from "./needleCopy.ts";
import { PHANTOM_CHAPTER } from "./phantom.ts";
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
      ...EARTH_CHAPTERS[1],
      dialogue: {
        deliveryComplete: {
          action: "Is there anything else?",
          speaker: "Workshop",
          text: [
            "Just what we need to fix the growers' equipment! We can set up the ",
            "next trade ourselves. Thanks for introducing us!",
          ].join(""),
          then: "holodiskHandover",
        },
        grower: {
          optional: [
            "We could grow more with help. We hardly ever talk to the other ",
            "outposts.",
          ].join(""),
          speaker: "Grower",
          text: [
            "Oh, a visitor! Welcome! We grow food here, but our equipment's broken. ",
            "There's a workshop out here somewhere. Could you take them some food ",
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
            "We can use these! We've got plenty of parts. It's food we're short on. ",
            "You know some growers? Take these parts to the workshop. We'll ",
            "get in touch with the growers.",
          ].join(""),
        },
        workshop: {
          optional: [
            "We repair tools, ships and growing equipment. Spare parts ",
            "really help!",
          ].join(""),
          speaker: "Workshop",
          text: [
            "We can repair their equipment. We're short on parts, though. The ",
            "salvagers might have what we need. Take them this tool kit.",
          ].join(""),
        },
      },
      name: "The Outposts",
      nextSteps: [
        "Explore",
        "Go to the workshop",
        "Go to the salvagers",
        "Beat Hammer",
        "Go to the workshop",
        "Head home",
      ],
      objectives: [
        "Explore the galaxy",
        "Take the growers' food to the workshop",
        "Take the tool kit to the salvagers",
        "Beat Hammer",
        "Bring spare parts to the workshop",
        "Go home to Earth when ready",
      ],
      openingClue: "Golden seeds drift through space here. Follow them to where they're thickest.",
    },
    2: {
      ...EARTH_CHAPTERS[2],
      dialogue: {
        approach: {
          speaker: "Regular visitor",
          text: "There's room for everyone here. Let them dock. We'll stay right here till you're docked, Mica.",
          then: "approachDocking",
        },
        approachDocking: {
          text: "With the others alongside, the miner flies in, docks and unloads.",
          then: "approachThanks",
        },
        approachGift: {
          speaker: "Station",
          text: [
            "This came in with a load of ore, Ada. None of us can read it. Take it. ",
            "You made this a better place to dock.",
          ].join(""),
        },
        approachThanks: {
          speaker: "Miner",
          text: "Thank you for staying. See you next trip.",
          then: "approachGift",
        },
        firstDeposit: {
          speaker: "Ada",
          text: [
            "Hey, that pilot cut the miner off! There's plenty of room. ",
            "Why do that?",
          ].join(""),
        },
        hub: {
          optional: [
            "Independent miners bring us their ore. We ship it out. There's ",
            "docking space for everyone.",
          ].join(""),
          speaker: "Station",
          text: [
            "Welcome! Look for purple rocks in the ore fields. They hold the most. ",
            "Shoot them, collect the ore and bring it here. Yes, any amount counts. ",
            "You can travel back once you're safe.",
          ].join(""),
        },
        miner: {
          optional: "I know how to dock. I just need them to stop blocking me.",
          speaker: "Miner",
          text: [
            "A lot. I've started waiting until they're gone. I'd like ",
            "some company next time. That would help.",
          ].join(""),
        },
        visitors: {
          speaker: "Regular visitor",
          text: [
            "I've seen it. I didn't know what to do. I'll fly in with you. We ",
            "can make room and stay close.",
          ].join(""),
        },
      },
      name: MINING_HUB_NAME,
      nextSteps: [
        "Explore",
        "Go mine ore",
        "Go mine ore",
        "Beat the carrier",
        "Find the regulars",
        "Go to the hub",
        "Head home",
      ],
      objectives: [
        "Explore the galaxy",
        "Mine ore and deposit it at the hub",
        "Keep depositing ore and talk with the miner",
        "Beat the Outrigger Carrier",
        "Ask the regulars to approach together",
        "Join the miner's approach at the hub",
        "Go home to Earth when ready",
      ],
      openingClue:
        "Miners leave drilled rocks behind them. Follow the rubble to where it's thickest.",
    },
    3: {
      ...EARTH_CHAPTERS[3],
      dialogue: {
        family: {
          speaker: "Whale family",
          text: [
            "Have you seen a whale traveling alone? We've been looking everywhere. They're ",
            "safe? Please give them our coordinates so they can find us.",
          ].join(""),
        },
        freed: {
          optional: [
            "The young ones learn our routes from us. I like familiar voices and ",
            "finding places I haven't seen before.",
          ].join(""),
          speaker: "Marlo",
          text: [
            "Thank you. The rocks closed in around me, and I couldn't swim out. ",
            "The rocks are clear, but I can't hear my family. Would you look for them? ",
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
          speaker: "Marlo",
          text: [
            "I can! Thanks for getting me out. The rocks closed in and I was stuck. ",
            "The rocks are clear, but I can't hear my family. Would you look for them? ",
            "They'll be searching for me too.",
          ].join(""),
        },
        // The family's lead as the holodisk waypoint appears, after the reunion.
        holodiskLead: {
          speaker: "Whale family",
          text: "You heard us when we needed help. Now we have a song for you.",
          then: "holodiskLeadSong",
        },
        holodiskLeadSong: {
          speaker: "Whale family",
          text: "To a shining disk drifting in the current ahead. Drones guard it. Follow our song.",
        },
        reunion: {
          speaker: "Marlo",
          text: "You found them! Now I know which way to swim. I'm glad you heard me. Thank you.",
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
            "We follow the currents through space. We have places we like to ",
            "visit together.",
          ].join(""),
          speaker: "Marlo",
          text: [
            "Can you hear me? I can't get through these rocks. Yes, I'm a whale, ",
            "and I can talk. Could you help me get through, please?",
          ].join(""),
        },
      },
      name: "The Whale Family",
      nextSteps: [
        "Explore",
        "Free Marlo",
        "Go to Marlo",
        "Find the family",
        "Go to Marlo",
        "Fight the guard",
        "Head home",
      ],
      objectives: [
        "Explore the galaxy",
        "Shoot the rocks trapping Marlo",
        "Talk with Marlo",
        "Explore to find Marlo's family",
        "Share the coordinates with Marlo",
        "Defeat the guard, then collect the holodisk",
        "Go home to Earth when ready",
      ],
      openingClue:
        "Someone's stuck in a ring of rocks, out in a current. Ride the currents to look.",
    },
    4: { ...EARTH_CHAPTERS[4], ...NEEDLE_CHAPTER },
    5: { ...EARTH_CHAPTERS[5], ...ANDROMEDA_CHAPTER },
    6: { ...EARTH_CHAPTERS[6], ...PHANTOM_CHAPTER },
  },
  labels: LABELS,
  premise: PREMISE,
  // Provisional starting values for playtesting, not fixed balance requirements.
  tuning: {
    approachRadius: APPROACH_RADIUS,
    // The battle square reaches 424 from Ada on the 720-wide view.
    battleMargin: 64,
    chunkSize: 512,
    // Every value here is the Hard one; the game plays at the device's choice.
    difficulty: DIFFICULTY_TUNING.hard,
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
