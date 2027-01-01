# UI assets

Source: Chibi, repository `andornaut/chibis-way-home`, commit
`55ecc2eedd3761fc2c7c9a91fd63f56f0202ef03` for fonts and palette, and commit
`04720cc115c6db655e4b25a9cfa6630e54ce10c7` for the control sheets. Fonts and palette
match their commit's tracked bytes.
[Controls](controls.md) defines how the sheets are used.

## Consumer contract

Serve these outputs under `/art/ui/`. Paths in the nested `manifest.json` resolve
against `/art/ui/`, not `/art/`. It lists, sorted by key:

| Keys                                                                                                                                    | Source                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `font-body`, `ui-button`, `ui-button-primary`, `ui-button-project`, `ui-button-story`, `ui-button-tile`, `ui-focus`, `ui-settings-card` | This page                                                 |
| `ui-pause`                                                                                                                              | [Pause sheet](#pause-sheet)                               |
| `icon-settings-nav`                                                                                                                     | [Settings navigation icon](settings-icon.md)              |
| `icon-settings-nav-24`                                                                                                                  | [24px gear](settings-icon.md#24px-gear)                   |
| `icon-achievements`                                                                                                                     | [Achievements navigation icon](achievements-icon.md)      |
| `icon-shop-weapon-upgrade`                                                                                                              | [Shop raster references](shop-icons.md#raster-references) |
| `icon-rock`, `icon-rock-24`, `icon-rock-32`, `rock-closeup`                                                                             | [The rock](rock.md#sheets)                                |
| `icon-holodisk-24`                                                                                                                      | [The holodisk](holodisk.md#item-icon)                     |
| `ui-move-hint`, `ui-move-knob`                                                                                                          | [Touch joystick sheets](touch-joystick.md)                |

Every other icon is an SVG under `/art/ui/icons/`, outside `sprites`: the
[Settings and Install Steps icons](settings-icons.md), the
[Shop, Jobs and Projects icons](shop-icons.md), `icon-stardust-20`
([Stardust](stardust.md#ui-icon)), and `icon-holodisk` and `icon-holodisk-20`.

Boot-required SVG controls are listed in the manifest's top-level `icons`
array, between `fonts` and `sprites`, as `{ "key", "svg" }` entries whose `svg`
is `icons/<key>.svg` under `/art/ui/`. Boot waits for each to decode, and a
failure shows Loading failed with Retry, as for a sprite. The list holds
`ui-close`, `ui-no-entry`, `ui-switch-off`, `ui-switch-off-disabled`, `ui-switch-on` and
`ui-switch-on-disabled`; add each later SVG control there.

Sprite JSON data and palette schema match Chibi's, except the five button sheets'
slice, which [the recolour](#dark-lavender-recolour) shortens to the 2 px lip. JSON
whitespace is normalized.

| Sprite            | Sheet | Frame | Tags (inclusive indices)        | Nine-slice margins |
| ----------------- | ----- | ----- | ------------------------------- | ------------------ |
| ui-button         | 48x28 | 16x28 | normal 0, pressed 1, disabled 2 | 2/4/2/4 (l/t/r/b)  |
| ui-button-primary | 48x28 | 16x28 | normal 0, pressed 1, disabled 2 | 2/4/2/4 (l/t/r/b)  |
| ui-button-project | 48x28 | 16x28 | normal 0, pressed 1, disabled 2 | 2/4/2/4 (l/t/r/b)  |
| ui-button-story   | 48x28 | 16x28 | normal 0, pressed 1, disabled 2 | 2/4/2/4 (l/t/r/b)  |
| ui-button-tile    | 48x28 | 16x28 | normal 0, pressed 1, disabled 2 | 2/4/2/4 (l/t/r/b)  |
| ui-settings-card  | 16x16 | 16x16 | rest 0                          | 2 on each side     |
| ui-focus          | 16x16 | 16x16 | rest 0                          | 4 on each side     |

All frames last 100 ms, are unrotated and untrimmed, and retain Aseprite
json-hash frame names and forward tags. Card slice centre is (2,2,12,12);
focus slice centre is (4,4,8,8), both within (0,0,16,16) bounds. Button slice
centre is (2,4,12,20) within (0,0,16,28).

The body bitmap is published but no surface draws it.
The imported BMFont descriptors and title bitmap are preserved in
`art/sources/fonts/chibi-bitmap/`.
For DOM text, use family AdaUI with weight 400 from
`/art/ui/fonts/adaui/AdaUI-Regular.woff2` and weight 700 from
`/art/ui/fonts/adaui/AdaUI-Bold.woff2`, served as `font/woff2`. They are Liberation Sans
Regular and Bold subset to the UI glyph set below and renamed, retaining those glyphs'
outlines, hinting, metrics and kerning. `OFL.txt` ships beside them.
The TTF files are source assets only.

`node art/tools/ui-fonts.ts --strings <ui-strings.json> [output-directory]`
regenerates both WOFF2 files from the preserved TTFs with `subsetWoff2` from
`@andornaut/art-kit/build/woff2` and its optional producer peers
`harfbuzzjs@1.6.4` and `wawoff2@2.0.1`, both development dependencies. The
game needs neither at runtime. Inputs are
`art/sources/fonts/liberation/LiberationSans-{Regular,Bold}.ttf`; only WOFF2 outputs
are written, as `AdaUI-{Regular,Bold}.woff2`. Omit the output directory to write under
`public/art/ui/fonts/adaui/`. Output is deterministic.

### UI glyph set

Each font keeps exactly the characters of the UI strings plus a safety set:

- UI strings: the build's export of every string set in the UI fonts,
  the `--strings` file, shaped `{ "strings": [{ "source", "text" }] }`.
- Safety set: printable ASCII (U+0020 to U+007E) and U+00A0, covering digits, signs and
  separators of numbers, percents, prices, counts, versions and the build label.

`subsetWoff2` fails the run on any character the TTF does not map, naming it. HarfBuzz
keeps the glyphs those characters reach through composites and default GSUB features,
their outlines, advances, vertical metrics, hinting and GPOS kerning, and the Windows name
records (copyright, licence and licence URL included). It drops the legacy `kern` table and
the Mac name records, which browsers do not read when GPOS and Windows records exist.
`node tools/ui-strings.ts <output.json>` writes that export from every string literal and
template text in shipped `src/` TypeScript, the game-kit modules and JSON it imports, quoted
strings in `src/` CSS, `pages/play/index.html` and the keys and values of every
`public/art/**/*.json` file. It omits U+2713, which is set in generic sans-serif. The test
gate reads the same strings and fails when a shipped subset does not map one of their
characters.

A new character in a UI string needs a producer run before it ships.

### Names

The OFL reserves the font names Liberation (Red Hat) and Arimo, Tinos and Cousine
(Google). A subset is a Modified Version, so its primary font name must not use them.
`subsetWoff2`'s `names` option renames each subset and fails the run if a replaced name
still contains a reserved name:

| Name ID | Regular                      | Bold                      |
| ------- | ---------------------------- | ------------------------- |
| 1       | `AdaUI`                      | `AdaUI`                   |
| 3       | `AdaUI Regular 2.1.5 subset` | `AdaUI Bold 2.1.5 subset` |
| 4       | `AdaUI Regular`              | `AdaUI Bold`              |
| 6       | `AdaUI-Regular`              | `AdaUI-Bold`              |

Subfamily (2), version (5, `Version 2.1.5`), copyright (0), trademark notice (7),
designer and description records (8 to 12) and licence (13, 14) are unchanged.

## Dark lavender recolour

`art/tools/controls.ts` reads Chibi's sheets from a checkout of the control-sheet
commit and writes Ada's sheets with art-kit's `writeSpriteSheet`, which reproduces
Chibi's PNG and JSON bytes exactly when no colour changes. The colours below
change; alpha, frames and tags are identical. The five button sheets also
change geometry and slice:

- Lip: 2 rows instead of Chibi's 4, matching the 2 row top edge (a face row
  and the 1 px highlight line), so the face between them centres on the frame.
- Normal: the 2 px top edge, the face from row 2 to 26 (the last full face row
  repeated over Chibi's top 2 lip rows), the 2 row lip.
- Pressed: 2 clear rows, the 2 px top edge, then the face from row 4 down to
  the frame bottom, covering the lip (the last face row repeated over Chibi's
  2 clear bottom rows).
- Disabled: flat over the full 28, unchanged.
- Corners: rows below Chibi's slice centre are squared before the lip is
  shortened.
- Slice: centre (2,4,12,20), margins 2/4/2/4, the bottom margin the 2 px lip
  plus the same 2 face rows as the top.

Their JSON data differs from Chibi's only in that slice centre, and in the sheet
name for the two sheets drawn from another source sheet. Rebuild with
`node art/tools/controls.ts <chibis-way-home>/public/art/sprites`, then run
Prettier on the written JSON.

| Sheet               | Source colour | Ada colour | Role                    |
| ------------------- | ------------- | ---------- | ----------------------- |
| `ui-settings-card`  | `#c0cbdc`     | `#3b3850`  | Face                    |
| `ui-settings-card`  | `#8b9bb4`     | `#2f2d3d`  | Lower-right shade       |
| `ui-settings-card`  | `#ffffff`     | `#6b6685`  | Upper-left rim          |
| `ui-button`         | `#8b9bb4`     | `#9690b4`  | Face                    |
| `ui-button`         | `#5a6988`     | `#5f5980`  | Lip and edge            |
| `ui-button`         | `#c0cbdc`     | per frame  | See the per-frame table |
| `ui-button-primary` | `#3a4466`     | `#bfa06f`  | Face                    |
| `ui-button-primary` | `#262b44`     | `#8a7148`  | Lip                     |
| `ui-button-primary` | `#5a6988`     | `#d2b886`  | Top highlight           |
| `ui-button-primary` | `#c0cbdc`     | `#2f2d3d`  | Disabled face           |
| `ui-button-story`   | `#3a4466`     | `#65c9bf`  | Face                    |
| `ui-button-story`   | `#262b44`     | `#1d9793`  | Lip                     |
| `ui-button-story`   | `#5a6988`     | `#75e2d7`  | Top highlight           |
| `ui-button-story`   | `#c0cbdc`     | `#2f2d3d`  | Disabled face           |
| `ui-button-project` | `#3a4466`     | `#fa90a6`  | Face                    |
| `ui-button-project` | `#262b44`     | `#c1617c`  | Lip                     |
| `ui-button-project` | `#5a6988`     | `#ffa9be`  | Top highlight           |
| `ui-button-project` | `#c0cbdc`     | `#2f2d3d`  | Disabled face           |
| `ui-button-tile`    | `#8b9bb4`     | `#46425e`  | Shop row face           |
| `ui-button-tile`    | `#5a6988`     | `#2f2d3d`  | Lip and edge            |
| `ui-button-tile`    | `#c0cbdc`     | per frame  | See the per-frame table |
| `ui-focus`          | `#fee761`     | `#ead4aa`  | Ring band               |

The close X and the switch are SVGs in `public/art/ui/icons/`, written by
`art/tools/control-glyphs-svg.ts` ([Close X](controls.md#close-x),
[Switch](controls.md#switch)). The Local Map uses the shared Close X at the
safe top-right. It and the footer button run the same dismissal.

Chibi's `ui-button` uses `#c0cbdc` for both the enabled top highlight and the
disabled face, so that colour maps per frame in both sheets drawn from it. The
tile's highlight is one step above its face, the secondary button's Oklab step
from `#9690b4` to `#aaa4c6` applied to `#46425e`:

| Sheet            | Frames (tags)         | Source colour | Ada colour | Role          |
| ---------------- | --------------------- | ------------- | ---------- | ------------- |
| `ui-button`      | 0-1 (normal, pressed) | `#c0cbdc`     | `#aaa4c6`  | Top highlight |
| `ui-button`      | 2 (disabled)          | `#c0cbdc`     | `#2f2d3d`  | Disabled face |
| `ui-button-tile` | 0-1 (normal, pressed) | `#c0cbdc`     | `#58546e`  | Top highlight |
| `ui-button-tile` | 2 (disabled)          | `#c0cbdc`     | `#2f2d3d`  | Disabled face |

`ui-button-primary` has a separate highlight colour; its `#c0cbdc` appears only
in the disabled frame. `ui-button-story` is drawn from Chibi's
`ui-button-primary`; its lip and highlight are the primary's Oklab steps from
its face ([Story face](controls.md#story-face)). `ui-button-project` is drawn the
same way ([Project face](controls.md#project-face)). `ui-button-tile` is drawn from
Chibi's `ui-button`. It
is the [shop](shop.md) item row. Ink `#181425` and white `#ffffff` stay unchanged except
where listed. The card icons are in [Settings row icons](settings-icons.md).

| PNG                   | Source SHA-256                                                     | Destination SHA-256                                                |
| --------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| ui-button.png         | `4a682b1bbd3031940b8edd1ee5456a89c1caacd673235e5661a48bae861cfa79` | `e8f2d5ec58049fed85031111ae9c10d30e3afb8148226696760f1de2d3dd65c6` |
| ui-button-primary.png | `6e43d89b48641b1f25d1b0da9d29726d630ba1a741f65dc51945bf4a385837a0` | `db0a13e4df00be07232b42ff4c4c4a3376b4d16b4aa090721a6c3d71171b88e0` |
| ui-button-story.png   | `6e43d89b48641b1f25d1b0da9d29726d630ba1a741f65dc51945bf4a385837a0` | `0a3983c4324520433593a2cf1914cd9696ac73c69a3fb72e031eab0a762886f9` |
| ui-button-project.png | `6e43d89b48641b1f25d1b0da9d29726d630ba1a741f65dc51945bf4a385837a0` | `82f8cb91508553ce8b0dad714e8978f95bc0cf9213497ac6371f46d7d121cef2` |
| ui-button-tile.png    | `4a682b1bbd3031940b8edd1ee5456a89c1caacd673235e5661a48bae861cfa79` | `53f8fd1418e4f6a98a870c1d41f252e466d9b9dc6d6b757a600f9a3b34aaf110` |
| ui-settings-card.png  | `ef8c2722fab1aae15b042f8dd564b3831a8c1cc68c1a3882ed5dd4ccb70f040a` | `56d449aa9ca155a2556b1ff54f54fb1af2edd939962dfb7c2c7420417b62ef23` |
| ui-focus.png          | `890594014cd3c7bd2b5b43a726cc0d816ff1614362a3c6cbfa1f97f9bdf95af9` | `e85a9738efcd6382709051e6cd9b32960af7e0fd6732029e7032866b2f225ad6` |

| JSON                   | Source SHA-256                                                     | Formatted destination SHA-256                                      |
| ---------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| ui-button.json         | `9e1f2de00f2d281852399f93e82eabdbf0b4310de6114d71d1d5d7e2120a8edd` | `7fb970ee0a1f7f9fc67a0d139d46ed3290140b962abc6bb48197c6d8d50195af` |
| ui-button-primary.json | `88f3e07931a03dae1ba10b434bcd2e19d85e64cfffc29f73c612eae709558cbb` | `a1405b40262f4d500042ff2b334284519bec3c20cb8d398b8bb7313963614473` |
| ui-button-story.json   | `88f3e07931a03dae1ba10b434bcd2e19d85e64cfffc29f73c612eae709558cbb` | `d95e79fef88b8402b656c75f82687c01753dd6ec42a85466a88ca8505e09409e` |
| ui-button-project.json | `88f3e07931a03dae1ba10b434bcd2e19d85e64cfffc29f73c612eae709558cbb` | `e3f777d7504b642ddfcca428bdcb4f8c49401a93c80c4df5d3ec978ef07cd49f` |
| ui-button-tile.json    | `9e1f2de00f2d281852399f93e82eabdbf0b4310de6114d71d1d5d7e2120a8edd` | `41d218761d8c4723a68a69c815badd2a5269f4b3dba08c10f28cd48e9c544b22` |

## Pause sheet

`ui-pause` is Chibi's pause button sheet, with PNG bytes and JSON data unchanged. Its
navy, cream and ink already match Ada's HUD buttons. Ada draws the button from the
[pause SVGs](controls.md#pause); the sheet supplies its tags and frame timing.

| Item             | Value                                                              |
| ---------------- | ------------------------------------------------------------------ |
| Commit           | `9fb52cec066eba6801912e66c9e37b549d864647`                         |
| PNG SHA-256      | `dffc046021eda682de667121948a69d39c24ae30dd6f41373db35f3d123eb46c` |
| Source JSON      | `054c38c2cbfa6662c2fc94aa8b01ca431a206c9dcf6bbb6686fa4687452c2469` |
| Destination JSON | `78a3dd1952a8466f104ffd0a932f7218bb51c28d4133eb44bfd7fdb9dd96406c` |

## Licensing

`fonts/adaui/OFL.txt` preserves the SIL OFL 1.1 and Google/Red Hat
copyright notices. No separate font copyright file is present. Chibi's source
tree contains no project LICENSE file. Project sprites are
reused with the project owner's authorization.
Original TTF bytes are preserved in `art/sources/fonts/liberation/`; their
checksums below use the upstream paths. The public `fonts/adaui/OFL.txt` is
byte-identical to the upstream `fonts/liberation/OFL.txt` row.

## SHA-256 provenance

Paths below are relative to source `public/art/` and destination
`public/art/ui/`. The table records source checksums.
Font PNG, FNT, TTF, OFL and palette files are byte-identical; sprite PNGs are the
recolours above and sprite JSON data is unchanged with normalized formatting, apart from
the button slices. The manifest hash pins the
full source input. The control-sheet commit has the same manifest, sprite PNG and
sprite JSON bytes.

| Path                                        | SHA-256                                                            |
| ------------------------------------------- | ------------------------------------------------------------------ |
| fonts/font-body.png                         | `8dc6ca532160a47fd9d217bbe0497d5754b1b22d3d31c258162f37d9ebcf98a0` |
| fonts/font-body.fnt                         | `c1104d54651383c8b49628a85d1d6e09098e743401c38d93fc2e4abbabb805d4` |
| fonts/font-title.png                        | `facca5dc6d72d74733affc5f26e1efe60169051bd9118f3b41b1d6ec0f98a160` |
| fonts/font-title.fnt                        | `4c7461475e59e92104b4448e8c57683a9ee9bf3af29a5c5be6c352ecb87b339e` |
| fonts/liberation/LiberationSans-Regular.ttf | `4659bc0c58c5028dd488ec928d41d9265db43d9b669fc14ca8b0832daca7b144` |
| fonts/liberation/LiberationSans-Bold.ttf    | `3973aa5054fb467dd5627245d3dc82e37bf16fe075756156a570455871351582` |
| fonts/liberation/OFL.txt                    | `6a7cb0ddb78fd8ab7d6991261b9686d649556ac4c74a50ebed14837ed0943fdd` |
| sprites/ui-settings-card.png                | `ef8c2722fab1aae15b042f8dd564b3831a8c1cc68c1a3882ed5dd4ccb70f040a` |
| sprites/ui-settings-card.json               | `ef21eecc9941e48665b7bbb7a3c0c612e61b52b44e8238e7685eda0a49ff9576` |
| sprites/ui-focus.png                        | `890594014cd3c7bd2b5b43a726cc0d816ff1614362a3c6cbfa1f97f9bdf95af9` |
| sprites/ui-focus.json                       | `1ab8a4c81c35ab038530df74ae6be1f696a5dd766f4688f22dc6411ae521390c` |
| palette.json                                | `083925bef07449205f067a6826adab748fa8e3d33658d111d6259f77292c9928` |
| manifest.json                               | `17f5bb498704ebba47b3faf5f7e71cbe343b91a95f4e21ba4f7522a1c2fe2ebd` |

## Formatted destination metadata SHA-256

| Path                          | SHA-256                                                            |
| ----------------------------- | ------------------------------------------------------------------ |
| sprites/ui-focus.json         | `7834056c978e42e737ff6949ca6a694e0e9d76c56852bcac84c75a8b24547f89` |
| sprites/ui-settings-card.json | `b69c50ac204b47a975ba378ddce7aa803e33f92ca86698d20fe12a6ac0b2cd01` |
