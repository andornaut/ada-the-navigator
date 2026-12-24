# Sound cues

The flight cues share the Sound effects setting, gesture unlock and Web Audio
output with damage, pickups, Scan, Undock and Use refusal. Weapon cues use
a separate repeat limit so firing leaves room for damage and defeat.

## Cue set

Gains are linear peaks at the output. Synthesis uses short oscillator sweeps
and filtered noise through the existing sound setting, gesture unlock and
output path.

| Cue                 | Trigger                                                                                                       | Audible shape                                                                                                                | In-flight audition                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Ada's lasers        | Once when a Laser or Multi-Laser volley is emitted                                                            | Retro arcade zap: a softened square wave falling from 820 to 110 Hz over 220 ms                                              | Fire the Laser into empty space. Hold fire, then fire Multi-Laser to hear one cue per volley.                 |
| Missile launch      | Once when Ada, or one nearby hostile, releases a missile                                                      | Thruster burn: deep rough noise that swells, then falls away. Heavy Missile burns about three times as long as Rapid Missile | Fire Heavy Missile, then hold Rapid Missile. Compare both with the Laser, then with a missile from a frigate. |
| Ada's other weapons | Once when a Phaser or Scattershot volley is emitted                                                           | Dry, bright downward triangle, 850 to 380 Hz over 65 ms at gain 0.0117, with a 20 ms click at 1800 Hz and gain 0.0070        | Fire Phaser and Scattershot, then compare them with the Laser.                                                |
| Enemy fires         | One nearby hostile weapon release other than a missile                                                        | Slightly louder retro zap: a softened square wave falling from 830 to 630 Hz over 180 ms                                     | Let a fighter shoot at Ada without returning fire. Then compare it with Ada's Laser.                          |
| Rock hit            | Ada's shot other than a missile damages a rock or other object that is not an enemy                           | Dull soft tap, quieter than the shot                                                                                         | Hold fire on a large asteroid, then an enemy.                                                                 |
| Rock blast          | Ada's missile strikes a rock or other object that is not an enemy, and its blast touches no enemy and no mine | Soft low thump, as loud as the launch                                                                                        | Fire Heavy Missile at an asteroid, then at an enemy.                                                          |
| Enemy hit           | Ada's shot damages an enemy                                                                                   | Metal clank: a short, steady ring with a dry tick                                                                            | Hold fire on a frigate and listen for each landing shot over the Laser.                                       |
| Weapon destroyed    | An enemy loses a weapon hardpoint, or an enemy is defeated without a wreck cue                                | Falling square buzz with rough noise                                                                                         | Shoot off a frigate's weapons one at a time.                                                                  |
| Ada hit             | Ada's shield falls, other than by a scenery bump                                                              | Two falling square buzzes                                                                                                    | Let a fighter hit Ada while she returns fire.                                                                 |
| Collision           | An admitted physical scenery bump                                                                             | Heavy hull thud falling from 160 toward 48 Hz over about 400 ms, under a short crunch around 530 Hz                          | Fly into an asteroid, then take a projectile hit to compare. Try glancing along the same rock.                |
| Defeat              | Start of the enemy wreck animation                                                                            | Bright retro blast that falls in pitch over a thud. Medium and large ships build through the visual beats.                   | Defeat a fighter, a Retaliator and a frigate or capital. Listen at breakup and through the drop.              |

Local weapon release should still be heard when its projectile hits an
obstacle on the firing tick. Enemy fire sounds only for an admitted,
nearby attack. It is slightly louder than Ada's release and does not advertise
offscreen simulation. Enemy missiles share the missile launch, and all other
enemy releases share one cue.

A damaging scenery bump uses the collision sound once while retaining
visual shield feedback. Any other damage uses the Ada hit cue.
One enemy defeat cue can contain several short pulses. The wreck's
Stardust and other pickups keep their own existing sound on collection.

## Loudness levels

Three levels. The more often a sound plays, the quieter it is. Loudness is the
highest A-weighted level with a 125 ms time constant. 0 dB is a steady 1 kHz
sine at a gain of 0.00325, a fixed reference that no cue change moves. Keep a
new or changed cue within 0.5 dB of its level.

| Level         | Cues                                                                                                                                            | Loudness |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Routine       | Ada's weapons, missile launches and blasts, rock blast, rock breaks of every size, mine pop, and the pickup, credit, deposit and teleport tones | -4 dB    |
| Enemy attacks | Every enemy release, and the blast of an enemy's missile                                                                                        | -1 dB    |
| Notices       | Scan, transaction, upgrade pickup, achievement                                                                                                  | -1 dB    |
| Combat        | Enemy hit, weapon destroyed, Ada hit, collision, defeat of every size, critical shield and the warp                                             | 1.5 dB   |

- A weapon plays at one level: its launch and its blast are equally loud.
- Rock hit is the one cue below its level, at -7.5 dB, because it always plays
  over a shot.
- A bigger rock or ship sounds deeper and longer, not louder.
- Station and control cues not listed stay between -6 and 0.5 dB.

| Tone or action    | Pitch       | Gain   |
| ----------------- | ----------- | ------ |
| Pickup and credit | 520 to 780  | 0.0097 |
| Deposit           | 440 to 660  | 0.0109 |
| Teleport          | 160 to 640  | 0.0250 |
| Scan              | 910 to 1250 | 0.0101 |

Weapon cues take a 0.55 level during damage, collision or defeat. Hits and
explosions always play at full level.

## Hit voices

A square tone is a sine with its third harmonic at 1/3 of the gain and its
fifth at 1/5. Rough noise is random steps between plus and minus the gain,
each held for one tick of the noise rate, through a one-pole low-pass filter
at 1500 Hz. Its gain is before the filter.

Soft noise is the same noise through two one-pole low-pass filters in a row,
both at 600 Hz for Rock hit and at 260 Hz for Rock blast. A low tone is a sine
with its second harmonic at 0.25 of the gain. Both parts of Rock blast fade in
over 12 ms, and Rock hit over 5 ms, in a straight line.

| Cue              | Part        | Start  | Pitch or noise rate | Fall time constant | Gain   | Decay time constant | Duration |
| ---------------- | ----------- | ------ | ------------------- | ------------------ | ------ | ------------------- | -------- |
| Rock hit         | Soft noise  | 0      | 3500 Hz             |                    | 0.0166 | 22 ms               | 90 ms    |
| Rock blast       | Soft noise  | 0      | 3000 Hz             |                    | 0.0289 | 75 ms               | 300 ms   |
| Rock blast       | Low tone    | 0      | 150 to 70 Hz        | 30 ms              | 0.0238 | 60 ms               | 250 ms   |
| Weapon destroyed | Square tone | 0      | 900 to 150 Hz       | 80 ms              | 0.0062 | 90 ms               | 300 ms   |
| Weapon destroyed | Rough noise | 0      | 5000 Hz             |                    | 0.0074 | 80 ms               | 300 ms   |
| Ada hit          | Square tone | 0      | 330 to 110 Hz       | 50 ms              | 0.0168 | 60 ms               | 150 ms   |
| Ada hit          | Square tone | 130 ms | 260 to 80 Hz        | 60 ms              | 0.0168 | 70 ms               | 200 ms   |

Enemy hit is struck metal: four sines at steady, unrelated pitches with a dry
tick on top, all starting together. Each sine fades in over 1 ms, decays with
its own time constant and fades out over the last 10 ms of 170 ms. The tick is
the bandpass noise voice of the [event cues](#event-cue-voices).

| Part | Pitch   | Gain   | Decay time constant | Duration |
| ---- | ------- | ------ | ------------------- | -------- |
| Sine | 1240 Hz | 0.0081 | 45 ms               | 170 ms   |
| Sine | 1830 Hz | 0.0056 | 34 ms               | 170 ms   |
| Sine | 2630 Hz | 0.0040 | 25 ms               | 170 ms   |
| Sine | 3410 Hz | 0.0028 | 18 ms               | 170 ms   |
| Tick | 3200 Hz | 0.0097 |                     | 15 ms    |

- Pitch closes on its end value exponentially. Each part decays exponentially
  from its start, fades in over 1 ms unless stated above and fades out over its last 10 ms.
- When one step has several hits on targets, one cue plays: weapon destroyed,
  then enemy hit, then rock blast, then rock hit. These four share a 120 ms
  repeat limit.
- Ada hit has its own 200 ms repeat limit and plays beside a hit on a target.
- Hits do not delay or drop pickup, credit, deposit or teleport tones.

## Stepped noise

Every stepped noise below takes one of two values, plus or minus its gain, at
random with equal chance, and holds it for one tick of the noise rate. Values
in between make it about 5 dB quieter and break the loudness levels.

## Laser voices

Both zaps use one voice: a square wave through a low-pass filter at 1800 Hz
with a Q of 0.707. Pitch falls in a straight line, not exponentially.

| Cue          | Pitch      | Fall   | Peak gain | Decay time constant |
| ------------ | ---------- | ------ | --------- | ------------------- |
| Ada's lasers | 820 to 110 | 220 ms | 0.0041    | 70 ms               |
| Enemy fires  | 830 to 630 | 180 ms | 0.0042    | 200 ms              |

- Gain rises to its peak in 2 ms, decays exponentially toward 0.13 of the peak
  with the time constant above, then fades to silence in the 8 ms after the
  fall ends.
- The square wave swings between plus and minus the gain before the filter.
- Repeat limits and the 0.55 combat level apply as for the other weapon cues.

## Missile voice

The burn is noise of random steps between plus and minus the gain, each held
for one tick of 12000 Hz, through two one-pole low-pass filters (6 dB an octave
each) in series, at 160 Hz and 420 Hz. Gain is before the filters.

| Missile | Ada's gain | Enemy gain | Swell | Decay time constant | Duration |
| ------- | ---------- | ---------- | ----- | ------------------- | -------- |
| Heavy   | 0.0406     | 0.0573     | 80 ms | 280 ms              | 900 ms   |
| Rapid   | 0.0571     | 0.0807     | 30 ms | 85 ms               | 300 ms   |

- Gain rises in a straight line over the swell, then decays exponentially with
  the time constant. The last 10 ms fade to silence. Duration includes both.
- A missile launch takes the repeat limit and the 0.55 combat level of the
  release it replaces. When enemies release a missile and another weapon in the
  same step, the missile launch plays, and Heavy plays over Rapid.

## Collision voice

Both parts start together.

| Part   | Sound                                    | Peak gain | Decay time constant | Duration |
| ------ | ---------------------------------------- | --------- | ------------------- | -------- |
| Crunch | Noise, bandpass 530 Hz with a Q of 1     | 0.0544    | 40 ms               | 140 ms   |
| Thud   | Sine with its second and third harmonics | 0.0244    | 120 ms              | 420 ms   |

- The thud starts at 160 Hz and closes on 48 Hz exponentially, with a time
  constant of 120 ms. Its second harmonic plays at 0.35 of the gain and its
  third at 0.2, so small speakers still carry it.
- Both parts decay exponentially from the peak, fade in over 1 ms and fade out
  over their last 10 ms. The crunch's gain is before its filter.

## Defeat voice

Follow the approved [enemy defeat animation](destruction.md) beats with one
capped voice group per wreck. Each beat plays a falling noise and a thud
together, at the beat's level.

| Ship size | Beat starts (ms) | Beat levels          | Final beat duration | Defeat window |
| --------- | ---------------- | -------------------- | ------------------- | ------------- |
| Small     | 0                | 0.8                  | 540 ms              | 105 ms        |
| Medium    | 0, 110           | 0.6, 1               | 820 ms              | 265 ms        |
| Large     | 0, 125, 265, 410 | 0.6, 0.66, 0.78, 1.2 | 1120 ms             | 680 ms        |

Every beat before the final one lasts 300 ms. The noise is random steps
between plus and minus its gain, each held for one tick of the noise rate. The
rate falls during the beat, so the blast drops in pitch, unlike a rock break.

| Ship size | Noise rate     | Thud pitch   | Gain of each part |
| --------- | -------------- | ------------ | ----------------- |
| Small     | 9000 to 700 Hz | 190 to 45 Hz | 0.0095            |
| Medium    | 7000 to 450 Hz | 160 to 45 Hz | 0.0064            |
| Large     | 5500 to 300 Hz | 130 to 45 Hz | 0.0050            |

| Part  | Gain     | Fall time constant      | Decay time constant       | Duration                 |
| ----- | -------- | ----------------------- | ------------------------- | ------------------------ |
| Noise | Per size | The beat's duration / 4 | The beat's duration / 3.2 | The beat's duration      |
| Thud  | Per size | 60 ms                   | 100 ms                    | The beat's, up to 400 ms |

- The noise goes through a one-pole low-pass filter at 1800 Hz, then a one-pole
  high-pass filter at 120 Hz. Its gain is before the filters.
- The thud is a sine with its second harmonic at 0.35 of the gain and its third
  at 0.2.
- The noise rate and the thud pitch close on their end values exponentially.
  Both parts decay exponentially from the start of the beat, fade in over 1 ms
  and fade out over their last 10 ms.
- The defeat window runs from the start of the wreck. During it, no other
  defeat starts and weapon cues take the 0.55 level. After it the blast
  rings on at full level, and a new defeat fades it out over 100 ms.

## Event and mix boundaries

- Ada's release sounds from the committed volley, including a shot that
  hits immediately. Scattershot's later rows share the initial cue.
- Enemy releases use the device-safe flight view. Beams cue when they
  fire after the tell. Pellets in a release share one cue.
- A scenery bump uses the physical contact admission and shares its
  repeat limit. If scenery and another source both damage Ada during
  the same step, ordinary damage still sounds.
- Defeat starts from creation of the wreck. The mixer starts one
  defeat group in a defeat window, choosing the largest wreck when several start together.
  It drops unfinished beats when flight is held. A restored wreck has
  no new defeat cue.

## Event cues

These cues use the same setting, gesture unlock and output. `sweep` and
`noise` are the voices in `src/platform/index.ts`. Frequencies are in Hz,
gains are peaks, and times are in milliseconds from the cue's start. The
sweep glide is where the pitch reaches its end; the fade is where the
voice ends. A noise voice lists its filter frequency and duration.

| Cue              | Trigger                                                                                                              | Shape                                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Rock break       | `asteroidDestroyed` within the device-safe flight view                                                               | Arcade explosion: stepped low noise, deeper and longer for a bigger rock |
| Blast            | A missile blast flash is recorded within that view, other than a rock blast. An enemy's missile always plays it      | Sharp crack, then a low falling burst                                    |
| Mine pop         | A mine starts its pop within that view. A fizzle is silent                                                           | One short dull snap                                                      |
| Weapon change    | The equipped weapon changes by the player's choice                                                                   | Two rising ticks                                                         |
| Out of ammo      | `outOfAmmo`                                                                                                          | Two dry clicks and a low note                                            |
| Critical shield  | The shield falls to 10% of its maximum or less and is not empty                                                      | Three even pulses                                                        |
| Emergency return | The emergency warning begins                                                                                         | Three falling notes                                                      |
| Dock             | Ada docks at a station                                                                                               | Undock's sweep reversed, with a soft low settle                          |
| Transaction      | A purchase, donation, trade or deposit from the station card succeeds. A hub deposit with Use keeps its deposit tone | Two rising notes, a fifth apart                                          |
| Upgrade pickup   | `upgradeCollected`, in place of the pickup tone                                                                      | The pickup sweep, then the same sweep a fifth higher                     |
| Achievement      | An achievement's celebration line first shows                                                                        | Four rising notes, the last held                                         |

### Event cue voices

| Cue              | Voice           | Start | Pitch       | Gain   | Glide | Fade or duration |
| ---------------- | --------------- | ----- | ----------- | ------ | ----- | ---------------- |
| Blast            | Noise, bandpass | 0     | 1900        | 0.0285 |       | 45               |
| Blast            | Noise, bandpass | 30    | 420         | 0.0323 |       | 220              |
| Blast            | Sweep, triangle | 20    | 260 to 70   | 0.0133 | 150   | 180              |
| Mine pop         | Noise, bandpass | 0     | 950         | 0.0297 |       | 50               |
| Mine pop         | Sweep, triangle | 0     | 340 to 120  | 0.0210 | 60    | 75               |
| Weapon change    | Sweep, triangle | 0     | 470         | 0.012  | 20    | 35               |
| Weapon change    | Sweep, triangle | 45    | 705         | 0.012  | 20    | 45               |
| Out of ammo      | Noise, bandpass | 0     | 2400        | 0.020  |       | 18               |
| Out of ammo      | Noise, bandpass | 70    | 2400        | 0.020  |       | 18               |
| Out of ammo      | Sweep, triangle | 140   | 294 to 277  | 0.017  | 60    | 90               |
| Critical shield  | Sweep, sine     | 0     | 392         | 0.0221 | 50    | 90               |
| Critical shield  | Sweep, sine     | 140   | 392         | 0.0221 | 50    | 90               |
| Critical shield  | Sweep, sine     | 280   | 392         | 0.0221 | 50    | 90               |
| Emergency return | Sweep, triangle | 150   | 587 to 554  | 0.017  | 120   | 160              |
| Emergency return | Sweep, triangle | 330   | 440 to 415  | 0.017  | 120   | 160              |
| Emergency return | Sweep, triangle | 510   | 294 to 220  | 0.019  | 240   | 300              |
| Dock             | Sweep, triangle | 0     | 355 to 180  | 0.0226 | 90    | 120              |
| Dock             | Sweep, sine     | 90    | 120 to 90   | 0.014  | 60    | 90               |
| Transaction      | Sweep, sine     | 0     | 660         | 0.0085 | 40    | 70               |
| Transaction      | Sweep, sine     | 70    | 990         | 0.0085 | 40    | 130              |
| Upgrade pickup   | Sweep, sine     | 0     | 520 to 780  | 0.0087 | 80    | 100              |
| Upgrade pickup   | Sweep, sine     | 90    | 780 to 1170 | 0.0087 | 120   | 160              |
| Achievement      | Sweep, triangle | 0     | 523         | 0.0077 | 50    | 100              |
| Achievement      | Sweep, triangle | 90    | 659         | 0.0077 | 50    | 100              |
| Achievement      | Sweep, triangle | 180   | 784         | 0.0077 | 50    | 100              |
| Achievement      | Sweep, triangle | 270   | 1047        | 0.0077 | 50    | 280              |

An enemy missile's blast plays the same voice with every gain times 1.413.
A step with both blasts plays the enemy's.

### Warp voice

A low rumble builds as the tunnel opens, booms at the flash and winds down as
Ada arrives. It replaces the former departure and arrival sweeps.

| Phase     | Starts                                                                                                                   | Ends                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| Power-up  | The warp transition starts                                                                                               | At the boom, with a 50 ms fade |
| Boom      | The peak of the departure flash. Without one, the peak of the arrival flash. Without either, the destination is revealed | 1.9 s later                    |
| Wind-down | 170 ms after the boom. None without a flight at the destination                                                          | 1.2 s later                    |

| Phase     | Part            | Pitch or filter  | Moves over | Gain   |
| --------- | --------------- | ---------------- | ---------- | ------ |
| Power-up  | Rumble          | 44 to 74 Hz      | 850 ms     | 0.0051 |
| Power-up  | Noise, low-pass | 140 to 1100 Hz   | 850 ms     | 0.0113 |
| Power-up  | Triangle        | 160 to 640 Hz    | 850 ms     | 0.0014 |
| Power-up  | Triangle        | 241 to 965 Hz    | 850 ms     | 0.0010 |
| Boom      | Thud            | 130 toward 31 Hz |            | 0.0164 |
| Boom      | Noise, low-pass | 2600 to 110 Hz   | 900 ms     | 0.0156 |
| Wind-down | Noise, bandpass | 1500 to 220 Hz   | 1 s        | 0.0065 |

- Every move is exponential in frequency and follows a smoothstep in time.
  The thud instead closes on 31 Hz with a 90 ms time constant.
- The power-up's level rises as (time / 850 ms) to the power 1.7. The rumble
  starts from 0.1 of its gain, the noise from 0.05 and the triangles from 0,
  after a 30 ms fade-in. From 850 ms it holds at full level and pitch until the
  boom, however long the destination takes to load.
- Rumble is sines at 1, 2, 3, 4 and 6 times the pitch, at 1, 0.7, 0.5, 0.3 and
  0.15 of the gain. Thud is sines at 1, 2, 3 and 4 times, at 1, 0.5, 0.3 and 0.15.
- The thud fades in over 12 ms, decays with a 500 ms time constant and fades out
  over its last 100 ms.
- The boom's noise fades in over 8 ms, decays with a 340 ms time constant and
  fades out over the last 300 ms of its 1.8 s.
- The wind-down rises over 200 ms, decays with a 330 ms time constant and fades
  out over its last 200 ms.
- Noise is uniform between plus and minus the gain, before the filter. Q is 0.9
  for the power-up, 0.75 for the boom and 1.2 for the wind-down, as plain ratios.
  Its buffer is at least 2 s long so a repeat is not heard.
- In reduced motion the power-up starts with the still transition, the boom plays
  at 400 ms and the wind-down follows as above.
- A warp that is cancelled fades its sound out over 100 ms.

### Rock break voice

The rock's catalog size sets the voice. The noise is random steps between
plus and minus the gain, each held for one tick of the noise rate, through a
one-pole low-pass filter (6 dB an octave) at 110 Hz. Gain is before the filter.

| Size           | Noise rate | Duration | Gain   |
| -------------- | ---------- | -------- | ------ |
| Huge and large | 1000 Hz    | 800 ms   | 0.0151 |
| Medium         | 2000 Hz    | 600 ms   | 0.0163 |
| Small          | 4000 Hz    | 400 ms   | 0.0206 |

- Before the filter, the noise falls from the full gain to silence in 15 equal
  steps of equal length.
- Fade the output in over 1 ms and out over the last 10 ms to avoid clicks.

### Event cue mix

- Rock break, blast and mine pop join the bounded flight voices. Each has
  a 120 ms repeat limit and always plays at full level. A step with several rock breaks
  plays one cue, for the largest rock.
- A blast that pops a mine plays the blast alone. A mine that hits Ada
  plays its pop with the Ada hit cue.
- A rock break replaces the rock hit or rock blast cue for that rock. Other hits in the
  same step still sound.
- Out of ammo replaces the weapon change for the switch to Laser.
- Critical shield sounds beside damage, once per fall. It rearms when the
  shield rises above 10%. A flight that starts or resumes at or below 10%
  is silent.
- Emergency return cancels critical shield and unfinished flight voices.
  The warp that follows plays its own voice.
- The warp voice replaces the teleport tone for the same relocation. Teleport
  still sounds for a displacement without a warp.
- Purchase and trade refusals are silent. A refused Dock press keeps the
  Use refusal cue. Chart sales on docking share the dock cue.
- An achievement waits for its line and sounds once, including when
  another cue is playing.
- Loading or restoring a save plays only the warp voice of its warp.
