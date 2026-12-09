import { FORM_ROW_SPACING, formRowsGeometry } from "@andornaut/game-kit/runtime/ui/formRow";
import { expect, it } from "vitest";

import { SHIP_FORM_ROWS, shipFormLayout } from "./shipCard.ts";

it("spaces the Ship lists as Settings does: FORM_ROW_SPACING until placement fits the gap", () => {
  expect(SHIP_FORM_ROWS.spacing).toEqual(FORM_ROW_SPACING);
  expect(SHIP_FORM_ROWS.gap).toBeUndefined();
  const layout = shipFormLayout(40);
  expect(layout.value).toEqual({ state: "end", track: 40 });
  // A placed list puts the next row's paint the fitted gap below the last row's paint.
  const { rows } = formRowsGeometry(
    { ...layout, spacing: { ...FORM_ROW_SPACING, rowGap: 12 } },
    {
      rows: [
        { height: 24, painted: { bottom: 20, top: 0 } },
        { height: 24, painted: { bottom: 20, top: 0 } },
      ],
      width: 184,
    },
  );
  expect(rows[1]!.row.y - (rows[0]!.row.y + 20)).toBe(12);
  expect(rows[0]!.value.x).toBe(184 - 40);
});
