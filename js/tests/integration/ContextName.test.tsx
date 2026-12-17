import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import app from 'flarum/forum/app';
import mq from 'mithril-query';
import { jest } from '@jest/globals';
import ContextName from '../../src/forum/dashboard/ContextName';

beforeAll(() => {
  bootstrapForum();
  app.boot();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function settle(): Promise<void> {
  jest.advanceTimersByTime(500);
  jest.useRealTimers();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('ContextName', () => {
  it('names the discussion an item number points to', async () => {
    jest.useFakeTimers();
    app.store.pushPayload({ data: { type: 'discussions', id: '41', attributes: { title: 'Snow talk' } } });

    const view = mq(ContextName, { contextType: 'discussion', contextId: '41' });
    await settle();
    view.redraw();

    expect(view).toContainRaw('Snow talk');
  });

  it('says when nothing has that number', async () => {
    jest.useFakeTimers();
    jest.spyOn(app.store, 'find').mockReturnValue(Promise.reject({ status: 404 }) as any);

    const view = mq(ContextName, { contextType: 'discussion', contextId: '999' });
    await settle();
    view.redraw();

    expect(view).toHaveElement('.LocationRow-contextName--missing');
  });

  it('does not call a number wrong when the lookup itself failed', async () => {
    jest.useFakeTimers();
    jest.spyOn(app.store, 'find').mockReturnValue(Promise.reject({ status: 500 }) as any);

    const view = mq(ContextName, { contextType: 'discussion', contextId: '998' });
    await settle();
    view.redraw();

    expect(view).not.toHaveElement('.LocationRow-contextName');
  });

  it("keeps the post endpoint's default includes", async () => {
    jest.useFakeTimers();
    const find = jest.spyOn(app.store, 'find').mockReturnValue(Promise.reject({ status: 404 }) as any);

    mq(ContextName, { contextType: 'post', contextId: '77' });
    await settle();

    expect(find).toHaveBeenCalledWith('posts', '77', {}, expect.anything());
  });

  it('stays quiet for contexts it does not know, and for anything but a number', () => {
    expect(mq(ContextName, { contextType: 'article', contextId: '3' })).not.toHaveElement('.LocationRow-contextName');
    expect(mq(ContextName, { contextType: 'discussion', contextId: '' })).not.toHaveElement('.LocationRow-contextName');
  });
});
