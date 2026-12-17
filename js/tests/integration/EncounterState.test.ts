import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import app from 'flarum/forum/app';
import { jest } from '@jest/globals';
import EncounterState from '../../src/forum/states/EncounterState';
import Encounter from '../../src/common/models/Encounter';
import Part from '../../src/common/models/Part';

const hunt = { id: 1, slug: 'snowman', title: 'Snowman', partCount: 7, foundCount: 0, canClaim: true };

beforeAll(() => {
  bootstrapForum();
  app.boot();
});

beforeEach(() => {
  jest.useFakeTimers();
  app.store.models['scavenger-hunt-parts'] = Part;
  app.forum.pushAttributes({ apiUrl: 'https://forum.test/api', scavengerHunts: [hunt] });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

function mockRequest() {
  return jest.spyOn(app, 'request').mockResolvedValue({ data: [], included: [] } as never);
}

function sentSpots(request: ReturnType<typeof mockRequest>, call = 0): unknown[] {
  return (request.mock.calls[call][0] as { body: { data: { attributes: { spots: unknown[] } } } }).body.data.attributes.spots;
}

describe('EncounterState', () => {
  it('sends nothing while no Hunt is visible', async () => {
    app.forum.pushAttributes({ scavengerHunts: [] });
    const request = mockRequest();
    const state = new EncounterState();

    state.pageChanged('index', {});
    state.register({ spot: 'page.corner' });
    await jest.advanceTimersByTimeAsync(1000);

    expect(request).not.toHaveBeenCalled();
  });

  it('looks nothing up on the hunt dashboard', async () => {
    const request = mockRequest();
    const state = new EncounterState();

    for (const route of ['fof-scavenger-hunt.dashboard', 'fof-scavenger-hunt.dashboard.hunt']) {
      state.pageChanged(route, { id: '2' });
      state.register({ spot: 'page.corner' });
      await jest.advanceTimersByTimeAsync(1000);
    }

    expect(request).not.toHaveBeenCalled();
  });

  it('sends one debounced lookup with de-duplicated spots', async () => {
    const request = mockRequest();
    const state = new EncounterState();

    state.pageChanged('discussion', { id: '12-snow' });
    state.register({ spot: 'page.corner' });
    state.register({ spot: 'page.corner' });
    state.register({ spot: 'post.footer', contextType: 'post', contextId: 5 });
    await jest.advanceTimersByTimeAsync(499);
    expect(request).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(request).toHaveBeenCalledTimes(1);
    expect(sentSpots(request)).toEqual([{ spot: 'page.corner' }, { spot: 'post.footer', contextType: 'post', contextId: 5 }]);
    expect((request.mock.calls[0][0] as { body: { data: { attributes: { route: string } } } }).body.data.attributes.route).toBe('discussion');
  });

  it('only reports spots that have not been reported on this page', async () => {
    const request = mockRequest();
    const state = new EncounterState();

    state.pageChanged('discussion', { id: '12' });
    state.register({ spot: 'page.corner' });
    await jest.advanceTimersByTimeAsync(500);

    state.register({ spot: 'post.footer', contextType: 'post', contextId: 9 });
    await jest.advanceTimersByTimeAsync(500);

    expect(request).toHaveBeenCalledTimes(2);
    expect(sentSpots(request, 1)).toEqual([{ spot: 'post.footer', contextType: 'post', contextId: 9 }]);
  });

  it('keeps a Part when its spot closes and opens again on the same page, without looking again', async () => {
    app.store.models['scavenger-hunt-encounters'] = Encounter;
    const request = jest
      .spyOn(app, 'request')
      .mockResolvedValue({
        data: [{ type: 'scavenger-hunt-encounters', id: '1:search.modal::', attributes: { spot: 'search.modal', token: 'abc' } }],
      } as never);
    const state = new EncounterState();

    state.pageChanged('index', {});
    state.register({ spot: 'search.modal' });
    await jest.advanceTimersByTimeAsync(500);

    // The search window is closed, then opened again.
    state.unregister({ spot: 'search.modal' });
    state.register({ spot: 'search.modal' });
    await jest.advanceTimersByTimeAsync(500);

    expect(request).toHaveBeenCalledTimes(1);
    expect(state.encounterAt({ spot: 'search.modal' })?.token()).toBe('abc');
  });

  it('reports every mounted spot again on a new page', async () => {
    const request = mockRequest();
    const state = new EncounterState();

    state.pageChanged('index', {});
    state.register({ spot: 'page.header' });
    await jest.advanceTimersByTimeAsync(500);

    state.pageChanged('tags', {});
    await jest.advanceTimersByTimeAsync(500);

    expect(request).toHaveBeenCalledTimes(2);
    expect(sentSpots(request, 1)).toEqual([{ spot: 'page.header' }]);
  });
  it('holds back a spot while it is out of sight and reports it once it shows', async () => {
    const request = mockRequest();
    const state = new EncounterState();
    let hidden = true;

    state.pageChanged('index', {});
    state.register({ spot: 'page.header' }, () => hidden);
    state.register({ spot: 'page.corner' });
    await jest.advanceTimersByTimeAsync(500);

    expect(sentSpots(request)).toEqual([{ spot: 'page.corner' }]);

    hidden = false;
    state.schedule();
    await jest.advanceTimersByTimeAsync(500);

    expect(request).toHaveBeenCalledTimes(2);
    expect(sentSpots(request, 1)).toEqual([{ spot: 'page.header' }]);
  });

  it('reports a spot drawn twice when one of them is in sight', async () => {
    const request = mockRequest();
    const state = new EncounterState();
    const hidden = () => true;

    state.pageChanged('index', {});
    state.register({ spot: 'page.header' }, hidden);
    state.register({ spot: 'page.header' });
    await jest.advanceTimersByTimeAsync(500);

    expect(sentSpots(request)).toEqual([{ spot: 'page.header' }]);
  });

  it('forgets a held-back spot once it unmounts', async () => {
    const request = mockRequest();
    const state = new EncounterState();
    let hidden = true;
    const isHidden = () => hidden;

    state.pageChanged('index', {});
    state.register({ spot: 'page.header' }, isHidden);
    state.unregister({ spot: 'page.header' }, isHidden);
    hidden = false;
    state.schedule();
    await jest.advanceTimersByTimeAsync(500);

    expect(request).not.toHaveBeenCalled();
  });

  it('sends at most 20 items of one kind per lookup and the rest in the next one', async () => {
    const request = mockRequest();
    const state = new EncounterState();

    state.pageChanged('tags', {});
    for (let id = 1; id <= 25; id++) state.register({ spot: 'tags.tile', contextType: 'tag', contextId: id });
    state.register({ spot: 'page.corner' });
    await jest.advanceTimersByTimeAsync(500);

    expect(sentSpots(request)).toHaveLength(21);
    expect(sentSpots(request)).toContainEqual({ spot: 'page.corner' });

    await jest.advanceTimersByTimeAsync(500);

    expect(request).toHaveBeenCalledTimes(2);
    expect(sentSpots(request, 1)).toEqual([21, 22, 23, 24, 25].map((id) => ({ spot: 'tags.tile', contextType: 'tag', contextId: id })));
  });

  it('tells the server which Parts earlier lookups already put on the page', async () => {
    app.store.models['scavenger-hunt-encounters'] = Encounter;
    const request = jest.spyOn(app, 'request').mockResolvedValueOnce({
      data: [
        {
          type: 'scavenger-hunt-encounters',
          id: '7:page.corner::',
          attributes: { spot: 'page.corner', token: 'abc' },
          relationships: { part: { data: { type: 'scavenger-hunt-parts', id: '7' } } },
        },
      ],
      included: [{ type: 'scavenger-hunt-parts', id: '7', attributes: { name: 'Hat' } }],
    } as never);
    request.mockResolvedValue({ data: [] } as never);
    const state = new EncounterState();

    state.pageChanged('discussion', { id: '1' });
    state.register({ spot: 'page.corner' });
    await jest.advanceTimersByTimeAsync(500);
    const before = state.version;

    state.register({ spot: 'post.footer', contextType: 'post', contextId: 3 });
    await jest.advanceTimersByTimeAsync(500);

    const attributes = (request.mock.calls[1][0] as { body: { data: { attributes: { shownParts: number[] } } } }).body.data.attributes;
    expect(attributes.shownParts).toEqual([7]);
    expect(before).toBeGreaterThan(0);
  });

  it('forgets every copy of a collected Part and redraws what holds it', async () => {
    app.store.models['scavenger-hunt-encounters'] = Encounter;
    const part = { data: { type: 'scavenger-hunt-parts', id: '8' } };
    jest.spyOn(app, 'request').mockResolvedValue({
      data: [
        { type: 'scavenger-hunt-encounters', id: '8:page.corner::', attributes: { spot: 'page.corner', token: 'abc' }, relationships: { part } },
        { type: 'scavenger-hunt-encounters', id: '8:page.header::', attributes: { spot: 'page.header', token: 'abc' }, relationships: { part } },
      ],
      included: [{ type: 'scavenger-hunt-parts', id: '8', attributes: { name: 'Hat' } }],
    } as never);
    const state = new EncounterState();

    state.pageChanged('index', {});
    state.register({ spot: 'page.corner' });
    state.register({ spot: 'page.header' });
    await jest.advanceTimersByTimeAsync(500);

    const version = state.version;
    state.forget(state.encounterAt({ spot: 'page.corner' })!);

    expect(state.encounterAt({ spot: 'page.corner' })).toBeUndefined();
    expect(state.encounterAt({ spot: 'page.header' })).toBeUndefined();
    expect(state.version).toBeGreaterThan(version);
  });

  it('waits for a running lookup before the next, which then knows what the first one showed', async () => {
    app.store.models['scavenger-hunt-encounters'] = Encounter;
    let answer: (value: unknown) => void = () => {};
    const request = jest.spyOn(app, 'request').mockImplementationOnce((() => new Promise((resolve) => (answer = resolve))) as never);
    request.mockResolvedValue({ data: [] } as never);
    const state = new EncounterState();

    state.pageChanged('discussion', { id: '1' });
    state.register({ spot: 'page.corner' });
    await jest.advanceTimersByTimeAsync(500);

    // More posts load while the first lookup is still waiting for its answer.
    state.register({ spot: 'post.footer', contextType: 'post', contextId: 4 });
    await jest.advanceTimersByTimeAsync(2000);
    expect(request).toHaveBeenCalledTimes(1);

    answer({
      data: [
        {
          type: 'scavenger-hunt-encounters',
          id: '9:page.corner::',
          attributes: { spot: 'page.corner', token: 'abc' },
          relationships: { part: { data: { type: 'scavenger-hunt-parts', id: '9' } } },
        },
      ],
      included: [{ type: 'scavenger-hunt-parts', id: '9', attributes: { name: 'Hat' } }],
    });
    await jest.advanceTimersByTimeAsync(500);

    expect(request).toHaveBeenCalledTimes(2);
    expect(sentSpots(request, 1)).toEqual([{ spot: 'post.footer', contextType: 'post', contextId: 4 }]);
    expect((request.mock.calls[1][0] as { body: { data: { attributes: { shownParts: number[] } } } }).body.data.attributes.shownParts).toEqual([9]);
  });
});
