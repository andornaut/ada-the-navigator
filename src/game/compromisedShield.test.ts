import { describe, expect, it, vi } from "vitest";

import { LIGHT_FIELD } from "../art/index.ts";
import { drawCompromisedShield, drawPulse } from "./sceneHud.ts";

vi.mock("phaser", () => ({
  GameObjects: { Image: class {} },
  Math: {},
  ScaleModes: { LINEAR: 1, NEAREST: 0 },
  Scenes: { Events: {} },
  Textures: {},
}));
vi.mock("./sceneAssets.ts", () => ({ filterTexture: vi.fn() }));
vi.mock("./chrome/index.ts", () => ({ createUseCallout: vi.fn() }));

type Hud = Parameters<typeof drawCompromisedShield>[0];

function fixture(light: boolean, reducedMotion = false) {
  const overlay = {
    arc: vi.fn(),
    beginPath: vi.fn(),
    lineBetween: vi.fn(),
    lineStyle: vi.fn(),
    strokeCircle: vi.fn(),
    strokePath: vi.fn(),
  };
  const scene = {
    light,
    overlay,
    palette: { obstacle: 0x123456 },
    project: vi.fn(() => ({ x: 100, y: 150 })),
    quantum: null,
    reducedMotion,
  };
  const draw = (value: object, elapsed: number, options?: { opacity?: number; zoom?: number }) =>
    drawCompromisedShield(value as Hud, elapsed, options);
  const pulse = (value: object, grow: number, shown: Parameters<typeof drawPulse>[2]) =>
    drawPulse(value as Hud, grow, shown);
  return { draw, overlay, pulse, scene };
}

describe("compromised shield presentation", () => {
  it.each([
    { light: false, reducedMotion: false },
    { light: true, reducedMotion: false },
    { light: false, reducedMotion: true },
    { light: true, reducedMotion: true },
  ])("animates the damage outline except with reduced motion (%j)", ({ light, reducedMotion }) => {
    const { draw, overlay, scene } = fixture(light, reducedMotion);
    draw(scene, 0);
    // The ring is centred on the projection's origin: the held ship at the screen centre.
    expect(scene.project).toHaveBeenLastCalledWith(expect.objectContaining({ x: 0, y: 0 }));
    expect(overlay.strokeCircle).toHaveBeenLastCalledWith(100, 150, 23);
    expect(overlay.lineStyle).toHaveBeenCalledWith(3, 0xe43b44, 1);
    expect(overlay.lineStyle).toHaveBeenLastCalledWith(3, 0x300c14, 1);
    expect(overlay.arc).toHaveBeenCalledWith(100, 150, 23, (-3 * Math.PI) / 4, -Math.PI / 4);
    expect(overlay.strokePath).toHaveBeenCalledOnce();
    expect(overlay.lineBetween).toHaveBeenCalledTimes(light ? 4 : 2);
    if (light) {
      expect(overlay.lineStyle).toHaveBeenCalledWith(
        3 + 2 * LIGHT_FIELD.keyline,
        LIGHT_FIELD.ink,
        1,
      );
    }
    draw(scene, 1);
    const radius = reducedMotion ? 23 : 78;
    expect(overlay.strokeCircle).toHaveBeenLastCalledWith(100, 150, radius);
    expect(overlay.arc).toHaveBeenLastCalledWith(
      100,
      150,
      radius,
      (-3 * Math.PI) / 4,
      -Math.PI / 4,
    );
  });

  it("preserves screen-space radius and fades every ring stroke through the wide view", () => {
    const { draw, overlay, scene } = fixture(true);
    draw(scene, 1, { opacity: 0.5, zoom: 0.5 });
    expect(overlay.strokeCircle).toHaveBeenLastCalledWith(100, 150, 156);
    expect(overlay.lineStyle.mock.calls.map((call) => call[2])).toEqual([0.5, 0.5, 0.5]);
    expect(overlay.lineStyle).toHaveBeenLastCalledWith(6, 0x300c14, 0.5);
    draw(scene, 1, { opacity: 0 });
    expect(overlay.strokeCircle).toHaveBeenCalledTimes(2);
  });

  it("retains normal damage's fading feedback instead of applying the held shield style globally", () => {
    const { overlay, pulse, scene } = fixture(false);
    pulse(scene, 0, { age: 1, kind: "damage", x: 0, y: 0 });
    expect(overlay.lineStyle).toHaveBeenCalledWith(3, scene.palette.obstacle, 0);
    expect(overlay.arc).not.toHaveBeenCalled();
  });
});
