# UI

The interface is HTML over the Phaser canvas. Cards, buttons, actions and prose come from the
pinned game-kit typed layout tree through a local adapter; action registries, availability,
modal lifecycle and return context stay outside tree data. The Ship inventory and the read-only
completion indicators use shared presentation factories and stylesheet. The 720 by 360 play view stays centred while the canvas fills the available space,
and portrait touch screens turn the page frame to landscape.

Reference: [UI layout tree](ui/ui-layout-tree.md), [ship screen](ui/ship-screen.md),
[completion indicators](ui/completion-indicators.md), [Phone](../../src/README.md#phone).

On framed modals, the visible close X sits 12 logical pixels from the top and right edges.
The same 48-pixel press target handles dismissal.

## Work items

| ID       | Title                                                                           | Link                               |
| -------- | ------------------------------------------------------------------------------- | ---------------------------------- |
| ada-0001 | Centre the game area in iPhone portrait                                         | [ada-0001.md](../work/ada-0001.md) |
| ada-0003 | Hide the parent dim when Settings opens over Pause or Menu                      | [ada-0003.md](../work/ada-0003.md) |
| ada-0004 | Remove the galaxy map close-button layout and align its header and danger panel | [ada-0004.md](../work/ada-0004.md) |
| ada-0023 | Keep the landscape play view in a turned portrait frame                         | [ada-0023.md](../work/ada-0023.md) |
| ada-0026 | Add analog throttle, weapon selection and the icon HUD                          | [ada-0026.md](../work/ada-0026.md) |
| ada-0028 | Add the browser-only cheats modal                                               | [ada-0028.md](../work/ada-0028.md) |
| ada-0031 | Add the Ada website and separate play entry                                     | [ada-0031.md](../work/ada-0031.md) |
| ada-0035 | Draw Chibi's on-screen joysticks with a deflection speed curve                  | [ada-0035.md](../work/ada-0035.md) |
| ada-0036 | Restyle cards and guard back navigation after Chibi                             | [ada-0036.md](../work/ada-0036.md) |
| ada-0040 | Size the DOM UI from the layout module                                          | [ada-0040.md](../work/ada-0040.md) |
| ada-0043 | Play Earth scenes as storybook pages                                            | [ada-0043.md](../work/ada-0043.md) |
| ada-0049 | Show status pills and item notices in the HUD                                   | [ada-0049.md](../work/ada-0049.md) |
| ada-0050 | Add the in-flight conversation box                                              | [ada-0050.md](../work/ada-0050.md) |
| ada-0053 | Replace the Travel list with the full-screen pause map                          | [ada-0053.md](../work/ada-0053.md) |
| ada-0057 | Place the touch sticks and Use disc inside the game area                        | [ada-0057.md](../work/ada-0057.md) |
| ada-0060 | Add achievements and the Achievements card                                      | [ada-0060.md](../work/ada-0060.md) |
| ada-0063 | Merge Shield recharge into Shield levels and show the recharge delay            | [ada-0063.md](../work/ada-0063.md) |
| ada-0064 | Open every launch on a Chibi-style start screen                                 | [ada-0064.md](../work/ada-0064.md) |
| ada-0066 | Show loading on a top-edge bar                                                  | [ada-0066.md](../work/ada-0066.md) |
| ada-0067 | Space and order buttons as in the other games                                   | [ada-0067.md](../work/ada-0067.md) |
| ada-0068 | Lay story pages out as Art's light spread                                       | [ada-0068.md](../work/ada-0068.md) |
| ada-0070 | Mark off-screen enemies, heavies and stations at the edge                       | [ada-0070.md](../work/ada-0070.md) |
| ada-0073 | Select galaxies on the galaxy map                                               | [ada-0073.md](../work/ada-0073.md) |
| ada-0074 | Present the Ship inventory in equal columns                                     | [ada-0074.md](../work/ada-0074.md) |
| ada-0083 | Greet each docking with the station keeper                                      | [ada-0083.md](../work/ada-0083.md) |
| ada-0084 | Apply approved copy reviews to the game's strings                               | [ada-0084.md](../work/ada-0084.md) |
| ada-0086 | Compose the HTML UI through game-kit's typed layout tree                        | [ada-0086.md](../work/ada-0086.md) |
| ada-0087 | Present Use conversations and station views as fullscreen cards                 | [ada-0087.md](../work/ada-0087.md) |
| ada-0089 | Show quest details on the Map and Quests card                                   | [ada-0089.md](../work/ada-0089.md) |
| ada-0091 | Bound local map fog rendering                                                   | [ada-0091.md](../work/ada-0091.md) |
| ada-0093 | Fit modals and Settings to shared width presets                                 | [ada-0093.md](../work/ada-0093.md) |
| ada-0095 | Add weapon, resource and shield detail cards                                    | [ada-0095.md](../work/ada-0095.md) |
| ada-0098 | Expose Pause throughout gameplay with Map permission                            | [ada-0098.md](../work/ada-0098.md) |
| ada-0105 | Lay out the map header and survey outline                                       | [ada-0105.md](../work/ada-0105.md) |
| ada-0106 | Lay out the game across the full viewport                                       | [ada-0106.md](../work/ada-0106.md) |
| ada-0107 | Add desktop mouse and keyboard flight controls                                  | [ada-0107.md](../work/ada-0107.md) |
| ada-0116 | Share completion indicators across achievements and objectives                  | [ada-0116.md](../work/ada-0116.md) |
| ada-0117 | Add the compact Menu                                                            | [ada-0117.md](../work/ada-0117.md) |
| ada-0122 | Replace click actions with the published hold dispatcher                        | [ada-0122.md](../work/ada-0122.md) |
| ada-0125 | Gate game entry on required resources with shared retry                         | [ada-0125.md](../work/ada-0125.md) |
| ada-0127 | Present scan receipts behind dialogue                                           | [ada-0127.md](../work/ada-0127.md) |
| ada-0128 | Place Close and Back footers by return context                                  | [ada-0128.md](../work/ada-0128.md) |
| ada-0132 | Keep covered parents and paint beneath the active modal                         | [ada-0132.md](../work/ada-0132.md) |
| ada-0277 | Read the galaxy map's destination and Earth panel strings from content          | [ada-0277.md](../work/ada-0277.md) |
| ada-0287 | Centre the Quests line disc in its 28 chip slot                                 | [ada-0287.md](../work/ada-0287.md) |
| ada-0309 | Fix scan receipt timing, order and placement                                    | [ada-0309.md](../work/ada-0309.md) |
| ada-0310 | Centre the bands and anchor the shield to the game area                         | [ada-0310.md](../work/ada-0310.md) |
| ada-0300 | Order Pause and Menu by label and show Exit only in a closable installed app    | [ada-0300.md](../work/ada-0300.md) |
| ada-0318 | Measure DOM boxes in the turned frame's own axes                                | [ada-0318.md](../work/ada-0318.md) |
| ada-0321 | Place scan receipts by Art's start and rise rules                               | [ada-0321.md](../work/ada-0321.md) |
| ada-0326 | Show the final ore cost tick when shield recharge stops                         | [ada-0326.md](../work/ada-0326.md) |
| ada-0333 | Inset Ada's touch sticks 80 pixels from the screen sides                        | [ada-0333.md](../work/ada-0333.md) |
| ada-0334 | Complete Map tap and hold routing and verify discrete action coverage           | [ada-0334.md](../work/ada-0334.md) |
| ada-0340 | Use game-styled keyboard focus indicators                                       | [ada-0340.md](../work/ada-0340.md) |
| ada-0341 | Share task categories across lists, maps, and edge markers                      | [ada-0341.md](../work/ada-0341.md) |
| ada-0342 | Render standard game buttons through Game Kit                                   | [ada-0342.md](../work/ada-0342.md) |
| ada-0343 | Move game UI icons to source-driven SVGs                                        | [ada-0343.md](../work/ada-0343.md) |
| ada-0346 | Remove Exit from the Start Menu                                                 | [ada-0346.md](../work/ada-0346.md) |
| ada-0335 | Match Exit chrome to Pause and Menu                                             | [ada-0335.md](../work/ada-0335.md) |
| ada-0336 | Fade notices after discovering points of interest                               | [ada-0336.md](../work/ada-0336.md) |
| ada-0338 | Verify Back, Close, and Resume navigation                                       | [ada-0338.md](../work/ada-0338.md) |
| ada-0350 | Use fill, text or icon cues for button states                                   | [ada-0350.md](../work/ada-0350.md) |
| ada-0352 | Standardize rectangular action button sizing                                    | [ada-0352.md](../work/ada-0352.md) |
| ada-0358 | Fit the Galaxy Map destination button to its label                              | [ada-0358.md](../work/ada-0358.md) |
| ada-0359 | Give Pause two equal columns and an Achievements entry                          | [ada-0359.md](../work/ada-0359.md) |
| ada-0360 | Unify modal header and footer dismissal                                         | [ada-0360.md](../work/ada-0360.md) |
| ada-0513 | Increase the top and right inset of framed modal close icons                    | [ada-0513.md](../work/ada-0513.md) |
| ada-0445 | Use Back from Ship details and review other dismissals                          | [ada-0445.md](../work/ada-0445.md) |
| ada-0446 | Clarify the paint and Holodisks rows in Ship                                    | [ada-0446.md](../work/ada-0446.md) |
| ada-0447 | Match the shared dialogue navigation and choice policy                          | [ada-0447.md](../work/ada-0447.md) |
| ada-0448 | Align Cargo values and give Ship rows more room                                 | [ada-0448.md](../work/ada-0448.md) |
| ada-0361 | Move FPS counter setting into Settings                                          | [ada-0361.md](../work/ada-0361.md) |
| ada-0374 | Keep all Settings preferences across runs and updates                           | [ada-0374.md](../work/ada-0374.md) |
| ada-0377 | Use the shared refusal cue for disabled buttons                                 | [ada-0377.md](../work/ada-0377.md) |
| ada-0390 | Render the UI from shared components with one layout model                      | [ada-0390.md](../work/ada-0390.md) |
| ada-0397 | Give heavies a distinct threat-red edge marker                                  | [ada-0397.md](../work/ada-0397.md) |
| ada-0400 | Use the medium crash dialog and standard recovery buttons                       | [ada-0400.md](../work/ada-0400.md) |
| ada-0401 | Centre scan notices in the top HUD row                                          | [ada-0401.md](../work/ada-0401.md) |
| ada-0402 | Fix flight slowdown when dialogue appears                                       | [ada-0402.md](../work/ada-0402.md) |
| ada-0404 | Charge 50 Stardust for local map travel                                         | [ada-0404.md](../work/ada-0404.md) |
| ada-0406 | Keep the galactic centre visible at maximum zoom-out                            | [ada-0406.md](../work/ada-0406.md) |
| ada-0407 | Shade space outside the playable Local Map                                      | [ada-0407.md](../work/ada-0407.md) |
| ada-0410 | Show the equipped weapon in a short flight notice                               | [ada-0410.md](../work/ada-0410.md) |
| ada-0412 | Place short flight notices above Ada's shield                                   | [ada-0412.md](../work/ada-0412.md) |
| ada-0414 | Use one name badge above each boss bar                                          | [ada-0414.md](../work/ada-0414.md) |
| ada-0418 | Offer travel to every visible Local Map marker                                  | [ada-0418.md](../work/ada-0418.md) |
| ada-0421 | Centre Shop row icon wells and price badges                                     | [ada-0421.md](../work/ada-0421.md) |
| ada-0425 | Match the selected Galaxy Map number outline to its fill                        | [ada-0425.md](../work/ada-0425.md) |
| ada-0427 | Explain refused Use at Needle objectives                                        | [ada-0427.md](../work/ada-0427.md) |
| ada-0428 | Render the approved missing destination and project art                         | [ada-0428.md](../work/ada-0428.md) |
| ada-0430 | Preserve dialogue history and make optional topics replayable                   | [ada-0430.md](../work/ada-0430.md) |
| ada-0436 | Open details from flight markers                                                | [ada-0436.md](../work/ada-0436.md) |
| ada-0450 | Align the homepage structure and list flight and menu controls                  | [ada-0450.md](../work/ada-0450.md) |
| ada-0454 | Put Play first and remove the homepage footer                                   | [ada-0454.md](../work/ada-0454.md) |
| ada-0455 | Remap desktop flight controls                                                   | [ada-0455.md](../work/ada-0455.md) |
| ada-0456 | Centralize keyboard and mouse action bindings                                   | [ada-0456.md](../work/ada-0456.md) |
| ada-0458 | Optically center the Dock glyph in the Use disc                                 | [ada-0458.md](../work/ada-0458.md) |
| ada-0459 | Mark the selected Local Map place with a teal ring                              | [ada-0459.md](../work/ada-0459.md) |
| ada-0461 | Show Galaxy Map selection immediately with a teal ring                          | [ada-0461.md](../work/ada-0461.md) |
| ada-0467 | Outline the equipped weapon on the flight HUD                                   | [ada-0467.md](../work/ada-0467.md) |
| ada-0477 | Map the explored area from Ada's flown path                                     | [ada-0477.md](../work/ada-0477.md) |
| ada-0483 | Mark repeatable activities on boards, Quests, Talk and the map                  | [ada-0483.md](../work/ada-0483.md) |
| ada-0489 | Centre each story scene on its subject box                                      | [ada-0489.md](../work/ada-0489.md) |
| ada-0503 | Match the active Jobs row's text clearance to the other rows                    | [ada-0503.md](../work/ada-0503.md) |
| ada-0505 | Keep flight scale through Warp Home and preserve galaxy colors aboard           | [ada-0505.md](../work/ada-0505.md) |
| ada-0506 | Match weapon HUD and Local Map selection rings                                  | [ada-0506.md](../work/ada-0506.md) |
| ada-0508 | Restrict Local Map travel to discovered friendly stations                       | [ada-0508.md](../work/ada-0508.md) |
| ada-0535 | Show compact kilometer distances on navigation cards                            | [ada-0535.md](../work/ada-0535.md) |
| ada-0541 | Show a constellation when a quest completes                                     | [ada-0541.md](../work/ada-0541.md) |
| ada-0580 | Match Weapon Details icon spacing                                               | [ada-0580.md](../work/ada-0580.md) |
| ada-0582 | Align Story controls with the text inset                                        | [ada-0582.md](../work/ada-0582.md) |
| ada-0583 | Fit four Shop items on shorter phone screens                                    | [ada-0583.md](../work/ada-0583.md) |
| ada-0584 | Fit Settings and Install on the initial phone view                              | [ada-0584.md](../work/ada-0584.md) |
| ada-0586 | Put Settings Install beside Back                                                | [ada-0586.md](../work/ada-0586.md) |
| ada-0587 | Center Install and Back together in Settings                                    | [ada-0587.md](../work/ada-0587.md) |
| ada-0589 | Copy diagnostics silently in Settings                                           | [ada-0589.md](../work/ada-0589.md) |
| ada-0595 | Balance the space above and below detail titles                                 | [ada-0595.md](../work/ada-0595.md) |
| ada-0596 | Use the shared heading balance on all modal cards                               | [ada-0596.md](../work/ada-0596.md) |
| ada-0590 | Recognize PowerVR D-Series graphics in Settings                                 | [ada-0590.md](../work/ada-0590.md) |
| ada-0597 | Keep warp animation timing independent of arrival loading                       | [ada-0597.md](../work/ada-0597.md) |
| ada-0598 | Use shared level subtitles in Shop and Ship details                             | [ada-0598.md](../work/ada-0598.md) |
| ada-0599 | Show the start-screen ship during late warp loading                             | [ada-0599.md](../work/ada-0599.md) |
| ada-0600 | Align dialogue portrait frames with their container edges                       | [ada-0600.md](../work/ada-0600.md) |
| ada-0601 | Reuse the boot splash for blocking loading screens                              | [ada-0601.md](../work/ada-0601.md) |
| ada-0602 | Show the approved warp in both directions                                       | [ada-0602.md](../work/ada-0602.md) |
| ada-0603 | Bend live scenery through the warp push-in                                      | [ada-0603.md](../work/ada-0603.md) |
| ada-0605 | Unify normal jumps and make the world visibly swirl                             | [ada-0605.md](../work/ada-0605.md) |
| ada-0606 | Restore the Earth iris wipe on live warps                                       | [ada-0606.md](../work/ada-0606.md) |
| ada-0607 | Align the warp with the Start screen ship                                       | [ada-0607.md](../work/ada-0607.md) |
| ada-0608 | Show whole kilometers for nearby map distances                                  | [ada-0608.md](../work/ada-0608.md) |
| ada-0609 | Use the normal warp for shield escape                                           | [ada-0609.md](../work/ada-0609.md) |
| ada-0611 | Align icon-led labels and separate toggle state text                            | [ada-0611.md](../work/ada-0611.md) |
| ada-0612 | Match the warp ship angle to Start and first galaxy arrival                     | [ada-0612.md](../work/ada-0612.md) |
| ada-0613 | Match the loading ship to the Start and warp angle                              | [ada-0613.md](../work/ada-0613.md) |
| ada-0614 | Keep the warp continuous while the destination loads                            | [ada-0614.md](../work/ada-0614.md) |
| ada-0615 | Smooth the arcs on the Galaxy Map                                               | [ada-0615.md](../work/ada-0615.md) |
| ada-0616 | Double the world twist during the warp                                          | [ada-0616.md](../work/ada-0616.md) |
| ada-0617 | Ease the warp close-up into the purple iris                                     | [ada-0617.md](../work/ada-0617.md) |
| ada-0618 | Bend the ship during the warp                                                   | [ada-0618.md](../work/ada-0618.md) |
| ada-0619 | Use the Start ship heading for the Galaxy Map warp                              | [ada-0619.md](../work/ada-0619.md) |
| ada-0621 | Keep the warp moving through the purple tunnel                                  | [ada-0621.md](../work/ada-0621.md) |
| ada-0622 | Preview a wider warp opening and earlier tunnel handoff                         | [ada-0622.md](../work/ada-0622.md) |
| ada-0623 | Preview a warp from normal framing with one pulse                               | [ada-0623.md](../work/ada-0623.md) |
| ada-0624 | Ship the fixed-camera warp across live routes                                   | [ada-0624.md](../work/ada-0624.md) |
| ada-0625 | Use the current warp for Back to title and smooth ship movement                 | [ada-0625.md](../work/ada-0625.md) |
| ada-0626 | Adopt the shared form-row layout and spacing                                    | [ada-0626.md](../work/ada-0626.md) |
| ada-0627 | Steady the warp ship and animate larger teleport flashes                        | [ada-0627.md](../work/ada-0627.md) |
| ada-0628 | Open Galaxies without a warp                                                    | [ada-0628.md](../work/ada-0628.md) |
| ada-0629 | Soften the teleport flash and thin its ring                                     | [ada-0629.md](../work/ada-0629.md) |
| ada-0630 | Flash only where a warp ship disappears or appears                              | [ada-0630.md](../work/ada-0630.md) |
| ada-0631 | Use one flash when leaving Start                                                | [ada-0631.md](../work/ada-0631.md) |
| ada-0632 | Paint the warp tunnel with seeded violet bands                                  | [ada-0632.md](../work/ada-0632.md) |
| ada-0633 | Explain where the FPS counter appears                                           | [ada-0633.md](../work/ada-0633.md) |
| ada-0634 | Apply shared clearance around existing dividers                                 | [ada-0634.md](../work/ada-0634.md) |
| ada-0635 | Open and use targets from their marker details                                  | [ada-0635.md](../work/ada-0635.md) |
| ada-0636 | Keep Station footer actions in one horizontal row                               | [ada-0636.md](../work/ada-0636.md) |
| ada-0637 | Limit modal titles to two lines                                                 | [ada-0637.md](../work/ada-0637.md) |
| ada-0641 | Align Station Talk paging on first open                                         | [ada-0641.md](../work/ada-0641.md) |
| ada-0642 | Fit Station job and Quest copy in two lines                                     | [ada-0642.md](../work/ada-0642.md) |
| ada-0645 | Fit Cheats action stacks to their labels                                        | [ada-0645.md](../work/ada-0645.md) |
| ada-0646 | Show the broken shield before the escape warp                                   | [ada-0646.md](../work/ada-0646.md) |
| ada-0647 | Align the Exchange labels and rates with quantity buttons                       | [ada-0647.md](../work/ada-0647.md) |
| ada-0648 | Explain unavailable Dock actions on station markers                             | [ada-0648.md](../work/ada-0648.md) |
| ada-0649 | Disable local Map Travel to nearby stations                                     | [ada-0649.md](../work/ada-0649.md) |
| ada-0651 | Verify modal heading and detail text centring                                   | [ada-0651.md](../work/ada-0651.md) |
| ada-0653 | Remove transient yellow paint when Settings opens                               | [ada-0653.md](../work/ada-0653.md) |
| ada-0654 | Flash at every visible warp ship endpoint                                       | [ada-0654.md](../work/ada-0654.md) |
| ada-0655 | Use consistent level pips on equipment glyphs                                   | [ada-0655.md](../work/ada-0655.md) |
| ada-0656 | Align modal footers to the card midpoint                                        | [ada-0656.md](../work/ada-0656.md) |
| ada-0658 | Paint only the control that owns the press                                      | [ada-0658.md](../work/ada-0658.md) |
| ada-0664 | Show clear feedback on every shield hit                                         | [ada-0664.md](../work/ada-0664.md) |
| ada-0666 | Restore visible shield-hit feedback in the live game                            | [ada-0666.md](../work/ada-0666.md) |
| ada-0667 | Add distinct sound cues for missing player feedback                             | [ada-0667.md](../work/ada-0667.md) |
| ada-0671 | Make shield-hit feedback easier to see on phones                                | [ada-0671.md](../work/ada-0671.md) |
| ada-0679 | Increase shield-hit shake and flash visibility                                  | [ada-0679.md](../work/ada-0679.md) |
| ada-0680 | Enlarge Ada’s Local Map ship marker                                             | [ada-0680.md](../work/ada-0680.md) |
| ada-0686 | Keep Local Map place actions on one row                                         | [ada-0686.md](../work/ada-0686.md) |
| ada-0688 | Settle the shield-hit border before fading                                      | [ada-0688.md](../work/ada-0688.md) |
| ada-0689 | Centre visible content in station rows                                          | [ada-0689.md](../work/ada-0689.md) |
| ada-0668 | Apply the approved Local and Galaxy Map marker styling                          | [ada-0668.md](../work/ada-0668.md) |
| ada-0670 | Add flight sounds for weapons, scenery contact and defeat                       | [ada-0670.md](../work/ada-0670.md) |
| ada-0672 | Move all Galaxy Map labels down one logical pixel                               | [ada-0672.md](../work/ada-0672.md) |
| ada-0695 | Show press feedback on Galaxy Map labels                                        | [ada-0695.md](../work/ada-0695.md) |
| ada-0697 | Use the resting diameter for selected map markers                               | [ada-0697.md](../work/ada-0697.md) |
| ada-0698 | Keep the tracked Local Map cue clear during automatic fitting                   | [ada-0698.md](../work/ada-0698.md) |
| ada-0701 | Fit shared dialog footer actions together                                       | [ada-0701.md](../work/ada-0701.md) |
| ada-0702 | Flatten active Station job and project rows                                     | [ada-0702.md](../work/ada-0702.md) |
| ada-0704 | Lift the item pickup notice above the conversation                              | [ada-0704.md](../work/ada-0704.md) |
| ada-0705 | Offer Dock on held activity cards at docking places                             | [ada-0705.md](../work/ada-0705.md) |
| ada-0706 | Complete local station travel with a suspended conversation                     | [ada-0706.md](../work/ada-0706.md) |
| ada-0707 | Put Cancel first in Details confirmation footers                                | [ada-0707.md](../work/ada-0707.md) |
| ada-0709 | Remove project tracking                                                         | [ada-0709.md](../work/ada-0709.md) |
| ada-0710 | Show only active quests in the current galaxy                                   | [ada-0710.md](../work/ada-0710.md) |
| ada-0714 | Fill the selected Galaxy Map marker silhouette                                  | [ada-0714.md](../work/ada-0714.md) |
| ada-0724 | Align Station Shop, Jobs, Projects and Trade rows                               | [ada-0724.md](../work/ada-0724.md) |
| ada-0725 | Keep the Settings footer divider stable                                         | [ada-0725.md](../work/ada-0725.md) |
| ada-0727 | Put travel refusal reasons above map actions                                    | [ada-0727.md](../work/ada-0727.md) |
| ada-0728 | Tighten Galaxy Map labels and distinguish the current galaxy                    | [ada-0728.md](../work/ada-0728.md) |
| ada-0730 | Use a single focus band on dark Settings switches                               | [ada-0730.md](../work/ada-0730.md) |
| ada-0731 | Pair Settings switch focus with system colors                                   | [ada-0731.md](../work/ada-0731.md) |
| ada-0732 | Equalize Station row gaps across availability states                            | [ada-0732.md](../work/ada-0732.md) |
| ada-0733 | Hide Use on an attached tow target                                              | [ada-0733.md](../work/ada-0733.md) |
| ada-0734 | Make quest completion more visible in flight                                    | [ada-0734.md](../work/ada-0734.md) |
| ada-0737 | Track active tasks from their exact map objective                               | [ada-0737.md](../work/ada-0737.md) |
| ada-0738 | Show a visible completion notice for accepted jobs                              | [ada-0738.md](../work/ada-0738.md) |
| ada-0747 | Use the lime selection band on the active weapon                                | [ada-0747.md](../work/ada-0747.md) |
| ada-0752 | Explain out-of-range docking in marker details                                  | [ada-0752.md](../work/ada-0752.md) |
| ada-0753 | Match the selected ammo pill to the weapon face                                 | [ada-0753.md](../work/ada-0753.md) |
| ada-0755 | Match unselected weapon discs and ammo pills                                    | [ada-0755.md](../work/ada-0755.md) |
| ada-0757 | Lower the weapon ammo pill one logical pixel                                    | [ada-0757.md](../work/ada-0757.md) |
| ada-0760 | Show tracked jobs on the Station Jobs board                                     | [ada-0760.md](../work/ada-0760.md) |
| ada-0761 | Preserve the selected Earth globe artwork                                       | [ada-0761.md](../work/ada-0761.md) |
| ada-0764 | Show achievement completion in the footer and fit three rows                    | [ada-0764.md](../work/ada-0764.md) |
| ada-0786 | Adopt shared press feedback and counted dotted pagers                           | [ada-0786.md](../work/ada-0786.md) |
