# Art

Art owns the art rules, asset specifications and pipeline in [art/](../../art/README.md); assets ship from `public/art/`.

- Layout: screen geometry, HUD placement and the modal width families (Large 688, Medium 500, Small 400, inset by a 16 px screen margin) are in [layout](../../art/layout.md).
- Space: placeholders stay monochrome apart from Ada's white-and-blue ship. Every play object draws over an ink keyline, and palette roles are in [space palette](../../art/space-palette.md).
- Ships and jets: hull, flame layers and the logical-size jet rule are in [ship](../../art/ship.md).
- Map: the local map, galaxy selector and survey header are in [map](../../art/map.md).
- Producers: generated assets come from `art/tools/` and are pinned by hash in `public/art/manifest.json`.

Reference: [art](../../art/README.md).
