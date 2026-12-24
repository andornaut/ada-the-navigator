/**
 * Places Captain Sounder where the usual formation does not fit at the disk's site
 * (gameplay/quests.md "Captain Sounder"): elsewhere round the site, then with fewer ships, then at
 * the nearest site that takes the whole formation.
 */
import { WHIRLPOOL_CAPITAL_BOSS } from "../../data/capitalBosses.ts";
import { ECONOMY } from "../../data/economy.ts";
import { CURRENTS } from "../../data/galaxyFeatures.ts";
import { DRAW_MARGIN, WIDEST_VIEW } from "../../data/screen.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { placementRadius } from "../asteroids.ts";
import type { Parts } from "../convex.ts";
import { worldInCurrent } from "../currents.ts";
import { exclusionZoneRadius } from "../exclusionZones.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import { requiredPlanActors } from "../requiredEncounterPlans.ts";
import { formationBody, stationFormationClear } from "../stations/formation/index.ts";
import { flightStationContext, worldStationsNear } from "../stations/index.ts";
import type { FlightState, RequiredRoleEncounterPlan, SpaceObject } from "../types.ts";
import { onScreen } from "../viewport.ts";
import { flightWorldContext, worldDistance, worldPoint } from "../world/index.ts";
import { arrivalPoints, questGuardPlacementContext } from "./flightShared.ts";
import { canonicalObject } from "./placement.ts";
import { yields } from "./requiredPrecedence.ts";
import { capital, enemySpacing } from "./routeGuardPlacement.ts";
import {
  sounderBearing,
  sounderFormationAt,
  type SounderFormationContext,
} from "./whirlpoolSounder.ts";

const SPOKES = 16;
/** How much farther out than usual Manta Dreadnought may stand and still see Ada at the disk. */
const FARTHER = [0, 100, 200, 300];
/** The other sites, far enough to leave the reach of an arrival beside the saved one. */
const SITE_STEP = 300;
const SITE_RINGS = 12;
/** A site nearer an arrival than this would wake the idle formation as Ada arrives. */
const ARRIVAL_GAP = WHIRLPOOL_CAPITAL_BOSS.approach + 50;
/** A moved site keeps this far from another place or station, so their exclusion zones stay apart. */
const SITE_GAP = 700;
/** Kept beyond both hulls' reach when choosing which neighbours a ship is tested against. */
const TOUCH_MARGIN = 150;
/** Farther than anything the formation could touch from its site. */
const NEIGHBOURHOOD = 1800;

/** The points `radius` from the centre, the first at `bearing`, then alternating to each side. */
function* spokes(bearing: number, radius: number): Iterable<Vec> {
  for (let index = 0; index < SPOKES; index++) {
    const side = (index % 2 ? 1 : -1) * Math.ceil(index / 2);
    const angle = bearing + (side * Math.PI * 2) / SPOKES;
    yield { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  }
}

interface Neighbour {
  readonly at: Vec;
  readonly object: SpaceObject;
  readonly reach: number;
}

const zoned = ({ kind }: SpaceObject) => kind === "destination" || kind === "station";

function moved(projection: FlightState, actor: SpaceObject, by: Vec): SpaceObject {
  const next = structuredClone(actor);
  for (const part of [next, next.enemy!.position, next.enemy!.home]) {
    part.x += by.x;
    part.y += by.y;
  }
  canonicalObject(projection, next);
  return next;
}

/**
 * The formation and its site, every ship outside Ada's widest view here and at each arrival. Null
 * when no site near the saved one takes it.
 */
export function rescueSounderFormation(
  context: SounderFormationContext,
  content: GameContent,
  projection: FlightState,
  site: SpaceObject,
): RequiredRoleEncounterPlan | null {
  const world = flightWorldContext(projection);
  // The ships in formation order round a leader at the origin; every candidate moves them together.
  const template = sounderFormationAt(context, content, projection, site, 0);
  const [leader] = template;
  const usual = worldDistance(world, site, leader!);
  const offsets = template.map((actor) => {
    const at = worldPoint(world, leader!, actor);
    return { x: at.x - leader!.x, y: at.y - leader!.y };
  });
  const standing = stationPopulationObjects(projection);
  const byId = new Map(standing.map((object) => [object.id, object] as const));
  // Unseen ambient ships and scenery leave as the formation enters (requiredPrecedence.ts).
  const occupants = [
    ...standing.filter((object) => !yields(projection, (id) => byId.get(id), object)),
    ...Object.values(projection.requiredPlans ?? {}).flatMap((plan) => [
      plan.site,
      ...requiredPlanActors(plan),
    ]),
  ].filter(({ id }) => id !== site.id);
  const bodies = new Map<string, Parts | null>();
  const bodyOf = (object: SpaceObject): Parts | null => {
    let body = bodies.get(object.id);
    if (body === undefined) {
      body = formationBody(projection.galaxy, object);
      bodies.set(object.id, body);
    }
    return body;
  };
  const placement = {
    ...questGuardPlacementContext(content, projection),
    arrivals: [],
    bodyOf,
    // Every ship stands outside the view round Ada, so none touches her.
    playerAbsent: true,
  };
  const arrivals = arrivalPoints(projection);
  const arrivalsBeyond = (reach: number, point: Vec) =>
    arrivals.every((arrival) => worldDistance(world, arrival, point) >= reach);
  const loaded = new Set(occupants.map(({ id }) => id));
  // A station out of streaming range still keeps its exclusion zone.
  const surroundings = (at: SpaceObject): SpaceObject[] => [
    at,
    ...occupants.filter((object) => worldDistance(world, at, object) < NEIGHBOURHOOD),
    ...worldStationsNear(
      flightStationContext(projection),
      ECONOMY,
      projection.galaxy,
      NEIGHBOURHOOD,
      at,
    )
      .filter(({ id }) => !loaded.has(id))
      .map(({ id, x, y }) => ({
        hp: 1,
        id,
        kind: "station" as const,
        radius: ECONOMY.station.radius,
        x,
        y,
      })),
  ];
  const located = (at: Vec, objects: readonly SpaceObject[]): Neighbour[] =>
    objects.map((object) => ({
      at: worldPoint(world, at, object),
      object,
      reach:
        TOUCH_MARGIN +
        (object.kind === "enemy"
          ? context.actorFootprint(projection, object)
          : Math.max(placementRadius(object), exclusionZoneRadius(content, object) ?? 0)),
    }));
  const fits = (index: number, centre: Vec, near: readonly Neighbour[]): boolean => {
    const actor = {
      ...template[index]!,
      x: centre.x + offsets[index]!.x,
      y: centre.y + offsets[index]!.y,
    };
    const radius = context.actorFootprint(projection, actor) + DRAW_MARGIN;
    const population = near
      .filter(({ at, reach }) => Math.hypot(at.x - actor.x, at.y - actor.y) < radius + reach)
      .map(({ object }) => object);
    return (
      [projection.player, ...arrivals].every((view) => {
        const { x, y } = worldPoint(world, view, actor);
        return !onScreen(WIDEST_VIEW, view, { radius, x, y });
      }) &&
      stationFormationClear({ ...placement, population }, [actor]) &&
      !(
        capital(actor) &&
        near.some(
          ({ object: other }) =>
            capital(other) && worldDistance(world, actor, other) < enemySpacing(actor, other),
        )
      )
    );
  };
  const planned = (
    at: SpaceObject,
    centre: Vec,
    ships: readonly number[],
  ): RequiredRoleEncounterPlan => {
    const by = { x: centre.x - leader!.x, y: centre.y - leader!.y };
    return {
      actors: ships.map((index) => moved(projection, template[index]!, by)),
      role: "whirlpool-sounder",
      site: at,
    };
  };
  const all = [...template.keys()];
  const escorts = all.slice(1, 1 + WHIRLPOOL_CAPITAL_BOSS.escorts);
  const swarm = all.slice(1 + WHIRLPOOL_CAPITAL_BOSS.escorts);
  const bearing = (at: Vec) => sounderBearing(projection, at, context.flightStart);

  const near = located(site, surroundings(site));
  let best: { centre: Vec; ships: readonly number[] } | null = null;
  for (const farther of arrivalsBeyond(ARRIVAL_GAP, site) ? FARTHER : []) {
    for (const spoke of spokes(bearing(site), usual + farther)) {
      const centre = { x: site.x + spoke.x, y: site.y + spoke.y };
      if (!fits(0, centre, near)) {
        continue;
      }
      const ships = escorts.every((index) => fits(index, centre, near))
        ? [0, ...escorts, ...swarm.filter((index) => fits(index, centre, near))]
        : [0];
      if (ships.length === all.length) {
        return planned(site, centre, ships);
      }
      if (ships.length > (best?.ships.length ?? 0)) {
        best = { centre, ships };
      }
    }
  }
  if (best) {
    return planned(site, best.centre, best.ships);
  }

  for (let ring = 1; ring <= SITE_RINGS; ring++) {
    for (const step of spokes(bearing(site) + Math.PI, ring * SITE_STEP)) {
      const at = { ...site, x: site.x + step.x, y: site.y + step.y };
      canonicalObject(projection, at);
      if (
        !arrivalsBeyond(ARRIVAL_GAP, at) ||
        worldInCurrent(world, projection.galaxy, CURRENTS.clearance, at)
      ) {
        continue;
      }
      const population = surroundings(at);
      if (
        population.some(
          (object) => zoned(object) && object !== at && worldDistance(world, object, at) < SITE_GAP,
        )
      ) {
        continue;
      }
      const nearby = located(at, population);
      for (const spoke of spokes(bearing(at) + Math.PI, usual)) {
        const centre = { x: at.x + spoke.x, y: at.y + spoke.y };
        if (all.every((index) => fits(index, centre, nearby))) {
          return planned(at, centre, all);
        }
      }
    }
  }
  return null;
}
