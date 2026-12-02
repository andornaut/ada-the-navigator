# Ada flight keyline mock

The mock draws one transparent outlined image for each flight pose and uses it as the foreground on all six galaxy fields. It keeps the existing 96 px source frame, 42 logical px display, Classic hull paint, plume shapes and attachments. Both directions use the current standard outer and core colour ramps from their respective jet files, for all three Engine levels. Keep the selected paint and Engine level as inputs. The galaxy supplies the background only.

Remove the separate `halo` layer from the flight recipe. Its wider, longer coloured envelope is replaced by the hull-width keyline. The outer and core polygons, speed curves, mouth anchors and forward masks are identical to those in the source files. In particular, keep the existing retro roots, which are derived using the authored attachment widths. Removing the halo from the draw list must leave that input to root placement intact.

## Composition

1. Draw the existing hull and jets into one transparent foreground at the normal display size and pivot. Forward outer and core plumes draw above the hull, then restore the nearer hull through the authored masks. Retro plumes draw behind the hull. The speed-zero frame uses the hull silhouette alone.
2. Threshold the composed foreground alpha at 0.5. Grow that silhouette by 0.5 logical px on each axis with a filled square kernel. Paint the grown mask in `#181425`, the current Ada hull keyline ink, then composite the colour foreground over it. Use a filled expansion so narrow tips get continuous coverage between offsets. The resulting outline follows the exterior of the union with no stroke at a mouth or across any overlap.
3. Composite that same transparent foreground onto the field. Keep existing depth, camera, heading, zoom, paint, Engine level and motion rules.

## Source and runtime boundary

The reference is Art revision `574da1bb5967efd65fe6d83a9362982adf3b7b93`. Canonical main `01e67c564` has byte-identical `ship-materials.json`, `ship-jets.json`, `ship-retro-jets.json` and `ship-model.ts`.

[The review producer](tools/ship-keyline-proof.mjs) uses the existing ship material SVG, plume and occluder functions. It generates candidate forward and reverse jet JSON into the proof directory. The sole data difference is the removal of the named `halo` layer at each Engine level. The published Art files and the runtime are outside this mock.

On canonical main, the flight scene chooses `LIGHT_FIELD.jets.shipLevels` for Ada via `travelJets`, records her hull independently via `keylineSprite`, and handles the jet triangles, optional jet strokes and forward hull restore separately. Making the mock authoritative requires Tech to compose the union in the existing flight rendering path and bypass just Ada's field-specific jet override and independent outlines. See [the flight draw block](../src/game/scene.ts). Leave the shared field configuration in place while the parser requires `jets.shipLevels`. Registry-data retirement would follow the runtime consumer change. This proof covers the flight sprite, with the established title, warp and static art outside its scope.

## Browser proof

Run `node art/tools/ship-keyline-proof.mjs` with a provisioned Playwright Chromium. Set `PLAYWRIGHT_MODULE` to the installed module path when Playwright lives outside the checkout. The optional positional argument selects the output directory, which defaults to `.check-results/ship-keyline`.

The six PNG sheets cover headings 0, 8, 16, 24, 32, 40, 48 and 56 across Sunflower, Whirlpool, Andromeda, Cartwheel, Needle and Phantom. Both forward and retro use Classic, Engine 1 and full strength. Chromium renders each scale independently and resolves a half-device-pixel mask grid into the final crop.

| Browser scale | Crop size in device px | Measured ink extension per axis |
| ------------- | ---------------------- | ------------------------------- |
| 1×            | 56 × 56                | 0.5 device px                   |
| 2×            | 112 × 112              | 1 device px                     |
| 4×            | 224 × 224              | 2 device px                     |

The measurement compares the four extrema of the thresholded browser mask with the four extrema of the painted ink mask. All 48 foreground masks are connected and all six sheets reuse the foreground for matching columns. Across all 288 cells the browser deviates by at most one RGB code value from compositing the shared foreground over each background. `measurements.json` records per-heading crop bounds, painted pixel counts and foreground PNG digests. At 1×, forward heading 40 spans x 16–39 and y 17–41 with 318 covered pixels. Retro heading 24 spans x 10–41 and y 19–36 with 368 covered pixels. Coordinates are inclusive and crop-local.

The proof samples the game palettes as solid backdrops and uses the browser's Canvas 2D rasterizer. Final in-game WebGL rasterization, depth interaction and contrast over live scenery require Tech verification.

## Rear housing and darker flight exhaust

Run the same producer with `--rear-band` for the paired Sunflower and Phantom sheets at headings 24 and 40, at 60% and 100% strength. The default destination is `.check-results/ship-keyline-rear-band`. Full-strength Before crops match the original `797c0eac2` sheets pixel for pixel. The mid-speed Before uses the same recipe.

The forward mock restores the existing visible `engineOpening`, `tailLeft` and `tailRight` material paths over the overlapping parts of the plumes. Apply this in the existing hull-restore pass after the forward plume fill. It adds no distance at the roots. Retro already draws behind the hull and gets the colour change only. The combined silhouette still receives the one exterior keyline. No material, mouth anchor, wing or tail geometry, speed curve, collision, title or warp asset is edited.

The colour proposal below interprets “current outer” as the standard ramp shown in the prior unified mock on both fields. It matches deployed Phantom. The recorded deployed source `f6e961916` and local main `d7f110d77` have identical relevant ship and galaxy data. Both call `travelJets` with the light-field override when `this.light` is true. Sunflower's actual current Engine 1 outer is fixed blue, and its actual core is a darker blue ramp. The proposed common core is therefore lighter than Sunflower's shipped core at the sampled speeds. Copying each shipped outer to its own core would keep a field-specific image.

| Engine 1 reference             | Outer at 60% / 100%   | Core at 60% / 100%    |
| ------------------------------ | --------------------- | --------------------- |
| Shipped Sunflower              | `#1767B3` / `#1767B3` | `#4BAEEC` / `#64CAFF` |
| Shipped Phantom and prior mock | `#93C8EB` / `#B9ECFF` | `#D1E7F9` / `#FFFFFF` |
| Proposed shared                | `#3E5770` / `#4B6477` | `#93C8EB` / `#B9ECFF` |

For both directions copy the standard outer endpoints to the core exactly. Mix 35% of each old outer endpoint with 65% of its former halo colour in sRGB for the new outer endpoint. This uses the existing deep-blue, red and amber anchors. Interpolate the resulting endpoints with the established speed fraction and RGB rounding.

| Engine  | Proposed outer f = 0 → 1 | Proposed core f = 0 → 1 |
| ------- | ------------------------ | ----------------------- |
| 1 blue  | `#2A4465` → `#4B6477`    | `#5B93CC` → `#B9ECFF`   |
| 2 red   | `#732F2F` → `#8A3936`    | `#A62C22` → `#E74B35`   |
| 3 amber | `#795C30` → `#8A7139`    | `#B77D22` → `#E8BA3C`   |

The native forward heading-24 crop gains one housing pixel at 60% and two at full strength. At 4×, heading 40 gains 22 and 30 housing pixels respectively. At 1× the heading-40 count stays at 24 with both treatments. These counts compare the rendered RGB with the same hull rendered alone, within the existing rear material paths, with a tolerance of eight codes per channel. All sampled alpha bounds and nonzero pixel counts match before and after. The sheets show Classic with Engine 1; the producer checks the geometry and exact palette mapping at all three levels.

The colour change belongs to the flight-only jet selection in [GameScene](../src/game/scene.ts), at the `travelJets` call and its light-field override. The proposed separation belongs to the forward `jetOccluderRegions` / `drawOccludedHull` seam. Supply the selected visible rear paths to the existing restore and form the combined alpha mask after that pass. Keep the common palette and the existing 0.5 logical px keyline through the compose. Candidate JSON and measurements are proof outputs. Final WebGL layering and the shared colour choice against the shipped Sunflower override still need review.

## Outboard-root mock

Run the proof producer with `--outboard-roots`. The 42 logical px comparisons render at 1× and 4× on Sunflower and Phantom at 60% and full thrust. Before uses the shipped selected field colours, the original roots and the existing housing restore. The new proof has its own output directory.

For forward flight only, move both roots from local `(±12.25, 17.563, 2.2)` to `(±17.6, 20.2, 1.0)` in ship model units. Negative local Y is forward. Retain the `(0, 1, 0)` exhaust axis and the authored round cross section. The two roots move 5.35 units outboard, 2.637 aft and 1.2 down. There are no heading-specific adjustments.

- Heading 8 is nose-on. The roots project 2.06 logical px inboard of the tips, down from 4.93. Both have equal camera depth.
- Heading 24 faces screen left. The negative-X root is nearer and lower, with camera dot 25.89 versus −23.89 for the positive-X root. The lower root sits 1.10 logical px above its tip and the upper root 1.28 px below its tip. Both are 0.15 px forward of the corresponding tip in screen X. The upper root is slightly farther from its tip than the lower root, and both roots move closer to their tips compared with Before. The screen-right profile mirrors these assignments.
- Heading 40 is tail-on. The blue housing is visible between the two attached jets. Heading 8 hides the rear-facing housing by projection.

At the 1× browser raster, both outer plumes overlap the hull silhouette before ink at every sampled heading and speed. For heading 24 the near and far overlaps are 0.125 and 0.250 logical px² at both strengths. Over 99% of each profile plume remains visible after the hull restore. At heading 8 the hull covers the base by design, leaving about 84% of the mid plume and 92% of the full plume visible in the 4× render. At heading 40 the outer plume stays at least 99.9% visible in that render. The overlap measurements use browser alpha ≥ 0.5 before the outline.

Engine 1 uses fixed `#2585D0` (Classic canopy roof) on the outer and fixed `#64CAFF` (existing light-field core endpoint) on the core for both flight directions. Keep the shipped Engine 2 and Engine 3 colour selections. Use a single combined `#181425` outline grown by 0.25 logical px per axis, down from 0.5 in the preceding mock. Quantization and antialiasing vary the visible width at 1×. There is no separate halo or interior stroke.

After approval, the Art seam is the flight export in `ship.ts` and the root and per-mouth plane passed into `plumeOccluders` in `ship-model.ts`. Project the same local pair for all 64 flight headings and regenerate their occluders from the moved roots and unchanged plume extents. Keep the shared root behavior used by static consumers. In GameScene, `travelJets` supplies the flight layers, `jetOccluderRegions` provides the projected regions and `drawOccludedHull` restores the nearer hull and rear surfaces before the combined keyline pass. The proof changes no published assets, collision, hull, ship paints, reverse anchors, static art, title art or warp art. In-game WebGL remains to be checked by Tech.

## Unified keyline review

[The review producer](tools/ship-keyline-review.mjs) compares the flight sprite and start screen ship as main draws them with the unified keyline proposal. It reads only published Art data and the runtime's Art modules, and writes `flight-1x.png`, `flight-2x.png`, `flight-4x.png`, `start-screen.png`, `index.html`, `measurements.json` and `SHA256SUMS` to `.check-results/unified-keyline-review` or the given directory. Run it with a provisioned Playwright Chromium, as above.

The flight sheets show Classic at Engine 1, headings 0 to 56 in steps of 8, forward at 25, 60 and 100 percent speed and retro at 100 percent, on all six galaxy fields. Each field has three rows:

- Main follows GameScene: the hull keyline grown 0.5 logical px, the forward composition with its 0.25 px plume ink and tail edge, and retro plumes over the dark halo with no plume ink.
- The proposal keeps main's forward composition, tail edge and flight Engine 1 colours, removes the halo, and grows one `#181425` keyline 0.25 logical px round the composed hull and plumes, forward and retro. The same foreground sits on every field.
- The 0.5 px option draws the same union keyline, and tail edge, at main's current hull keyline width.

The start screen sheet shows ship-52 at 280 px on the title field at 1x and 2x: main with the authored Engine 1 ramps and no keyline, the proposal in the flight Engine 1 colours with the flight keyline scaled with the ship (1.67 px), and the option at 3.33 px.

Composition runs on premultiplied samples at four per device px (two for the start screen) and box-filters to device px. Final WebGL rasterization remains a Tech check.
