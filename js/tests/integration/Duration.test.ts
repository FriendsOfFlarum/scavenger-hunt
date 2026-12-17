import bootstrapForum from '@flarum/jest-config/src/bootstrap/forum';
import app from 'flarum/forum/app';
import duration from '../../src/forum/utils/duration';

beforeAll(() => {
  bootstrapForum();
  app.boot();
});

describe('duration', () => {
  it('shows nothing as a dash', () => {
    expect(duration(null)).toBe('—');
  });

  it('keeps tenths of a second under a minute', () => {
    expect(duration(4200)).toMatch(/^4\.2\s?s/);
  });

  it('never shows 60 seconds', () => {
    expect(duration(59_960)).toMatch(/^1\s?min$/);
  });

  it('switches to minutes and seconds, then hours and minutes', () => {
    expect(duration(321_100)).toMatch(/^5\s?min 21\s?s/);
    expect(duration(120_000)).toMatch(/^2\s?min$/);
    expect(duration(7_500_000)).toMatch(/^2\s?hr? 5\s?min$/);
  });
});
