import app from 'flarum/forum/app';
import { extend } from 'flarum/common/extend';
import Drawer from 'flarum/common/utils/Drawer';
import type { ApiPayloadPlural } from 'flarum/common/Store';
import type Encounter from '../../common/models/Encounter';
import { activeHunts } from '../utils/activeHunts';

export interface SpotReport {
  spot: string;
  contextType?: string;
  contextId?: number;
}

/** Whether a mounted spot is currently out of sight (e.g. in the closed phone drawer). */
export type HiddenCheck = () => boolean;

const inSight: HiddenCheck = () => false;

/** What the server accepts from one lookup (`ReportedPage`); more waits for the next lookup. */
export const MAX_SPOTS_PER_LOOKUP = 50;
export const MAX_ITEMS_PER_KIND = 20;

export function reportKey(report: SpotReport): string {
  return [report.spot, report.contextType ?? '', report.contextId ?? ''].join('|');
}

/**
 * Collects the Hiding spots drawn on the current page and asks the server, once per page view,
 * which Parts appear in them. Spots that mount later (more posts while scrolling) get their own
 * lookup; spots already reported for this page are never reported again. A spot that is out of
 * sight is held back until a later lookup finds it in sight.
 */
export default class EncounterState {
  static readonly DEBOUNCE_MS = 500;

  /**
   * While true (e.g. in "hide it here" mode) nothing is looked up.
   */
  paused = false;

  /**
   * Goes up whenever what the spots draw changes. Core components that skip redrawing unless
   * their own data changed (DiscussionListItem, posts) check it, so a Part arriving later
   * still gets drawn inside them.
   */
  version = 0;

  protected mounted = new Map<string, { report: SpotReport; checks: HiddenCheck[] }>();
  protected reported = new Set<string>();
  protected encounters = new Map<string, Encounter>();
  protected page = '';
  protected route = '';
  protected params: Record<string, unknown> = {};
  protected timer: ReturnType<typeof setTimeout> | null = null;
  /** One lookup at a time, so each one knows which Parts the previous ones put on the page. */
  protected inFlight = false;

  isActive(): boolean {
    // Hunt managers see every hiding place on the dashboard, so Parts there would only cost lookups.
    return !this.paused && activeHunts().length > 0 && !this.route.startsWith('fof-scavenger-hunt.dashboard');
  }

  register(report: SpotReport, isHidden: HiddenCheck = inSight): void {
    const key = reportKey(report);
    const entry = this.mounted.get(key);

    if (entry) {
      entry.checks.push(isHidden);
    } else {
      this.mounted.set(key, { report, checks: [isHidden] });
    }

    this.schedule();
  }

  unregister(report: SpotReport, isHidden: HiddenCheck = inSight): void {
    const key = reportKey(report);
    const entry = this.mounted.get(key);

    if (!entry) {
      return;
    }

    const index = entry.checks.indexOf(isHidden);
    entry.checks.splice(index === -1 ? 0 : index, 1);

    if (!entry.checks.length) {
      this.mounted.delete(key);
    }
  }

  pageChanged(route: string, params: Record<string, unknown>): void {
    const page = route + JSON.stringify(params);

    if (page === this.page) {
      return;
    }

    this.page = page;
    this.route = route;
    this.params = params;
    this.reported.clear();
    this.encounters.clear();
    this.version++;
    this.schedule();
  }

  currentRoute(): string {
    return this.route;
  }

  currentParams(): Record<string, unknown> {
    return this.params;
  }

  encounterAt(report: SpotReport): Encounter | undefined {
    return this.encounters.get(reportKey(report));
  }

  /**
   * Takes a Part off the page, wherever it is drawn: once collected (or failed), no copy of it stays.
   */
  forget(encounter: Encounter): void {
    const partId = (encounter.part() || null)?.id();

    for (const [key, candidate] of this.encounters) {
      if (candidate === encounter || (partId && (candidate.part() || null)?.id() === partId)) {
        this.encounters.delete(key);
      }
    }

    this.version++;
  }

  pendingReports(): SpotReport[] {
    return [...this.mounted.entries()]
      .filter(([key, entry]) => !this.reported.has(key) && !entry.checks.every((isHidden) => isHidden()))
      .map(([, entry]) => entry.report);
  }

  /**
   * The next lookup's share of the pending reports, within what the server accepts from one;
   * the rest stay pending for the following lookup.
   */
  nextBatch(): SpotReport[] {
    const batch: SpotReport[] = [];
    const items: Record<string, Set<number>> = {};

    for (const report of this.pendingReports()) {
      if (batch.length >= MAX_SPOTS_PER_LOOKUP) break;

      if (report.contextType && report.contextId !== undefined) {
        const ids = (items[report.contextType] ??= new Set());

        if (!ids.has(report.contextId) && ids.size >= MAX_ITEMS_PER_KIND) continue;

        ids.add(report.contextId);
      }

      batch.push(report);
    }

    return batch;
  }

  /**
   * Parts earlier lookups already put on this page; the server counts them towards its per-page limit.
   */
  shownParts(): number[] {
    const ids = new Set<number>();

    this.encounters.forEach((encounter) => {
      const id = (encounter.part() || null)?.id();
      if (id) ids.add(Number(id));
    });

    return [...ids];
  }

  schedule(): void {
    if (!this.isActive()) {
      return;
    }

    if (this.timer) {
      clearTimeout(this.timer);
    }

    this.timer = setTimeout(() => {
      this.timer = null;
      this.lookup();
    }, EncounterState.DEBOUNCE_MS);
  }

  async lookup(): Promise<void> {
    // The running lookup schedules the next one when it finishes.
    if (this.inFlight) {
      return;
    }

    const reports = this.nextBatch();

    if (!reports.length || !this.isActive()) {
      return;
    }

    reports.forEach((report) => this.reported.add(reportKey(report)));

    const page = this.page;

    this.inFlight = true;

    const payload = await app
      .request<ApiPayloadPlural>({
        method: 'POST',
        url: `${app.forum.attribute('apiUrl')}/scavenger-hunt-encounters`,
        body: { data: { attributes: { route: this.route, routeParams: this.params, spots: reports, shownParts: this.shownParts() } } },
        // A refused lookup (rate limit, network) just means nothing appears; never alert.
        errorHandler: () => {},
      })
      .catch(() => null)
      .finally(() => {
        this.inFlight = false;
      });

    if (!payload || page !== this.page) {
      // Spots that mounted meanwhile (or on the new page) still need their lookup.
      if (this.pendingReports().length) this.schedule();

      return;
    }

    const encounters = app.store.pushPayload<Encounter[]>(payload);

    encounters.forEach((encounter) => {
      this.encounters.set(
        reportKey({ spot: encounter.spot(), contextType: encounter.contextType() ?? undefined, contextId: encounter.contextId() ?? undefined }),
        encounter
      );
    });

    if (encounters.length) {
      this.version++;
      m.redraw();
    }

    // Spots over one lookup's limits (a long tag list, say), or that mounted while it ran, go in the next one.
    if (this.pendingReports().length) {
      this.schedule();
    }
  }
}

export const encounters = new EncounterState();

/**
 * Spots held back in the closed phone drawer get their lookup when the drawer opens.
 */
export function lookUpWhenDrawerOpens(): void {
  extend(Drawer.prototype, 'show', () => encounters.schedule());
}
