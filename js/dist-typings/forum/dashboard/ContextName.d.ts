import Component, { type ComponentAttrs } from 'flarum/common/Component';
import type Mithril from 'mithril';
export interface ContextNameAttrs extends ComponentAttrs {
    contextType: string;
    contextId: string;
}
/**
 * How each built-in context is fetched and named. Contexts added by other extensions show no name.
 * No `include`: naming one replaces the endpoint's defaults, and core would later trust the half-loaded model.
 */
declare const CONTEXTS: Record<string, {
    type: string;
    name: (model: any) => string | undefined;
}>;
/**
 * Says what an item number points to, so a manager can tell the right discussion (or user, tag…) was meant.
 */
export default class ContextName extends Component<ContextNameAttrs> {
    protected timer: number | undefined;
    protected requested: string;
    view(): Mithril.Children;
    onremove(vnode: Mithril.VnodeDOM<ContextNameAttrs, this>): void;
    /** Waits for typing to pause, so "123" doesn't look up 1 and 12 on the way. */
    protected lookUp(key: string, context: (typeof CONTEXTS)[string], id: string): void;
}
export {};
