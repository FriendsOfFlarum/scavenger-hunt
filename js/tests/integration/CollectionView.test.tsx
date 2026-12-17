import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import app from 'flarum/forum/app';
import mq from 'mithril-query';
import { jest } from '@jest/globals';
import CollectionView from '../../src/forum/components/CollectionView';
import Hunt from '../../src/common/models/Hunt';
import Part from '../../src/common/models/Part';
import User from 'flarum/common/models/User';

beforeAll(() => {
  bootstrapForum();
  app.boot();
});

function part(id: number, attributes: Record<string, unknown>): Part {
  return new Part({
    type: 'scavenger-hunt-parts',
    id: String(id),
    attributes: { name: `Part ${id}`, sort: id, imageUrl: `https://forum.test/${id}.svg`, layer: { x: 10, y: 10, width: 20, z: id }, isRandom: false, ...attributes },
  });
}

describe('CollectionView', () => {
  it('draws found Parts on the canvas and silhouettes for the rest, with the right hint', () => {
    const hunt = new Hunt({ type: 'scavenger-hunts', id: '1', attributes: { title: 'Snowman', imageUrl: null } });
    jest.spyOn(hunt, 'parts').mockReturnValue([
      part(1, { isFound: true }),
      part(2, { isFound: false, hint: 'Near the snow talk' }),
      part(3, { isFound: false, isRandom: true }),
    ]);

    const view = mq(CollectionView, { hunt });

    expect(view).toHaveElement('img.CollectionView-layer[alt="Part 1"]');
    expect(view.find('.CollectionView-layer--silhouette')).toHaveLength(2);
    expect(view).toContainRaw('Near the snow talk');
    expect(view).toContainRaw('fof-scavenger-hunt.forum.collection.random_part');
    expect(view.find('.CollectionView-part--found')).toHaveLength(1);
  });
});

describe('CollectionView title and progress', () => {
  function snowman(): Hunt {
    const hunt = new Hunt({ type: 'scavenger-hunts', id: '2', attributes: { title: 'Snowman', slug: 'snowman', imageUrl: null } });
    jest.spyOn(hunt, 'parts').mockReturnValue([part(1, { isFound: false })]);

    return hunt;
  }

  afterEach(() => {
    app.session.user = null;
  });

  it('leaves the title out when the page already shows it, keeping the progress for members', () => {
    app.session.user = new User({ type: 'users', id: '5', attributes: { username: 'member' } });

    const view = mq(CollectionView, { hunt: snowman(), showTitle: false });

    expect(view).not.toHaveElement('h3.CollectionView-title');
    expect(view).toHaveElement('.CollectionView-progress');
  });

  it('shows guests no progress count, since they have nothing to count', () => {
    const view = mq(CollectionView, { hunt: snowman() });

    expect(view).toHaveElement('h3.CollectionView-title');
    expect(view).not.toHaveElement('.CollectionView-progress');
  });
});
