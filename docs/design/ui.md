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
