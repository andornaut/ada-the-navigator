# Music

Each place has one quiet ambient bed. An encounter fades an orchestral
layer in over the bed, which drops low but keeps playing. Music is synthesized at runtime
with Web Audio, like the [sound cues](flight-sound.md), and ships no files.

Startup, Earth and each galaxy have their own bed. Every galaxy has the
encounter and boss layers; Startup and Earth have neither.

## Voices

Gains are linear peaks on the same scale as the sound cues. All music, beds and
encounter layer alike, then plays at the music gain of 1.41, 3 dB up, before the shared
[output level](flight-sound.md#output-level). Eases and fades multiply with it.
A pitch is a note name in equal temperament with A4 at 440 Hz. `#` raises it a
semitone.

| Voice  | Wave                               | Attack  | Decay                                       | Low-pass |
| ------ | ---------------------------------- | ------- | ------------------------------------------- | -------- |
| Pad    | Two triangles, 4 cents either side | 3 s     | Holds the chord, then a 3 s fade            | Per bed  |
| Melody | Sine                               | Per bed | Exponential to 0.001 over the bed's release | None     |

Pad fades are equal-power, so the last 3 s of a chord overlap the start of
the next. Low-pass filters use a Q of 0.707. Melody has an echo at
470 ms with four repeats at 0.3, 0.12, 0.048 and 0.019 of its gain.

## Beds

| Bed       | Chord length | Loop | Pad gain per oscillator | Pad low-pass | Melody gain | Melody attack | Melody release |
| --------- | ------------ | ---- | ----------------------- | ------------ | ----------- | ------------- | -------------- |
| Startup   | 8 s          | 32 s | 0.00125                 | 900 Hz       | 0.0042      | 60 ms         | 2.2 s          |
| Sunflower | 10 s         | 40 s | 0.00115                 | 1100 Hz      | 0.0034      | 20 ms         | 1.4 s          |
| Earth     | 8 s          | 32 s | 0.00115                 | 1000 Hz      | 0.0036      | 40 ms         | 1.8 s          |
| Whirlpool | 10 s         | 40 s | 0.00125                 | 800 Hz       | 0.0034      | 250 ms        | 3 s            |
| Needle    | 10 s         | 40 s | 0.00105                 | 1300 Hz      | 0.0034      | 8 ms          | 0.8 s          |
| Andromeda | 10 s         | 40 s | 0.00115                 | 1200 Hz      | 0.0034      | 40 ms         | 1.8 s          |
| Cartwheel | 10 s         | 40 s | 0.0012                  | 1000 Hz      | 0.0036      | 12 ms         | 1.1 s          |
| Phantom   | 12.5 s       | 50 s | 0.0013                  | 700 Hz       | 0.0034      | 400 ms        | 3.5 s          |

| Bed       | Chord 1          | Chord 2          | Chord 3          | Chord 4          |
| --------- | ---------------- | ---------------- | ---------------- | ---------------- |
| Startup   | C3, G3, D4, E4   | A2, E3, C4, G4   | F2, C3, A3, G4   | G2, D3, B3, A4   |
| Sunflower | G2, D3, B3, E4   | E2, B2, G3, D4   | C3, G3, B3, E4   | D3, A3, D4, G4   |
| Earth     | F2, C3, A3, E4   | E2, B2, G3, D4   | D3, A3, C4, F4   | C3, G3, C4, E4   |
| Whirlpool | D3, A3, C4, F4   | C3, G3, D4, E4   | G2, D3, B3, E4   | A2, E3, C4, G4   |
| Needle    | F#2, C#3, A3, E4 | D3, A3, C#4, F#4 | A2, E3, B3, C#4  | E3, B3, E4, G#4  |
| Andromeda | D3, A3, E4, F#4  | B2, F#3, A3, D4  | E3, B3, E4, G#4  | A2, E3, C#4, F#4 |
| Cartwheel | A2, E3, A3, C4   | D3, A3, C4, F#4  | A2, E3, G3, C4   | E2, B2, G3, D4   |
| Phantom   | C#3, G#3, B3, E4 | A2, E3, G#3, C#4 | D3, A3, C#4, F#4 | F#2, C#3, A3, E4 |

### Melodies

Startup plays Ada's motif: G4, C5, D5 and E5 at 1, 2, 3 and 4 s, answered by
E5, D5, A4 and C5 at 17, 18, 19 and 20 s.

Each other bed plays its row from the start of the loop, one step every 1.25 s
(Earth: 1 s). A dot is a rest. Earth ends on Ada's motif.

| Bed       | Steps    | Notes                           |
| --------- | -------- | ------------------------------- |
| Sunflower | 1 to 8   | G4, ., B4, D5, ., E5, ., B4     |
| Sunflower | 9 to 16  | A4, ., G4, ., D5, ., ., A4      |
| Sunflower | 17 to 24 | ., B4, ., G4, E4, ., G4, .      |
| Sunflower | 25 to 32 | A4, ., D5, B4, ., ., A4, .      |
| Earth     | 1 to 8   | A4, ., C5, ., G4, ., ., E4      |
| Earth     | 9 to 16  | ., G4, ., B4, ., ., G4, .       |
| Earth     | 17 to 24 | F4, ., A4, ., C5, ., ., A4      |
| Earth     | 25 to 32 | G4, ., C5, ., D5, ., E5, .      |
| Whirlpool | 1 to 8   | D5, ., A4, C5, ., F4, ., .      |
| Whirlpool | 9 to 16  | E4, ., G4, C5, ., ., G4, .      |
| Whirlpool | 17 to 24 | B4, ., D5, G4, ., ., E4, .      |
| Whirlpool | 25 to 32 | C5, ., A4, E4, ., G4, ., .      |
| Needle    | 1 to 8   | C#5, F#4, ., A4, C#5, F#4, ., . |
| Needle    | 9 to 16  | D5, F#4, ., A4, C#5, ., A4, .   |
| Needle    | 17 to 24 | E5, A4, ., B4, C#5, A4, ., .    |
| Needle    | 25 to 32 | B4, E4, ., G#4, B4, ., ., .     |
| Andromeda | 1 to 8   | D4, F#4, A4, ., E5, ., ., .     |
| Andromeda | 9 to 16  | B4, ., A4, F#4, ., D4, ., .     |
| Andromeda | 17 to 24 | E4, G#4, B4, ., E5, ., F#5, .   |
| Andromeda | 25 to 32 | C#5, ., A4, ., E4, ., ., .      |
| Cartwheel | 1 to 8   | A4, ., ., E4, G4, ., A4, .      |
| Cartwheel | 9 to 16  | ., F#4, ., D4, ., ., F#4, .     |
| Cartwheel | 17 to 24 | A4, ., C5, ., B4, G4, ., .      |
| Cartwheel | 25 to 32 | E4, ., G4, ., B4, ., ., .       |
| Phantom   | 1 to 8   | G#4, ., ., ., E4, ., ., .       |
| Phantom   | 9 to 16  | ., ., ., ., C#5, ., ., .        |
| Phantom   | 17 to 24 | G#4, ., ., ., A4, ., ., .       |
| Phantom   | 25 to 32 | F#4, ., ., D4, ., ., ., .       |
| Phantom   | 33 to 40 | E4, ., ., C#4, ., ., ., .       |

From its second loop, a bed drops each melody note with a 25% chance, so the
loop does not repeat exactly. Startup drops its answer as a whole.

## Encounter layer

A fast orchestra: bowed strings, horns and timpani in a hall. It has no clicks,
shakers or other noise percussion, and no note starts faster than 12 ms.

It runs at 152 beats a minute in 4/4. A bar has 16 steps of 98.7 ms (15 / 152 s)
and the loop has 8 bars, 12.63 s. Notes below are Sunflower's.

### Orchestra

| Part           | Plays                                               | Steps           | Voice   | Low-pass | Attack | Hold                        | Release |
| -------------- | --------------------------------------------------- | --------------- | ------- | -------- | ------ | --------------------------- | ------- |
| Chord          | The bar's three chord notes                         | 1               | Strings | 1200 Hz  | 180 ms | The bar less 120 ms         | 350 ms  |
| Low strings    | The bar's root                                      | Every odd step  | Strings | 850 Hz   | 22 ms  | 148 ms                      | 70 ms   |
| Racing strings | The bar's run, one note a step, four times          | Every step      | Strings | 1700 Hz  | 22 ms  | 79 ms                       | 60 ms   |
| Horns          | The horn call                                       | As listed       | Horn    | 650 Hz   | 45 ms  | The note's steps less 50 ms | 160 ms  |
| Timpani        | The root an octave down                             | 1, 7, 9, 13, 15 | Timpani | None     | 12 ms  | None                        | None    |
| High strings   | The third chord note an octave up, boss fights only | 1               | Strings | 2300 Hz  | 500 ms | The bar less 200 ms         | 300 ms  |

Hold runs from the note's start to its release and includes the attack.

| Part           | Encounter gain                          | Boss gain                                        |
| -------------- | --------------------------------------- | ------------------------------------------------ |
| Chord          | 0.00068 a note                          | Same                                             |
| Low strings    | 0.00354 accented, 0.00204 otherwise     | Same                                             |
| Racing strings | 0.00163 accented, 0.00094 otherwise     | Same                                             |
| Horns          | 0.00199                                 | Same, with the same call an octave up at 0.00100 |
| Timpani        | 0.00314 times 1, 0.65, 0.8, 0.6 and 0.6 | 0.00393 times the same, and step 11 at 0.5       |
| High strings   | None                                    | 0.00084                                          |

Steps 1, 4, 7, 11 and 13 are accented.

### Orchestra voices

- **Strings:** three sawtooths at -8, 0 and 8 cents, each at 0.314 of the gain
  with its own random phase, through the low-pass. Attack and release are raised
  cosines. Chord and High strings add a vibrato of 3.8 cents at 5.1 Hz that
  fades in from 300 ms to 1.3 s.
- **Horn:** a sawtooth at 0.565 of the gain and another 3.5 cents sharp at 0.377,
  both through the low-pass, plus an unfiltered sine at 0.35. Attack and release
  are raised cosines. The level swells from 0.75 to 1 at half the hold and back.
- **Timpani:** four sines, with a straight 12 ms attack. They start 1.2% sharp and
  settle within 50 ms. A 200 ms fade ends them at 1.6 s. A root below 60 Hz, after
  the galaxy's move, plays an octave higher.

| Timpani partial | Multiple of the pitch | Share of the gain | Decay time constant |
| --------------- | --------------------- | ----------------- | ------------------- |
| 1               | 1                     | 1                 | 500 ms              |
| 2               | 1.5                   | 0.5               | 320 ms              |
| 3               | 1.99                  | 0.3               | 220 ms              |
| 4               | 2.44                  | 0.12              | 120 ms              |

- **Hall:** the whole layer also plays through a reverb at 0.35 beside the dry
  sound. Its impulse is 1.5 s of noise through a 2600 Hz low-pass, with a straight
  12 ms attack and a 280 ms decay time constant, scaled so its squared samples
  sum to 1 at 44.1 kHz. A convolver must not normalize it again. The noise is the
  same on every load, because another run of noise moves single bars by up to
  5 dB. At 24016 Hz it comes from `seed = (seed * 1664525 + 1013904223) mod 2^32`,
  starting at 165003, each sample being the new seed / 2^31 - 1.
- Low-pass filters are second order with a Q of 0.707.

### Orchestra score

| Bar | Chord        | Root | Run              |
| --- | ------------ | ---- | ---------------- |
| 1   | E3, G3, B3   | E3   | E4, G4, B4, G4   |
| 2   | E3, G3, B3   | E3   | E4, G4, B4, G4   |
| 3   | C3, G3, E4   | C3   | E4, G4, C5, G4   |
| 4   | D3, A3, F#4  | D3   | F#4, A4, D5, A4  |
| 5   | E3, B3, G4   | E3   | E4, G4, B4, G4   |
| 6   | G3, B3, D4   | G3   | D4, G4, B4, G4   |
| 7   | A3, C4, E4   | A3   | E4, A4, C5, A4   |
| 8   | B2, F#3, D#4 | B2   | F#4, B4, D#5, B4 |

Each horn note gives its first step and its length in steps.

| Bar | Horn call                                                  |
| --- | ---------------------------------------------------------- |
| 1   | E3 at 1 for 3; E3 at 4 for 3; G3 at 7 for 2; B3 at 9 for 8 |
| 2   | B3 at 9 for 2; A3 at 11 for 2; G3 at 13 for 4              |
| 3   | E3 at 1 for 6; G3 at 7 for 2; C4 at 9 for 8                |
| 4   | A3 at 1 for 6; F#3 at 7 for 2; D3 at 9 for 8               |
| 5   | E3 at 1 for 3; G3 at 4 for 3; B3 at 7 for 2; E4 at 9 for 8 |
| 6   | D4 at 1 for 6; B3 at 7 for 2; G3 at 9 for 8                |
| 7   | A3 at 1 for 3; C4 at 4 for 3; E4 at 7 for 10               |
| 8   | D#4 at 1 for 8; B3 at 9 for 4; F#3 at 13 for 4             |

Every part moves by these semitones to fit the galaxy's bed. Sunflower does not
move.

| Galaxy    | Semitones |
| --------- | --------- |
| Whirlpool | -2        |
| Needle    | +2        |
| Andromeda | +7        |
| Cartwheel | +5        |
| Phantom   | -3        |

## Switching

| Change                              | Behaviour                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Danger begins (`inDanger`)          | The layer starts on bar 1 at once and fades in over 600 ms. The bed eases to 0.2                                         |
| Danger ends                         | Hold 3 s, then fade the layer out over 6 s while the bed returns to full                                                 |
| Danger returns while fading         | Fade up from the current level without restarting the pattern                                                            |
| A galaxy boss fight is active       | Use the boss parts until the boss is defeated, changing at the start of a bar. Remaining danger uses the encounter parts |
| Place changes                       | Cross-fade the beds over 2 s. The layer fades out over 1 s                                                               |
| Card, dialogue or map covers flight | Ease all music to 0.6 over 300 ms and return over 600 ms                                                                 |
| Critical shield cue                 | Ease all music to 0.5 for the cue, then return over 600 ms                                                               |
| Page hidden                         | Stop music. Resume the same bed with a 1 s fade when shown                                                               |
| Music turned off                    | Fade out over 200 ms and schedule nothing. Turning it on fades the bed in over 1 s                                       |

- Music opens with the first gesture that unlocks audio, so the title can
  start silent.
- Music has its own output, apart from the cue outputs. It never delays,
  drops or takes the repeat limit of a cue.
- Encounter state only reads danger. It changes no rule or save.
- Schedule a bed's notes at most 1 s ahead and release every node when it ends.
- The layer plays from loops rendered in advance for each galaxy: the encounter
  loop, and one with only what a boss fight adds, which plays over it. Each
  loop's start carries the hall and releases left over from its end. Until
  the encounter loop is ready, danger leaves the bed as it is.

## Setting

**Music** is a [Settings](layout.md#settings-card) switch with On and Off,
saved on the device and on by default. It is independent of Sound effects.
It uses the `icon-music` [row icon](settings-icons.md).
