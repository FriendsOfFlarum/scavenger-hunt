import bootstrapAdmin from '@flarum/jest-config/src/bootstrap/admin';
import app from 'flarum/admin/app';
import ExtensionPage from 'flarum/admin/components/ExtensionPage';
import ItemList from 'flarum/common/utils/ItemList';
import AssetLibrarySection from '../../src/admin/components/AssetLibrarySection';

beforeAll(async () => {
  bootstrapAdmin();
  await import('../../src/admin/index');
  app.initializers.get('fof-scavenger-hunt')(app);

  // Something on core's General and Permissions tabs, so they show.
  app.registry
    .for('fof-scavenger-hunt')
    .registerSetting({ setting: 'fof-scavenger-hunt.showHeaderIndicator', type: 'boolean', label: 'Header indicator' })
    .registerPermission({ icon: 'fas fa-binoculars', label: 'Play', permission: 'fof-scavenger-hunt.play' }, 'reply');
});

/** Core stacks a page whose subclass renders its own `content()`. */
class StackedPage extends ExtensionPage {
  content() {
    return <div className="settings" />;
  }
}

function pageFor(id: string, stacked = false) {
  const page = (stacked ? new StackedPage() : new ExtensionPage()) as any;
  page.extension = { id };

  return page;
}

describe('the tabbed extension page', () => {
  it('adds an Images tab before Permissions', () => {
    const tabs = pageFor('fof-scavenger-hunt').pageTabItems().toArray();

    expect(tabs.map((tab: { id: string }) => tab.id)).toEqual(['general', 'scavenger-hunt-assets', 'permissions']);
    expect(tabs[1]).toMatchObject({ icon: 'far fa-images', label: 'fof-scavenger-hunt.admin.assets.tab' });
  });

  it('renders the Asset library in its tab and leaves the other tabs to core', () => {
    const page = pageFor('fof-scavenger-hunt');
    const content = page.pageTabContent('scavenger-hunt-assets', {});

    expect(content.tag).toBe(AssetLibrarySection);
    expect(content.attrs.inTab).toBe(true);
    expect(page.pageTabContent('permissions', {})?.tag).not.toBe(AssetLibrarySection);
  });

  it('adds no section below the tabs', () => {
    expect((pageFor('fof-scavenger-hunt').sections({}) as ItemList<any>).has('scavengerHuntAssets')).toBe(false);
  });

  it('leaves other extension pages alone', () => {
    const page = pageFor('flarum-tags');

    expect(page.pageTabItems().has('scavenger-hunt-assets')).toBe(false);
    expect(page.pageTabContent('scavenger-hunt-assets', {})?.tag).not.toBe(AssetLibrarySection);
  });
});

describe('a stacked extension page', () => {
  it('adds the Asset library between the settings and the permissions', () => {
    const items = pageFor('fof-scavenger-hunt', true).sections({}) as ItemList<any>;

    expect(items.toArray(true).map((item: any) => item.itemName)).toEqual(['content', 'scavengerHuntAssets', 'permissions']);
    expect(items.get('scavengerHuntAssets').tag).toBe(AssetLibrarySection);
  });

  it('leaves other extension pages alone', () => {
    expect((pageFor('flarum-tags', true).sections({}) as ItemList<any>).has('scavengerHuntAssets')).toBe(false);
  });
});
