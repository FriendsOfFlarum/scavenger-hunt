import app from 'flarum/forum/app';
import Component, { type ComponentAttrs } from 'flarum/common/Component';
import type Model from 'flarum/common/Model';
import type Mithril from 'mithril';

export interface ContextNameAttrs extends ComponentAttrs {
  contextType: string;
  contextId: string;
}

/**
 * How each built-in context is fetched and named. Contexts added by other extensions show no name.
 * No `include`: naming one replaces the endpoint's defaults, and core would later trust the half-loaded model.
 */
const CONTEXTS: Record<string, { type: string; name: (model: any) => string | undefined }> = {
  discussion: { type: 'discussions', name: (discussion) => discussion.title() },
  post: {
    type: 'posts',
    name: (post) => {
      const discussion = post.discussion();

      return discussion ? `${discussion.title()} #${post.number()}` : undefined;
    },
  },
  user: { type: 'users', name: (user) => user.displayName() },
  tag: { type: 'tags', name: (tag) => tag.name() },
};

/** Names already looked up, so rows and redraws don't ask again: a name, or null for nothing found. */
const names = new Map<string, string | null>();

/**
 * Says what an item number points to, so a manager can tell the right discussion (or user, tag…) was meant.
 */
export default class ContextName extends Component<ContextNameAttrs> {
  protected timer: number | undefined;
  protected requested = '';

  view(): Mithril.Children {
    const context = CONTEXTS[this.attrs.contextType];
    const id = this.attrs.contextId.trim();

    if (!context || !/^\d+$/.test(id)) {
      return null;
    }

    const key = `${context.type}:${id}`;

    if (!names.has(key)) {
      this.lookUp(key, context, id);

      return null;
    }

    const name = names.get(key);

    return (
      <p className={name ? 'helpText LocationRow-contextName' : 'helpText LocationRow-contextName LocationRow-contextName--missing'}>
        {name ?? app.translator.trans('fof-scavenger-hunt.forum.dashboard.locations.item_not_found')}
      </p>
    );
  }

  onremove(vnode: Mithril.VnodeDOM<ContextNameAttrs, this>) {
    super.onremove(vnode);
    window.clearTimeout(this.timer);
  }

  /** Waits for typing to pause, so "123" doesn't look up 1 and 12 on the way. */
  protected lookUp(key: string, context: (typeof CONTEXTS)[string], id: string): void {
    if (this.requested === key) {
      return;
    }

    this.requested = key;
    window.clearTimeout(this.timer);

    this.timer = window.setTimeout(() => {
      const known = app.store.getById<Model>(context.type, id);
      const found = known && context.name(known) ? Promise.resolve(known) : app.store.find<Model>(context.type, id, {}, { errorHandler: () => {} });

      found
        .then((model) => names.set(key, (model && context.name(model)) || null))
        .catch((error: { status?: number }) => {
          // Only "no such item" is worth remembering. Any other failure shows nothing, rather than
          // telling the manager a valid number is wrong; changing the number tries again.
          if (error?.status === 404) {
            names.set(key, null);
          }
        })
        .finally(() => m.redraw());
    }, 400);
  }
}
