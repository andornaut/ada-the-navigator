/**
 * Exploration offers: the stations that can post a lead, the lead an exploration site posts, and
 * admitting a site as Ada explores, as functions of content, progress and the flight.
 */
import { randomPick, randomStream } from "@andornaut/game-kit/runtime/random";

import type { GameContent, Vec } from "../../data/types.ts";
import { commitExplorationOpportunity, type ExplorationSiteRegion } from "../explorationPacing.ts";
import { admittedExplorationSites, type ExplorationSiteKind } from "../explorationState.ts";
import { placeExplorationSite } from "../flight/index.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import {
  type BoardContext,
  explorationLeadOffer,
  type ExplorationLeadPhase,
  jobHostiles,
  type LeadJobType,
} from "../jobs.ts";
import { HUB_STATION, type StationSite } from "../stations/index.ts";
import type { FlightState, GalaxyProgress, JobOffer, JobTarget } from "../types.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";
import { stationSite } from "./stationVisits.ts";

/** What exploration offers read from GameModel. */
export interface ExplorationOfferContext {
  readonly content: GameContent;
  /** The selected galaxy's progress. */
  readonly current: () => GalaxyProgress;
  readonly jobContext: (flight: FlightState) => BoardContext;
}

/** The exploration sites admitted in the flight's galaxy, placed on its world side. */
export function explorationSites(progress: GalaxyProgress, flight: FlightState) {
  const { layoutSeed, worldSide } = flightWorldContext(flight);
  const sites = progress.explorationSites;
  return sites && worldSide !== undefined
    ? admittedExplorationSites(
        { ...(layoutSeed === undefined ? {} : { layoutSeed }), worldSide },
        flight.galaxy,
        flight.seed,
        sites,
      )
    : [];
}

/** The stations Ada has discovered that can post a job, Cartwheel's hub included once known. */
export function discoveredJobStations(
  progress: GalaxyProgress,
  flight: FlightState,
): StationSite[] {
  const ids = new Set(progress.stations);
  if (flight.galaxy === 2 && progress.known.includes(HUB_STATION)) {
    ids.add(HUB_STATION);
  }
  return [...ids].flatMap((id) => stationSite(flight, id) ?? []);
}

/** The lead an exploration site posts at the nearest discovered station, or null. */
export function explorationOffer(
  context: ExplorationOfferContext,
  flight: FlightState,
  phase: ExplorationLeadPhase,
  site: JobTarget,
  kind: LeadJobType,
  stations = discoveredJobStations(context.current(), flight),
): JobOffer | null {
  const world = flightWorldContext(flight);
  const issuer = [...stations].sort(
    (a, b) =>
      worldDistance(world, site, a) - worldDistance(world, site, b) || a.id.localeCompare(b.id),
  )[0];
  if (!issuer) {
    return null;
  }
  const board = {
    ...context.jobContext(flight),
    hostiles: jobHostiles({ objects: stationPopulationObjects(flight) }),
  };
  return explorationLeadOffer(world, board, flight.seed, issuer, site, kind, phase);
}

/** Tries to admit an exploration site in the attempt's cell, committing the pacing it uses. */
export function admitExplorationSite(
  context: ExplorationOfferContext,
  flight: FlightState,
  inRegion: (point: Vec) => boolean,
  attempt: { cell: string; region: ExplorationSiteRegion; ordinal: number },
): void {
  const { cell, ordinal, region } = attempt;
  const exploration = flight.exploration!;
  const pacing = exploration.pacing!;
  exploration.pacing = { ...pacing, pending: { cell, region } };
  const admitted = context.current().explorationSites ?? {};
  const stations = discoveredJobStations(context.current(), flight);
  const jobTemplates: readonly LeadJobType[] = !stations.length
    ? []
    : region === "far" || flight.galaxy === 6
      ? ["rescue"]
      : ["rescue", "search"];
  const kinds = new Map<string, ExplorationSiteKind>();
  const site = placeExplorationSite(context.content, flight, {
    admitted,
    canPostLead: (candidate) => {
      const next = randomStream(flight.seed, `exploration-lead-kind:${candidate.id}`);
      const kind = randomPick(next, jobTemplates);
      kinds.set(candidate.id, kind);
      return explorationOffer(context, flight, "placement", candidate, kind, stations) !== null;
    },
    inRegion,
    opportunityEligibility: { jobTemplates, none: true, region, salvage: true },
    protectedSites: Object.values(context.current().requiredSites ?? {}),
  });
  if (site) {
    // A None draw places nothing but resets the counter, as a placed site does.
    if (site.opportunity.kind !== "none") {
      const kind = site.opportunity.kind === "job" ? kinds.get(site.id)! : site.opportunity.kind;
      context.current().explorationSites = { ...admitted, [site.id]: { kind, scanned: false } };
    }
    exploration.pacing = commitExplorationOpportunity(pacing, ordinal);
  }
}
