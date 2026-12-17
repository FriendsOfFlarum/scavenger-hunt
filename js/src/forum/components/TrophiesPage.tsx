import app from 'flarum/forum/app';
import UserPage from 'flarum/forum/components/UserPage';
import LoadingIndicator from 'flarum/common/components/LoadingIndicator';
import type User from 'flarum/common/models/User';
import type Mithril from 'mithril';
import type Completion from '../../common/models/Completion';
import TrophyCard from './TrophyCard';
import Link from 'flarum/common/components/Link';
import { activeHunts } from '../utils/activeHunts';
import huntUrl from '../utils/huntUrl';

export default class TrophiesPage extends UserPage {
  protected completions: Completion[] | null = null;
  protected failed = false;

  oninit(vnode: Mithril.Vnode) {
    super.oninit(vnode);

    this.loadUser(m.route.param('username'));
  }

  show(user: User): void {
    super.show(user);

    this.completions = null;
    this.failed = false;

    app.store
      .find<Completion[]>('scavenger-hunt-completions', {
        filter: { user: user.id() },
        include: 'hunt,hunt.parts',
        sort: '-completedAt',
        page: { limit: 50 },
      })
      .then((completions) => {
        this.completions = completions;
      })
      .catch(() => {
        this.failed = true;
      })
      .finally(() => m.redraw());
  }

  content() {
    if (this.failed) {
      return <p className="ScavengerHunt-loadFailed">{app.translator.trans('fof-scavenger-hunt.forum.load_failed')}</p>;
    }

    if (!this.completions) {
      return <LoadingIndicator />;
    }

    return (
      <div className="TrophiesPage">
        {this.completions.length ? (
          <div className="TrophiesPage-grid">
            {this.completions.map((completion) => (
              <TrophyCard completion={completion} />
            ))}
          </div>
        ) : (
          this.emptyView()
        )}
      </div>
    );
  }

  /**
   * On your own page, point to the hunts running now, where trophies are won.
   */
  protected emptyView(): Mithril.Children {
    const own = !!app.session.user && app.session.user === this.user;
    const running = own ? activeHunts().filter((hunt) => huntUrl(hunt.slug)) : [];

    return (
      <div className="TrophiesPage-empty">
        <p>
          {own
            ? app.translator.trans('fof-scavenger-hunt.forum.trophies.empty_own')
            : app.translator.trans('fof-scavenger-hunt.forum.trophies.empty')}
        </p>
        {running.length > 0 && (
          <ul className="TrophiesPage-running">
            {running.map((hunt) => (
              <li>
                <Link href={huntUrl(hunt.slug)!}>{hunt.title}</Link>{' '}
                <span className="helpText">
                  {app.translator.trans('fof-scavenger-hunt.forum.collection.progress', { found: hunt.foundCount, total: hunt.partCount })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }
}
