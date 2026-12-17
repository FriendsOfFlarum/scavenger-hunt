import app from 'flarum/forum/app';
import Page from 'flarum/common/components/Page';
import PageStructure from 'flarum/forum/components/PageStructure';
import Button from 'flarum/common/components/Button';
import Link from 'flarum/common/components/Link';
import LinkButton from 'flarum/common/components/LinkButton';
import LoadingIndicator from 'flarum/common/components/LoadingIndicator';
import SelectDropdown from 'flarum/common/components/SelectDropdown';
import listItems from 'flarum/common/helpers/listItems';
import ItemList from 'flarum/common/utils/ItemList';
import type Mithril from 'mithril';
import type Hunt from '../../common/models/Hunt';
import { canManageHunts } from '../utils/activeHunts';
import HuntStatusPill from './HuntStatusPill';

/**
 * Where Hunt managers see every Hunt and start new ones.
 */
export default class DashboardPage extends Page {
  protected hunts: Hunt[] | null = null;
  protected more = false;
  protected loading = false;
  protected failed = false;

  oninit(vnode: Mithril.Vnode) {
    super.oninit(vnode);

    app.setTitle(app.translator.trans('fof-scavenger-hunt.forum.dashboard.title', {}, true));

    if (canManageHunts()) {
      this.load();
    }
  }

  protected load(): void {
    this.loading = true;

    app.store
      .find<Hunt[]>('scavenger-hunts', { sort: '-createdAt', page: { offset: this.hunts?.length ?? 0, limit: 50 } })
      .then((hunts) => {
        this.hunts = [...(this.hunts ?? []), ...hunts];
        this.more = !!hunts.payload?.links?.next;
      })
      .catch(() => {
        this.failed = !this.hunts;
      })
      .finally(() => {
        this.loading = false;
        m.redraw();
      });
  }

  view() {
    return (
      <PageStructure className="ScavengerDashboard" hero={() => this.hero()} sidebar={() => this.sidebar()}>
        {this.content()}
      </PageStructure>
    );
  }

  protected hero(): Mithril.Children {
    return (
      <header className="Hero ScavengerDashboard-hero">
        <div className="container">
          <h1 className="Hero-title">{app.translator.trans('fof-scavenger-hunt.forum.dashboard.title')}</h1>
          <div className="Hero-subtitle">{app.translator.trans('fof-scavenger-hunt.forum.dashboard.subtitle')}</div>
        </div>
      </header>
    );
  }

  protected sidebar(): Mithril.Children {
    if (!canManageHunts()) return null;

    return (
      <nav className="ScavengerDashboard-nav sideNav">
        <ul>{listItems(this.sidebarItems().toArray())}</ul>
      </nav>
    );
  }

  sidebarItems(): ItemList<Mithril.Children> {
    const items = new ItemList<Mithril.Children>();

    items.add(
      'newHunt',
      <Button
        className="Button Button--primary ScavengerDashboard-newHunt"
        itemClassName="App-primaryControl"
        icon="fas fa-plus"
        // On phones core hides the label of the header's primary control, leaving only the icon.
        aria-label={app.translator.trans('fof-scavenger-hunt.forum.dashboard.new_hunt', {}, true)}
        onclick={() => app.modal.show(() => import('./TemplateGalleryModal'))}
      >
        {app.translator.trans('fof-scavenger-hunt.forum.dashboard.new_hunt')}
      </Button>,
      100
    );

    // Like core's IndexSidebar: on phones core moves the title control into the header.
    items.add(
      'nav',
      <SelectDropdown
        buttonClassName="Button"
        className="App-titleControl"
        accessibleToggleLabel={app.translator.trans('core.forum.index.toggle_sidenav_dropdown_accessible_label', {}, true)}
        defaultLabel={app.translator.trans('fof-scavenger-hunt.forum.dashboard.all_hunts')}
      >
        {this.navItems().toArray()}
      </SelectDropdown>,
      90
    );

    return items;
  }

  navItems(): ItemList<Mithril.Children> {
    const items = new ItemList<Mithril.Children>();

    items.add(
      'allHunts',
      <LinkButton href={app.route('fof-scavenger-hunt.dashboard')} icon="fas fa-binoculars" active>
        {app.translator.trans('fof-scavenger-hunt.forum.dashboard.all_hunts')}
      </LinkButton>,
      100
    );

    return items;
  }

  protected content(): Mithril.Children {
    if (!canManageHunts()) {
      return <p className="ScavengerDashboard-denied">{app.translator.trans('fof-scavenger-hunt.forum.dashboard.denied')}</p>;
    }

    if (this.failed) {
      return <p className="ScavengerHunt-loadFailed">{app.translator.trans('fof-scavenger-hunt.forum.load_failed')}</p>;
    }

    if (!this.hunts) {
      return <LoadingIndicator />;
    }

    return (
      <div className="ScavengerDashboard-hunts">
        {this.hunts.length ? (
          <div className="ScavengerDashboard-tableScroll">
            <table className="Table ScavengerDashboard-table">
              <thead>
                <tr>
                  <th>{app.translator.trans('fof-scavenger-hunt.forum.dashboard.columns.title')}</th>
                  <th>{app.translator.trans('fof-scavenger-hunt.forum.dashboard.columns.status')}</th>
                  <th className="ScavengerDashboard-number">{app.translator.trans('fof-scavenger-hunt.forum.dashboard.columns.parts')}</th>
                  <th className="ScavengerDashboard-number">{app.translator.trans('fof-scavenger-hunt.forum.dashboard.columns.participants')}</th>
                  <th className="ScavengerDashboard-number">{app.translator.trans('fof-scavenger-hunt.forum.dashboard.columns.finishers')}</th>
                </tr>
              </thead>
              <tbody>
                {this.hunts.map((hunt) => (
                  <tr>
                    <td>
                      <Link href={app.route('fof-scavenger-hunt.dashboard.hunt', { id: hunt.id() })}>{hunt.title()}</Link>
                    </td>
                    <td>
                      <HuntStatusPill hunt={hunt} />
                    </td>
                    <td className="ScavengerDashboard-number">{hunt.partCount()}</td>
                    <td className="ScavengerDashboard-number">{hunt.participantCount()}</td>
                    <td className="ScavengerDashboard-number">{hunt.finisherCount()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {this.more && (
              <div className="ScavengerDashboard-loadMore">
                <Button className="Button" loading={this.loading} onclick={() => this.load()}>
                  {app.translator.trans('fof-scavenger-hunt.forum.dashboard.load_more')}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <p className="ScavengerDashboard-empty">{app.translator.trans('fof-scavenger-hunt.forum.dashboard.empty')}</p>
        )}
      </div>
    );
  }
}
