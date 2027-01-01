# Ship inventory

Ship opens from Pause and presents Cargo, Equipment and Weapons in three columns.
Weapon rows show no ammunition count; the weapon's details do. The modal uses the
shared Large 688 logical pixel width family, clamped to the game area inset by the
16 logical pixel screen margin.
The three columns have equal width, and content does not size a column. Inventory
does not paginate. The gap between rows shrinks before the body scrolls.

Every item retains its existing icon and opens details by canonical item kind and
identity; the paint opens the Paint card. An empty Carrying or Towing row is disabled.
Display labels do not determine routing. Dismissing resource, equipment, weapon, paint
or held-cargo quest details returns to the same Ship screen and item focus.
Ship's own Back returns to Pause.

Equipment and weapon names append a bracketed level above level one. Level-one
names have no suffix. Cargo, currencies and paint have no level. Accessible level
text retains the full level description.

Column separators use the shared control-presentation factory. Ship does not
define separator colors or thicknesses. Item rows have no decorative detail
chevrons; their buttons, accessible labels and detail routing remain available.
Inventory and detail views do not change purchases, ownership, quest progress or
story state.
