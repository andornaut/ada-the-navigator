# Sound cues

The flight cues share the Sound effects setting, gesture unlock and Web Audio
output with damage, pickups, Scan, Undock and Use refusal. Weapon cues use
a separate repeat limit so firing leaves room for damage and defeat.

## Cue set

Gains are linear peaks before the [output level](#output-level). Synthesis uses short oscillator sweeps
and filtered noise through the existing sound setting, gesture unlock and
output path.

| Cue               | Trigger                                                                                                                                | Audible shape                                                                                                                                           | In-flight audition                                                                                                                    |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Ada's lasers      | Once when a Laser or Multi-Laser volley is emitted                                                                                     | Retro arcade zap: a softened square wave falling from 820 to 110 Hz over 220 ms                                                                         | Fire the Laser into empty space. Hold fire, then fire Multi-Laser to hear one cue per volley.                                         |
| Missile launch    | Once when Ada, or one nearby hostile, releases a missile                                                                               | Whoosh: noise that swells and sweeps up in pitch, then falls away. Rapid Missile is short and high; Heavy Missile is deep and about three times as long | Fire Heavy Missile, then hold Rapid Missile. Compare both with the Laser, then with a missile from a frigate.                         |
| Phaser fires      | Once when Ada's Phaser, or one nearby hostile's, starts its beam                                                                       | Ship's phaser: a scream that dives in pitch over a short boom, then rings away. An enemy's is lower                                                     | Fire the Phaser into empty space, then compare it with an interceptor's Phaser and with the Laser.                                    |
| Ada's Scattershot | Once when a Scattershot volley is emitted                                                                                              | Dry, bright downward triangle, 850 to 380 Hz over 65 ms at gain 0.0117, with a 20 ms click at 1800 Hz and gain 0.0070                                   | Fire Scattershot, then compare it with the Laser.                                                                                     |
| Enemy fires       | One nearby hostile weapon release other than a missile or Phaser                                                                       | Retro zap: a softened square wave falling from 830 to 630 Hz over 180 ms                                                                                | Let a fighter shoot at Ada without returning fire. Then compare it with Ada's Laser.                                                  |
| Rock hit          | Ada's shot damages, or any missile strikes, a rock or other object that is not an enemy                                                | Dull soft tap, quieter than the shot                                                                                                                    | Hold fire on a large asteroid, then an enemy.                                                                                         |
| Missile explosion | A missile explodes within the device-safe flight view and neither it nor its blast hits anything. An enemy missile's always plays then | Soft low muffled thump with no crack, quieter than the launch. Heavy Missile's is longer and deeper than Rapid Missile's                                | Fire Heavy Missile into empty space, then at an asteroid and at an enemy, which play their own sounds alone. Then hold Rapid Missile. |
| Enemy hit         | Ada's shot damages an enemy                                                                                                            | Tiny soft zap that falls in pitch, quieter than the shot                                                                                                | Hold fire on a frigate and listen for each landing shot over the Laser.                                                               |
| Weapon destroyed  | An enemy loses a weapon hardpoint, or an enemy is defeated without a wreck cue                                                         | Falling soft buzz with dull noise                                                                                                                       | Shoot off a frigate's weapons one at a time.                                                                                          |
| Ada hit           | Ada's shield falls, other than by a scenery bump                                                                                       | Two soft, low, falling zaps, quieter than the shot                                                                                                      | Let a fighter hit Ada while she returns fire.                                                                                         |
| Collision         | An admitted physical scenery bump                                                                                                      | Heavy hull thud falling from 160 toward 48 Hz over about 400 ms, under a short crunch around 530 Hz                                                     | Fly into an asteroid, then take a projectile hit to compare. Try glancing along the same rock.                                        |
| Ship contact      | A closing hull impact between Ada and an enemy                                                                                         | Short, soft zap that falls in pitch, slightly louder than a shot                                                                                        | Fly into a fighter without firing, then into an asteroid, and compare.                                                                |
| Defeat            | Start of the enemy wreck animation                                                                                                     | Bright retro blast that falls in pitch over a thud. Medium and large ships build through the visual beats.                                              | Defeat a fighter, a Retaliator and a frigate or capital. Listen at breakup and through the drop.                                      |

Local weapon release should still be heard when its projectile hits an
obstacle on the firing tick. Enemy fire sounds only for an admitted,
nearby attack. It is as loud as Ada's release and does not advertise
offscreen simulation. Enemy missiles share the missile launch, enemy
Phasers have their own sound, and all other enemy releases share one cue.

A damaging scenery bump uses the collision sound once, and a closing hull
impact with an enemy the ship contact sound, while retaining visual shield
feedback. Neither adds the Ada hit or Enemy hit cue. Any other damage uses the
Ada hit cue.
One enemy defeat cue can contain several short pulses. The wreck's
Stardust and other pickups keep their own existing sound on collection.

## Output level

Every cue and all [music](music.md) meet in one output stage, the only thing
connected to the speakers. It raises the whole game and changes no balance: to make
the game louder or quieter, change its gain and no other.

| Setting      | Value | Effect                               |
| ------------ | ----- | ------------------------------------ |
| Output gain  | 15.8  | 24 dB up                             |
| Limiter knee | 0.7   | Below it the signal passes unchanged |

- The limiter follows the gain. A sample of size `a` above the knee becomes
  `0.7 + 0.3 tanh((a - 0.7) / 0.3)` with its own sign, so nothing passes 1. It
  shapes each sample alone, with no attack, release, delay or make-up gain.
- A busy fight with music measures about -25 LUFS and peaks near half of full scale. Only
  several loud cues at the same instant reach the limiter.
- Mute, a hidden page and stopped sounds fade over 20 ms, so nothing clicks.
- Every other gain and loudness in these pages is before this stage.

## Loudness levels

Every weapon fires at one level, and a shot's hit is always quieter than the
shot, whatever the weapon and whoever it hits. Bumps and defeats are louder than
shots.

Loudness is the highest A-weighted level with a 125 ms time constant. 0 dB is a steady 1 kHz
sine at a gain of 0.00325, a fixed reference that no cue change moves. Keep a
new or changed cue within 0.5 dB of its level.

| Level   | Cues                                                                                            | Loudness |
| ------- | ----------------------------------------------------------------------------------------------- | -------- |
| Shots   | Every release of Ada's and an enemy's, missile launches included, and rock breaks of every size | -4 dB    |
| Tones   | Pickup, credit, deposit and teleport                                                            | -4 dB    |
| Hits    | Enemy hit, weapon destroyed and Ada hit                                                         | -7 dB    |
| Impacts | Collision, ship contact and defeat of every size                                                | -1 dB    |
| Notices | Scan, transaction, upgrade pickup, achievement, squeak                                          | -1 dB    |
| Alarms  | Critical shield and the warp                                                                    | 1.5 dB   |

- A missile explosion is quieter than its launch, because it is common and
  hits nothing: -8 dB for Ada's and -5 dB for an enemy's.
- Rock hit at -9 dB and mine pop at -5.5 dB sit below the shots, because they
  play all the time.
- A bigger rock or ship sounds deeper and longer, not louder.
- Station and control cues not listed stay between -6 and 0.5 dB.

| Tone or action    | Pitch       | Gain   |
| ----------------- | ----------- | ------ |
| Pickup and credit | 520 to 780  | 0.0091 |
| Deposit           | 440 to 660  | 0.0109 |
| Teleport          | 160 to 640  | 0.0250 |
| Scan              | 910 to 1250 | 0.0101 |

Weapon cues, missile explosions included, take a 0.55 level during a collision,
ship contact or defeat, and hits take it during a defeat. Rock breaks, mine pops
and defeats always play at full level.

## Hit voices

A soft square tone is a sine with its third harmonic at 0.18 of the gain and its
fifth at 0.06. Rough noise is random steps between plus and minus the gain,
each held for one tick of the noise rate, through a one-pole low-pass filter
at 900 Hz. Its gain is before the filter.

Soft noise is the same noise through two one-pole low-pass filters in a row,
both at 380 Hz. In a straight line, Rock hit fades in over 10 ms and both parts of
Weapon destroyed over 4 ms.

| Cue              | Part             | Start | Pitch or noise rate | Fall time constant | Gain   | Decay time constant | Duration |
| ---------------- | ---------------- | ----- | ------------------- | ------------------ | ------ | ------------------- | -------- |
| Rock hit         | Soft noise       | 0     | 3500 Hz             |                    | 0.0222 | 28 ms               | 110 ms   |
| Weapon destroyed | Soft square tone | 0     | 650 to 120 Hz       | 80 ms              | 0.0030 | 90 ms               | 300 ms   |
| Weapon destroyed | Rough noise      | 0     | 5000 Hz             |                    | 0.0037 | 80 ms               | 300 ms   |

Enemy hit and Ada hit are soft zaps. Each is a sine with white noise through a
bandpass filter with a Q of 5, whose centre stays at twice the sine's pitch.
Both parts start together and fade in over 5 ms in a straight line, then decay
from that peak. The noise gain is before the filter.

| Zap       | Start  | Pitch         | Fall time constant | Noise gain | Tone gain | Decay time constant | Duration |
| --------- | ------ | ------------- | ------------------ | ---------- | --------- | ------------------- | -------- |
| Enemy hit | 0      | 700 to 250 Hz | 30 ms              | 0.0139     | 0.0062    | 27 ms               | 100 ms   |
| Ada hit   | 0      | 500 to 180 Hz | 50 ms              | 0.0109     | 0.0062    | 52 ms               | 170 ms   |
| Ada hit   | 130 ms | 390 to 140 Hz | 50 ms              | 0.0109     | 0.0062    | 52 ms               | 170 ms   |

- Pitch closes on its end value exponentially. Each part decays exponentially
  from its start unless stated above, and fades out over its last 10 ms.
- When one step has several hits on targets, one cue plays: weapon destroyed,
  then enemy hit, then rock hit. These three share a 120 ms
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
| Ada's lasers | 820 to 110 | 220 ms | 0.0048    | 70 ms               |
| Enemy fires  | 830 to 630 | 180 ms | 0.0035    | 200 ms              |

- Gain rises to its peak in 2 ms, decays exponentially toward 0.13 of the peak
  with the time constant above, then fades to silence in the 8 ms after the
  fall ends.
- The square wave is a Web Audio oscillator, which the browser scales to 0.85 of
  the gain. The gains above allow for that.
- Repeat limits and the 0.55 combat level apply as for the other weapon cues.

## Phaser voice

A ship's phaser: a screaming tone dives over a boom and rings on in a room. It is
rendered once as samples at 32000 Hz (`src/platform/phaserSamples.ts`), and an
enemy's plays the same samples slower, which lowers and lengthens it.

| Cue          | Speed |
| ------------ | ----- |
| Ada's Phaser | 1     |
| Enemy Phaser | 0.8   |

| Part   | Pitch          | Pitch time constant | Share | Decay time constant |
| ------ | -------------- | ------------------- | ----- | ------------------- |
| Scream | 2080 to 180 Hz | 160 ms              | 1     | 230 ms              |
| Boom   | 170 to 60 Hz   | 70 ms               | 1.3   | 160 ms              |
| Air    | 4000 to 500 Hz | 150 ms              | 0.5   | 180 ms              |

- Scream: a sine bent by a second one at 1.41 times its pitch, by 2.2 radians that
  decay over 300 ms, with half as much of a sine an octave down. The sum is driven
  1.8 times into a soft clip and rises in 4 ms.
- Boom: a sine. Air: white noise through a resonant band-pass with a Q of 3.
- The three pass a low-pass at 5000 Hz and end at 700 ms.
- Room: 640 single reflections over 800 ms, thinning by 60 dB in 1.2 s, through a
  band-pass from 250 to 4200 Hz, mixed 0.42 to 0.58 of the dry sound. The voice ends
  at 1.5 s, and almost all of it has passed by 600 ms.
- Repeat limits and the 0.55 combat level apply as for the other weapon cues.
  When enemies fire a Phaser and another weapon in the same step, the Phaser
  plays over all but a missile launch.

## Missile voice

The whoosh is noise of random steps between plus and minus the gain, each held
for one tick of 12000 Hz, through a resonant band-pass (a state-variable filter)
whose centre sweeps up, then a one-pole low-pass at twice the sweep's end. The
faster missile sounds higher. Gain is before the filters.

| Missile | Gain    | Swell  | Decay time constant | Duration | Sweep          | Sweep time constant | Q   |
| ------- | ------- | ------ | ------------------- | -------- | -------------- | ------------------- | --- |
| Heavy   | 0.0201  | 120 ms | 300 ms              | 950 ms   | 110 to 330 Hz  | 430 ms              | 2   |
| Rapid   | 0.00478 | 50 ms  | 100 ms              | 340 ms   | 420 to 1250 Hz | 150 ms              | 2.2 |

- Gain rises as a squared quarter sine over the swell, then decays exponentially
  with the time constant. The sweep nears its end exponentially. The last 10 ms fade to silence. Duration includes both.
- A missile launch takes the repeat limit and the 0.55 combat level of the
  release it replaces. When enemies release a missile and another weapon in the
  same step, the missile launch plays, and Heavy plays over Rapid.

## Missile explosion voice

One voice for each missile, for an explosion that hits nothing. Both parts
start together and fade in over 12 ms in a straight line. The noise is
[stepped noise](#stepped-noise) at 3000 Hz through two one-pole low-pass filters
in a row, both at 300 Hz; its gain is before the filters. The low tone is a sine
with its second harmonic at 0.25 of the gain, and its pitch closes on its end
value with a 30 ms time constant.

| Missile | Part     | Pitch        | Gain   | Decay time constant | Duration |
| ------- | -------- | ------------ | ------ | ------------------- | -------- |
| Heavy   | Noise    |              | 0.0171 | 70 ms               | 320 ms   |
| Heavy   | Low tone | 150 to 70 Hz | 0.0127 | 60 ms               | 250 ms   |
| Rapid   | Noise    |              | 0.0199 | 45 ms               | 200 ms   |
| Rapid   | Low tone | 185 to 70 Hz | 0.0148 | 40 ms               | 170 ms   |

- Each part decays exponentially from its start and fades out over its last 10 ms.
- An enemy missile's explosion plays the same voice with every gain times 1.413.
- When several missiles explode in one step, one voice plays: an enemy's over
  Ada's, then Heavy over Rapid.
- A missile that hits something, directly or with its blast, plays only the cue
  of what it hit: enemy hit, weapon destroyed, defeat, rock hit, rock break, mine
  pop or Ada hit.

## Collision voice

Both parts start together.

| Part   | Sound                                    | Peak gain | Decay time constant | Duration |
| ------ | ---------------------------------------- | --------- | ------------------- | -------- |
| Crunch | Noise, bandpass 530 Hz with a Q of 1     | 0.0408    | 40 ms               | 140 ms   |
| Thud   | Sine with its second and third harmonics | 0.0183    | 120 ms              | 420 ms   |

- The thud starts at 160 Hz and closes on 48 Hz exponentially, with a time
  constant of 120 ms. Its second harmonic plays at 0.35 of the gain and its
  third at 0.2, so small speakers still carry it.
- Both parts decay exponentially from the peak, fade in over 1 ms and fade out
  over their last 10 ms. The crunch's gain is before its filter.

## Ship contact voice

A soft, short zap that falls in pitch, for Ada's hull closing on an enemy's.
Both parts start together.

| Part | Sound                         | Pitch          | Peak gain | Decay time constant | Duration |
| ---- | ----------------------------- | -------------- | --------- | ------------------- | -------- |
| Fizz | White noise, bandpass, Q of 6 | 2150 to 650 Hz | 0.0265    | 42 ms               | 140 ms   |
| Zap  | Sine                          | 1075 to 325 Hz | 0.0080    | 42 ms               | 140 ms   |

- The filter's centre and the sine's pitch close on their end values
  exponentially, with a time constant of 40 ms.
- Both parts decay exponentially from the peak, fade in over 4 ms and fade out
  over their last 10 ms. The fizz's gain is before its filter.
- It repeats no sooner than the closing impact damage does. When Ada bumps
  scenery in the same step, only the collision plays.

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
| Small     | 9000 to 700 Hz | 190 to 45 Hz | 0.0071            |
| Medium    | 7000 to 450 Hz | 160 to 45 Hz | 0.0048            |
| Large     | 5500 to 300 Hz | 130 to 45 Hz | 0.0038            |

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
| Mine pop         | A mine starts its pop within that view. A fizzle is silent                                                           | One short soft pop                                                       |
| Weapon change    | The equipped weapon changes by the player's choice                                                                   | Two rising ticks                                                         |
| Out of ammo      | `outOfAmmo`                                                                                                          | Two dry clicks and a low note                                            |
| Critical shield  | The shield falls to 10% of its maximum or less and is not empty                                                      | Three even pulses                                                        |
| Emergency return | The emergency warning begins                                                                                         | Three falling notes                                                      |
| Dock             | Ada docks at a station                                                                                               | Undock's sweep reversed, with a soft low settle                          |
| Transaction      | A purchase, donation, trade or deposit from the station card succeeds. A hub deposit with Use keeps its deposit tone | Two rising notes, a fifth apart                                          |
| Upgrade pickup   | `upgradeCollected`, in place of the pickup tone                                                                      | The pickup sweep, then the same sweep a fifth higher                     |
| Achievement      | An achievement's celebration line first shows                                                                        | Four rising notes, the last held                                         |
| Squeak           | Ada picks up Archie's ball, or squeezes it in the talk with Archie                                                   | A toy's [squeak](#squeak-voice), up then down                            |

### Event cue voices

| Cue              | Voice           | Start | Pitch       | Gain   | Glide | Fade or duration |
| ---------------- | --------------- | ----- | ----------- | ------ | ----- | ---------------- |
| Mine pop         | Noise, bandpass | 0     | 650         | 0.0299 |       | 50               |
| Mine pop         | Sweep, triangle | 0     | 280 to 90   | 0.0212 | 60    | 75               |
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

### Warp voice

Deep swells open and close as the tunnel builds. At the jump a struck cable
twangs over a boom, then a slow, wobbling wow sinks away and its wobble slows.
Every part is pitched: no noise.

| Phase | Starts                                                                                                                   | Ends                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| Swell | The warp transition starts                                                                                               | At the jump, with a 40 ms fade |
| Jump  | The peak of the departure flash. Without one, the peak of the arrival flash. Without either, the destination is revealed | 2.4 s later                    |

| Phase | Part  | Pitch             | Gain   | Level over time                           | Fade in | Fade out | Duration       |
| ----- | ----- | ----------------- | ------ | ----------------------------------------- | ------- | -------- | -------------- |
| Swell | Wow   | 58 to 104 Hz      | 0.0041 | 0.25 + 0.75 x (time / 1.2 s) to power 1.2 | 60 ms   | 40 ms    | Until the jump |
| Jump  | Wow   | 110 to 41 Hz      | 0.0031 | Decays, time constant 600 ms              | 10 ms   | 350 ms   | 2 s            |
| Jump  | Cable | 3800 toward 82 Hz | 0.0047 | Decays, time constant 240 ms              | 1 ms    | 100 ms   | 1 s            |
| Jump  | Boom  | 130 toward 38 Hz  | 0.0094 | Decays, time constant 420 ms              | 4 ms    | 100 ms   | 1.3 s          |

- Wow is two tones, the second at 1.007 times the pitch. Each is sines at 1 to 8
  times its pitch, each at 1 / its number of the gain. Both go through one
  second-order low-pass filter with a Q of 1.6 as a plain ratio (4.1 dB for a Web
  Audio filter).
- A wobble moves both the wow's pitch and its filter. The filter runs from
  130 Hz at the wobble's low point to 1050 Hz at its high point, exponentially.
- Pitch, filter and wobble rate move exponentially between their two values.

| Wow   | Pitch progress                          | Wobble rate   | Rate progress                   | Pitch wobble | Wobble starts at |
| ----- | --------------------------------------- | ------------- | ------------------------------- | ------------ | ---------------- |
| Swell | (Time / 1.25 s) to the power 1.2        | 4 to 8 Hz     | Smoothstep over 1.25 s          | 2%           | Its low point    |
| Jump  | Smoothstep over 1.6 s, to the power 0.7 | 5.5 to 2.2 Hz | (Time / 1.7 s) to the power 0.8 | 4.5%         | Its high point   |

- The jump comes at least 1.25 s after the swell starts, except in reduced motion.
  A shorter transition holds its covered tunnel until then.
- Past the end of a move the value holds, so the swell keeps wobbling at full
  level until the jump, however long the destination takes to load.
- Cable is sines at 1, 2.01 and 3.03 times the pitch, at 1, 0.5 and 0.25 of the
  gain. Its pitch is 82 + 3718 / (1 + time / 12 ms) to the power 1.15.
- Boom is sines at 1, 2 and 3 times the pitch, at 1, 0.45 and 0.25 of the gain.
  It closes on 38 Hz with a 100 ms time constant.
- The jump's wow and cable echo. Each repeat is the one before through a
  one-pole low-pass filter, at a fraction of its level.

| Echo  | Repeats | Apart  | Level of the one before | Low-pass |
| ----- | ------- | ------ | ----------------------- | -------- |
| Wow   | 2       | 180 ms | 0.3                     | 1200 Hz  |
| Cable | 3       | 200 ms | 0.4                     | 2500 Hz  |

- In reduced motion the swell starts with the still transition and the jump
  plays at 400 ms.
- The jump plays out in full after Ada arrives, under the flight cues.
- When a second warp's jump sounds during the first one's, the first fades out
  over 100 ms.
- A warp that is cancelled fades its sound out over 100 ms.

### Squeak voice

Archie's ball is a squeaky toy: a short squeak up as it is pressed, then one down as
it fills again. It plays when Ada picks up the ball, in place of the pickup tone, and
when she squeezes it in the talk with Archie, as that page opens.

| Part    | Start  | Pitch           | Pitch time constant | Gain   | Decay time constant | Duration |
| ------- | ------ | --------------- | ------------------- | ------ | ------------------- | -------- |
| Press   | 0      | 900 to 2100 Hz  | 22 ms               | 0.0039 | 160 ms              | 130 ms   |
| Release | 150 ms | 1850 to 1000 Hz | 50 ms               | 0.0033 | 100 ms              | 160 ms   |

Each part is a sine with its second, third and fourth harmonics at 0.55, 0.35 and
0.2 of the gain. It fades in over 4 ms and out over its last 20 ms.

### Rock break voice

The rock's catalog size sets the voice. The noise is random steps between
plus and minus the gain, each held for one tick of the noise rate, through a
one-pole low-pass filter (6 dB an octave) at 110 Hz. Gain is before the filter.

| Size           | Noise rate | Duration | Gain   |
| -------------- | ---------- | -------- | ------ |
| Huge and large | 1000 Hz    | 800 ms   | 0.0151 |
| Medium         | 1190 Hz    | 750 ms   | 0.0152 |
| Small          | 1410 Hz    | 700 ms   | 0.0153 |

The steps between sizes are equal and small, so a small rock never hisses.

- Before the filter, the noise falls from the full gain to silence in 15 equal
  steps of equal length.
- Fade the output in over 1 ms and out over the last 10 ms to avoid clicks.

### Event cue mix

- Rock break, missile explosion and mine pop join the bounded flight voices. Each has
  a 120 ms repeat limit. A step with several rock breaks plays one cue, for the
  largest rock.
- A mine that a missile pops plays its pop. A mine that hits Ada plays its pop
  with the Ada hit cue.
- A rock break replaces the rock hit cue for that rock. Other hits in the same
  step still sound.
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
