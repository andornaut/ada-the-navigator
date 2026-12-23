# Music

Each place has one quiet ambient bed. An encounter fades a tension layer in
over the bed instead of changing track. Music is synthesized at runtime
with Web Audio, like the [sound cues](flight-sound.md), and ships no files.

Startup, Earth and each galaxy have their own bed. Every galaxy has the
encounter and boss layers; Startup and Earth have neither.

## Voices

Gains are linear peaks at the output, on the same scale as the sound cues.
A pitch is a note name in equal temperament with A4 at 440 Hz. `#` raises it a
semitone.

| Voice      | Wave                               | Attack  | Decay                                       | Low-pass |
| ---------- | ---------------------------------- | ------- | ------------------------------------------- | -------- |
| Pad        | Two triangles, 4 cents either side | 3 s     | Holds the chord, then a 3 s fade            | Per bed  |
| Melody     | Sine                               | Per bed | Exponential to 0.001 over the bed's release | None     |
| Ostinato   | Triangle, plus its octave          | 8 ms    | Exponential to 0.001 over 260 ms            | 1800 Hz  |
| Drum       | Sine, 170 to 72 Hz over 120 ms     | 8 ms    | Exponential over 200 ms                     | None     |
| Drum click | Noise, bandpass 850 Hz             | 4 ms    | Exponential over 45 ms                      | None     |
| Shaker     | Noise, bandpass 4200 Hz            | 4 ms    | Exponential over 50 ms                      | None     |
| Stab       | Triangle pair, B3 and E4           | 10 ms   | Exponential to 0.001 over 500 ms            | 1600 Hz  |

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

The layer runs at 96 beats a minute in steps of 312.5 ms, so four steps fill
one melody step in every galaxy. Gains below already include the layer's level.

| Part       | Steps in each 16                      | Encounter             | Boss                |
| ---------- | ------------------------------------- | --------------------- | ------------------- |
| Ostinato   | E3, E3, G3, E3, A3, E3, G3, D3, twice | 0.0098, octave 0.0072 | Same                |
| Drum       | 1, 5, 9, 13                           | 0.0128                | Adds steps 7 and 15 |
| Drum click | With each drum                        | 0.0165                | Same                |
| Shaker     | 2, 4, 6, 8, 10, 12, 14, 16            | 0.0063                | Every step          |
| Stab       | 1, 4, 7, 11                           | None                  | 0.0063 a note       |

Ostinato notes outside steps 1, 5, 9 and 13 play at 0.73 of the gain.

The Ostinato and Stab notes above are Sunflower's. The other galaxies move
both by these semitones to fit their beds:

| Galaxy    | Semitones |
| --------- | --------- |
| Whirlpool | -2        |
| Needle    | +2        |
| Andromeda | +7        |
| Cartwheel | +5        |
| Phantom   | -3        |

## Switching

| Change                              | Behaviour                                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Danger begins (`inDanger`)          | The layer starts on step 1 and fades in over 1 s. The bed eases to 0.8                                       |
| Danger ends                         | Hold 3 s, then fade the layer out over 6 s while the bed returns to full                                     |
| Danger returns while fading         | Fade up from the current level without restarting the pattern                                                |
| A galaxy boss fight is active       | Use the boss parts until the boss is defeated, changing at step 1. Remaining danger uses the encounter parts |
| Place changes                       | Cross-fade the beds over 2 s. The layer fades out over 1 s                                                   |
| Card, dialogue or map covers flight | Ease all music to 0.6 over 300 ms and return over 600 ms                                                     |
| Critical shield cue                 | Ease all music to 0.5 for the cue, then return over 600 ms                                                   |
| Page hidden                         | Stop music. Resume the same bed with a 1 s fade when shown                                                   |
| Music turned off                    | Fade out over 200 ms and schedule nothing. Turning it on fades the bed in over 1 s                           |

- Music opens with the first gesture that unlocks audio, so the title can
  start silent.
- Music has its own output, apart from the cue outputs. It never delays,
  drops or takes the repeat limit of a cue.
- Encounter state only reads danger. It changes no rule or save.
- Schedule notes at most 1 s ahead and release every node when it ends.

## Setting

**Music** is a [Settings](layout.md#settings-card) switch with On and Off,
saved on the device and on by default. It is independent of Sound effects.
It uses the `icon-music` [row icon](settings-icons.md).
