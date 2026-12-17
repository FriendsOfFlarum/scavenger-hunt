import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import app from 'flarum/forum/app';
import mq from 'mithril-query';
import { jest } from '@jest/globals';
import commonExtend from '../../src/common/extend';
import HuntRewardsForm from '../../src/forum/dashboard/HuntRewardsForm';
import type Hunt from '../../src/common/models/Hunt';

beforeAll(() => {
  bootstrapForum();
  app.bootExtensions({ 'fof-scavenger-hunt': { extend: commonExtend } });
  app.boot();
});

beforeEach(() => {
  app.forum.pushAttributes({ apiUrl: 'https://forum.test/api', scavengerHuntCanAwardGroups: true });
});

afterEach(() => {
  jest.restoreAllMocks();
});

function huntWithGroup(): Hunt {
  return app.store.pushPayload<Hunt>({
    data: {
      type: 'scavenger-hunts',
      id: '1',
      attributes: { title: 'Snowman', rewardMessage: '' },
      relationships: { rewardGroup: { data: { type: 'groups', id: '5' } } },
    },
    included: [
      { type: 'groups', id: '4', attributes: { nameSingular: 'Mod', namePlural: 'Mods' } },
      { type: 'groups', id: '5', attributes: { nameSingular: 'Finisher', namePlural: 'Finishers' } },
    ],
  });
}

function mockApi() {
  return jest.spyOn(app, 'request').mockImplementation(((options: { body: any }) =>
    Promise.resolve({ data: { ...options.body.data, attributes: {} } })) as never);
}

function choose(form: any, value: string) {
  const select = form.first('select') as HTMLSelectElement;
  select.removeAttribute('value');
  select.value = value;
  form.trigger('select', 'change', {} as Event);
}

describe('HuntRewardsForm', () => {
  it('lists "No group" first', () => {
    const form = mq(HuntRewardsForm, { hunt: huntWithGroup() });

    expect(form.first('select option').textContent).toBe(app.translator.trans('fof-scavenger-hunt.forum.dashboard.rewards.no_group', {}, true));
  });

  it('removes the reward group when "No group" is chosen', async () => {
    const request = mockApi();
    const hunt = huntWithGroup();
    const form = mq(HuntRewardsForm, { hunt });

    choose(form, '');
    form.trigger('form', 'submit', {});
    await Promise.resolve();
    await Promise.resolve();

    const data = (request.mock.calls[0][0] as unknown as { body: any }).body.data;
    expect(data.relationships).toEqual({ rewardGroup: { data: null } });
    expect(hunt.rewardGroup()).toBeFalsy();
  });

  it('sends the chosen group', async () => {
    const request = mockApi();
    const form = mq(HuntRewardsForm, { hunt: huntWithGroup() });

    choose(form, 'group-4');
    form.trigger('form', 'submit', {});
    await Promise.resolve();

    const data = (request.mock.calls[0][0] as unknown as { body: any }).body.data;
    expect(data.relationships).toEqual({ rewardGroup: { data: { type: 'groups', id: '4' } } });
  });
});
