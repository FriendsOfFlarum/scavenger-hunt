import type Encounter from '../../common/models/Encounter';
export interface SpotReport {
    spot: string;
    contextType?: string;
    contextId?: number;
}
/** Whether a mounted spot is currently out of sight (e.g. in the closed phone drawer). */
export type HiddenCheck = () => boolean;
/** What the server accepts from one lookup (`ReportedPage`); more waits for the next lookup. */
export declare const MAX_SPOTS_PER_LOOKUP = 50;
export declare const MAX_ITEMS_PER_KIND = 20;
export declare function reportKey(report: SpotReport): string;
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
    paused: boolean;
    /**
     * Goes up whenever what the spots draw changes. Core components that skip redrawing unless
     * their own data changed (DiscussionListItem, posts) check it, so a Part arriving later
     * still gets drawn inside them.
     */
    version: number;
    protected mounted: Map<string, {
        report: SpotReport;
        checks: HiddenCheck[];
    }>;
    protected reported: Set<string>;
    protected encounters: Map<string, Encounter>;
    protected page: string;
    protected route: string;
    protected params: Record<string, unknown>;
    protected timer: ReturnType<typeof setTimeout> | null;
    /** One lookup at a time, so each one knows which Parts the previous ones put on the page. */
    protected inFlight: boolean;
    isActive(): boolean;
    register(report: SpotReport, isHidden?: HiddenCheck): void;
    unregister(report: SpotReport, isHidden?: HiddenCheck): void;
    pageChanged(route: string, params: Record<string, unknown>): void;
    currentRoute(): string;
    currentParams(): Record<string, unknown>;
    encounterAt(report: SpotReport): Encounter | undefined;
    /**
     * Takes a Part off the page, wherever it is drawn: once collected (or failed), no copy of it stays.
     */
    forget(encounter: Encounter): void;
    pendingReports(): SpotReport[];
    /**
     * The next lookup's share of the pending reports, within what the server accepts from one;
     * the rest stay pending for the following lookup.
     */
    nextBatch(): SpotReport[];
    /**
     * Parts earlier lookups already put on this page; the server counts them towards its per-page limit.
     */
    shownParts(): number[];
    schedule(): void;
    lookup(): Promise<void>;
}
export declare const encounters: EncounterState;
/**
 * Spots held back in the closed phone drawer get their lookup when the drawer opens.
 */
export declare function lookUpWhenDrawerOpens(): void;
