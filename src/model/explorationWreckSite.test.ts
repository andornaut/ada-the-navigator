import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { playOpening, supportEntropy } from "../testing/launch.ts";
import type { ExplorationSiteKind } from "./explorationState.ts";
import { placeExplorationSite, recoverExplorationWreck } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { proceduralPoisNear } from "./proceduralPois.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

/** Sunflower's flight for `seed` with its nearest site of opportunity `kind` admitted beside Ada. */
function admittedSite(seed: number, kind: "rescue" | "salvage") {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.state.unlocked = [1];
  const progress = model.state.progress[1];
  progress.geography = { seed, sitePolicy: "seeded", version: 1 };
  model.startGalaxy(1);
  playOpening(model);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  const opportunityEligibility = { jobTemplates: kind === "rescue" ? (["rescue"] as const) : [] };
  const candidates = proceduralPoisNear(
    { opportunityEligibility, worldSide: flightWorldContext(flight).worldSide! },
    1,
    seed,
    20000,
    flight.player,
  ).filter((site) => site.opportunity.kind === (kind === "rescue" ? "job" : kind));
  for (const candidate of candidates) {
    flight.player = { x: candidate.x, y: candidate.y + 120 };
    const site = placeExplorationSite(CONTENT, flight, {
      admitted: {},
      canPostLead: () => true,
      inRegion: (point) => Math.hypot(point.x - candidate.x, point.y - candidate.y) < 1,
      opportunityEligibility,
      protectedSites: Object.values(progress.requiredSites ?? {}),
    });
    if (site) {
      const admitted: ExplorationSiteKind = kind;
      progress.explorationSites = { [site.id]: { kind: admitted, scanned: false } };
      return { flight, model, site };
    }
  }
  return undefined;
}

const SEEDS = Array.from({ length: 24 }, (_, index) => index + 1);

describe("exploration wreck sites", () => {
  it("draw no landmark, while other sites keep theirs", () => {
    const wreck = admittedSite(2, "salvage")!;
    const entry = wreck.model.jobScenery.landmarks.find(({ id }) => id === wreck.site.id);
    expect(entry).toMatchObject({ kind: wreck.site.kind, wreck: true, x: wreck.site.x });
    const lead = SEEDS.map((seed) => admittedSite(seed, "rescue")).find(Boolean)!;
    expect(lead.model.jobScenery.landmarks.find(({ id }) => id === lead.site.id)).toMatchObject({
      wreck: false,
    });
    expect(
      wreck.model.jobScenery.landmarks
        .filter(({ id }) => id !== wreck.site.id)
        .every((landmark) => !landmark.wreck),
    ).toBe(true);
  });

  // The seed survey checks admission frequency. Replay recovery on a few independent worlds.
  const wrecks = SEEDS.flatMap((seed) => {
    const admitted = admittedSite(seed, "salvage");
    return admitted ? [{ ...admitted, seed }] : [];
  });

  it("admits a wreck site beside Ada in most Sunflower seeds", () => {
    expect(wrecks.length).toBeGreaterThanOrEqual(SEEDS.length / 2);
  });

  it.each([2, 9, 17, 24])("seed %i: its frigate is the only drawable at the site", (seed) => {
    const admitted = wrecks.find((wreck) => wreck.seed === seed);
    expect(admitted).toBeDefined();
    const { flight, model, site } = admitted!;
    const world = flightWorldContext(flight);
    const frigate = flight.objects.find(({ id }) => id === `${site.id}:salvage`)!;
    expect(frigate.enemy).toMatchObject({ archetype: "frigate", disabled: true });
    expect(worldDistance(world, frigate, site)).toBe(0);
    const covering = (state: string) => {
      const objects = flight.objects
        .filter((object) => object !== frigate && object.kind !== "pickup")
        .filter((object) => worldDistance(world, object, site) < object.radius + frigate.radius)
        .map(({ id }) => id);
      const landmarks = model.jobScenery.landmarks
        .filter((landmark) => !landmark.wreck && worldDistance(world, landmark, site) < 400)
        .map(({ id }) => id);
      return { landmarks, objects, state };
    };
    expect(covering("disabled")).toEqual({ landmarks: [], objects: [], state: "disabled" });
    expect(recoverExplorationWreck(CONTENT, flight, site.id)).toBe(true);
    expect(frigate.enemy?.salvaged).toBe(true);
    expect(covering("recovered")).toEqual({ landmarks: [], objects: [], state: "recovered" });
  });
});
