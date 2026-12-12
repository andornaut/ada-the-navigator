# Flight sound cues

The flight cues share the Sound effects setting, gesture unlock and Web Audio
output with damage, pickups, Scan, Undock and Use refusal. Weapon cues use
a separate repeat limit so firing leaves room for damage and defeat.

## Cue set

Peak gains are relative to the damage tone at 0.025. Synthesis uses short
oscillator sweeps and filtered noise through the existing sound setting,
gesture unlock and output path.

| Cue         | Trigger                              | Audible shape                                                                         | In-flight audition                                                                               |
| ----------- | ------------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Ada fires   | Once when a player volley is emitted | Dry, bright downward triangle, 850 to 380 Hz over 65 ms, with a short filtered click  | Fire the Laser into empty space. Hold fire, then fire Multi-Laser to hear one cue per volley.    |
| Enemy fires | One nearby hostile weapon release    | Quieter upward triangle, 245 to 430 Hz, with a short descending answer                | Let a fighter shoot at Ada without returning fire. Then compare it with Ada's Laser.             |
| Collision   | An admitted physical scenery bump    | Short filtered scrape around 530 Hz with an 84 to 48 Hz thud                          | Fly into an asteroid, then take a projectile hit to compare. Try glancing along the same rock.   |
| Defeat      | Start of the enemy wreck animation   | Broad filtered burst with a low decay. Medium and large cues follow the visual beats. | Defeat a fighter, a Retaliator and a frigate or capital. Listen at breakup and through the drop. |

Local weapon release should still be heard when its projectile hits an
obstacle on the firing tick. Enemy fire sounds only for an admitted,
nearby attack. It is quieter than Ada's release and does not advertise
offscreen simulation. Enemy releases share one cue.

A damaging scenery bump uses the collision sound once while retaining
visual shield feedback. Ordinary damage keeps the current shield tone.
One enemy defeat cue can contain several short pulses. The wreck's
Stardust and other pickups keep their own existing sound on collection.

## Defeat timing

Follow the approved [enemy defeat animation](destruction.md) beats. The
burst is low-passed noise with a descending sine below it. Peaks are
noise gains, with the sine running at about half that gain. Use one
capped voice group per wreck.

| Ship size | Beat starts (ms) | Approximate noise peaks    | Final beat duration |
| --------- | ---------------- | -------------------------- | ------------------- |
| Small     | 0                | 0.021                      | 105 ms              |
| Medium    | 0, 110           | 0.014, 0.025               | 155 ms              |
| Large     | 0, 125, 265, 410 | 0.011, 0.013, 0.015, 0.030 | 270 ms              |

## Event and mix boundaries

- Ada's release sounds from the committed volley, including a shot that
  hits immediately. Scattershot's later rows share the initial cue.
- Enemy releases use the device-safe flight view. Beams cue when they
  fire after the tell. Pellets in a release share one cue.
- A scenery bump uses the physical contact admission and shares its
  repeat limit. If scenery and another source both damage Ada during
  the same step, ordinary damage still sounds.
- Defeat starts from creation of the wreck. The mixer keeps one active
  defeat group, choosing the largest wreck when several start together.
  It drops unfinished beats when flight is held. A restored wreck has
  no new defeat cue.
