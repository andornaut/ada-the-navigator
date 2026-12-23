import { ECONOMY } from "../../data/economy.ts";
import { EXCHANGE_RATES } from "../../data/exchange.ts";
import { ROUTE_POSITION, type RoutePosition } from "../../data/galaxies.ts";
import { galaxyProjects } from "../../data/projects.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { type AchievementEvent, recordEarnedPaint, recordEarnedUpgrade } from "../achievements.ts";
import type { ConversationDirector } from "../conversations/flight/index.ts";
import {
  confirmExchange,
  type ExchangeOrder,
  type ExchangePreview,
  type ExchangeQuote,
  type ImmediateExchangeOrder,
  type ImmediateExchangePreview,
  type ImmediateExchangeResult,
  previewImmediateExchange,
  quoteExchange,
} from "../exchange.ts";
import {
  donate,
  type DonationRequest,
  donationRequest,
  type DonationResult,
  projectAllies,
  projectsOffered,
  type ProjectView,
  projectViews,
  revealWorldChange,
  type WorldChange,
  worldChanges,
} from "../projects.ts";
import {
  buy,
  onSale,
  type PurchaseRequest,
  type PurchaseResult,
  requestPurchase,
  selectPaint,
  type ShopItem,
  type ShopRow,
  type ShopTab,
} from "../shop.ts";
import {
  newStationRestock,
  type StationServices,
  stationShop,
} from "../stations/commerce/index.ts";
import type { GameState } from "../types.ts";
import type { AchievementCelebrations } from "./achievementCelebrations.ts";
import { dockedExchange } from "./dockedExchange.ts";
import { dockedShopGroups, dockedShopOffers, dockedShopSupply } from "./dockedShop.ts";
import { stationSite } from "./stationVisits.ts";

/**
 * What the docked services use of the model, read at each use so a replaced state is never kept.
 */
interface DockedServicesHost {
  readonly achievementCelebrations: () => AchievementCelebrations;
  readonly pullLoadout: () => void;
  readonly pushLoadout: () => void;
  readonly recordAchievement: (event: AchievementEvent) => void;
  readonly recoverHolodisk: () => void;
  readonly state: () => GameState;
  readonly talk: () => Pick<ConversationDirector, "thank">;
  readonly undock: () => void;
}

/** What a docked station offers: its shop, community projects, exchange and paints. */
export class DockedServices {
  private readonly host: DockedServicesHost;

  constructor(host: DockedServicesHost) {
    this.host = host;
  }
  // The model's members the statements below use, under the names they have there.
  private get achievementCelebrations() {
    return this.host.achievementCelebrations();
  }
  private get state() {
    return this.host.state();
  }
  private get talk() {
    return this.host.talk();
  }
  private pullLoadout() {
    this.host.pullLoadout();
  }
  private pushLoadout() {
    this.host.pushLoadout();
  }
  private recordAchievement(event: AchievementEvent) {
    this.host.recordAchievement(event);
  }
  private recoverHolodisk() {
    this.host.recoverHolodisk();
  }
  private undock() {
    this.host.undock();
  }
  get stationServices(): StationServices | null {
    const flight = this.state.flight;
    const id = this.state.docked;
    if (!flight || !id || !stationSite(flight, id)) {
      return null;
    }
    return {
      exchange: true,
      heldTask: Boolean(this.state.tasks[flight.galaxy]),
      jobs: true,
      projects: this.projects !== null,
      shop: stationShop(flight.galaxy, id),
    };
  }
  shopSupply() {
    return dockedShopSupply(this.stationServices, this.shopPosition, this.state);
  }
  shopGroups() {
    const supply = this.shopSupply();
    if (!supply) {
      return undefined;
    }
    this.pullLoadout();
    return dockedShopGroups(this.state.economy, supply);
  }
  shopRows(tab: ShopTab): ShopRow[] {
    return (
      this.shopGroups()?.flatMap(({ category, rows }) =>
        (category === "equipment") === (tab === "ship") ? rows : [],
      ) ?? []
    );
  }
  /** The route position of the galaxy whose shop Ada is at, which sets what it sells. */
  get shopPosition(): RoutePosition {
    return ROUTE_POSITION[this.state.flight?.galaxy ?? this.state.selectedGalaxy];
  }
  requestPurchase(item: ShopItem): PurchaseRequest {
    const supply = this.shopSupply();
    if (!supply || !dockedShopOffers(supply, item)) {
      return { kind: "refused", reason: "notForSale" };
    }
    this.pullLoadout();
    if (item.kind === "holodisk") {
      const row = supply.holodisk;
      const stardust = this.state.economy.stardust;
      return row?.price == null
        ? { kind: "refused", reason: "notForSale" }
        : row.price > stardust
          ? { kind: "refused", reason: "cantAfford" }
          : { kind: "confirm", left: stardust - row.price, price: row.price };
    }
    if (!onSale(this.shopPosition, item)) {
      return { kind: "refused", reason: "notForSale" };
    }
    return requestPurchase(ECONOMY, this.state.economy, item, supply.visit, supply.position);
  }
  /**
   * Purchases happen only while docked. Buying the hub's holodisk closes the station card and
   * plays its insertion, as funding a project closes it for the thank-you line.
   */
  buy(item: ShopItem): PurchaseResult {
    const supply = this.shopSupply();
    if (!supply || !dockedShopOffers(supply, item)) {
      return { kind: "refused", reason: "notForSale" };
    }
    if (item.kind === "holodisk") {
      const request = this.requestPurchase(item);
      if (request.kind === "refused") {
        return request;
      }
      this.state.economy.stardust -= request.price;
      this.undock();
      this.recoverHolodisk();
      this.achievementCelebrations.sync();
      return { kind: "bought", price: request.price };
    }
    this.pullLoadout();
    if (!onSale(this.shopPosition, item)) {
      return { kind: "refused", reason: "notForSale" };
    }
    const visit = supply.visit ?? {
      ...supply.station,
      state: newStationRestock(),
      stock: supply.stock,
    };
    const economy = this.state.economy;
    const result = buy(ECONOMY, item, economy, visit);
    if (result.kind === "bought") {
      this.state.stationRestock = visit.state;
      if (item.kind === "weaponUpgrade" || item.kind === "track") {
        const level =
          item.kind === "weaponUpgrade"
            ? economy.levels.weapons[item.weapon]
            : economy.levels[item.track];
        recordEarnedUpgrade(this.state.achievements, item, level);
      } else if (item.kind === "paint") {
        recordEarnedPaint(this.state.achievements, item.scheme);
      }
    }
    this.pushLoadout();
    this.achievementCelebrations.sync();
    return result;
  }
  /**
   * The docked galaxy's unlocked community projects, or null if the station offers none.
   */
  get projects(): ProjectView[] | null {
    const galaxy = this.state.flight?.galaxy;
    if (!this.state.docked || !galaxy || !this.projectsUnlocked(galaxy)) {
      return null;
    }
    return projectViews(galaxyProjects(galaxy), this.state.progress[galaxy]);
  }
  /** The donation confirm for a docked galaxy's project (projects.ts). */
  donationRequest(id: string): DonationRequest {
    const galaxy = this.state.flight?.galaxy;
    if (!this.state.docked || !galaxy) {
      return { kind: "refused" };
    }
    return donationRequest(
      galaxyProjects(galaxy),
      this.state.progress[galaxy],
      this.state.economy.stardust,
      id,
    );
  }
  /**
   * Fund a docked galaxy's project, close the station card and queue the speaker's thank-you.
   */
  donate(id: string): DonationResult {
    const galaxy = this.state.flight?.galaxy;
    if (!this.state.docked || !galaxy) {
      return { kind: "refused" };
    }
    const economy = this.state.economy;
    const result = donate(
      galaxyProjects(galaxy),
      this.state.progress[galaxy],
      economy.stardust,
      id,
    );
    if (result.kind === "paid") {
      economy.stardust -= result.amount;
      this.undock();
      this.talk.thank(id);
      this.recordAchievement({ id, kind: "projectFunded" });
    }
    return result;
  }
  /** Each galaxy's allies for the Phantom finale, one per funded project. */
  allies(galaxy: GalaxyNumber): ReturnType<typeof projectAllies> {
    return projectAllies(galaxyProjects(galaxy), this.state.progress[galaxy]);
  }
  /** Each galaxy's world changes at their sites, one per funded project (projects.ts). */
  worldChanges(galaxy: GalaxyNumber): WorldChange[] {
    return worldChanges(galaxyProjects(galaxy), this.state.progress[galaxy]);
  }
  /** Records that a funded project's world change has played its one reveal (projects.ts). */
  revealWorldChange(galaxy: GalaxyNumber, id: string): boolean {
    return revealWorldChange(galaxyProjects(galaxy), this.state.progress[galaxy], id);
  }
  /** Exchange uses the one fungible ore balance and never emits a pickup event. */
  previewExchange(order: ExchangeOrder): ExchangePreview {
    const exchange = dockedExchange(this.state);
    return exchange
      ? quoteExchange(EXCHANGE_RATES, exchange.balances, order)
      : { kind: "refused", reason: "unavailable" };
  }
  confirmExchange(quote: ExchangeQuote): ExchangePreview {
    const exchange = dockedExchange(this.state);
    if (!exchange) {
      return { kind: "refused", reason: "unavailable" };
    }
    const result = confirmExchange(EXCHANGE_RATES, exchange.balances, quote);
    if (result.kind === "quote") {
      exchange.flight.cargo = result.after.ore;
      this.state.economy.stardust = result.after.stardust;
    }
    return result;
  }
  previewImmediateExchange(order: ImmediateExchangeOrder): ImmediateExchangePreview {
    const exchange = dockedExchange(this.state);
    return exchange
      ? previewImmediateExchange(exchange.balances, order)
      : { kind: "refused", reason: "unavailable" };
  }
  /** Recheck live balances and apply both resource changes in one transaction. */
  exchangeImmediately(order: ImmediateExchangeOrder): ImmediateExchangeResult {
    const flight = this.state.flight;
    const result = this.previewImmediateExchange(order);
    if (!flight || result.kind === "refused") {
      return { kind: "refused", reason: result.kind === "refused" ? result.reason : "unavailable" };
    }
    flight.cargo = result.after.ore;
    this.state.economy.stardust = result.after.stardust;
    return { ...result, kind: "exchanged" };
  }
  selectPaint(scheme: string): boolean {
    return selectPaint(ECONOMY, scheme, this.state.economy);
  }
  /** The galaxy's community projects are open: its chapter is resolved and it has a catalog. */
  projectsUnlocked(galaxy: GalaxyNumber): boolean {
    return projectsOffered(this.state.progress[galaxy]) && galaxyProjects(galaxy).length > 0;
  }
}
