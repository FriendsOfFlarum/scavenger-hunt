import app from 'flarum/forum/app';

/**
 * A time span for people: "4.2 s", "5 min 21 s", "2 h 5 min", in the forum's language. "—" when there is none.
 */
export default function duration(ms: number | null): string {
  if (ms === null) {
    return '—';
  }

  const locale = app.translator.getLocale() || 'en';
  const unit = (value: number, name: 'second' | 'minute' | 'hour', digits = 0) =>
    new Intl.NumberFormat(locale, { style: 'unit', unit: name, unitDisplay: 'short', maximumFractionDigits: digits }).format(value);

  // Rounded first, so 59.96 s reads "1 min" rather than "60 s".
  const seconds = Math.round(ms / 100) / 10;

  if (seconds < 60) {
    return unit(seconds, 'second', 1);
  }

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    const rest = Math.floor(seconds % 60);

    return rest ? `${unit(minutes, 'minute')} ${unit(rest, 'second')}` : unit(minutes, 'minute');
  }

  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;

  return restMinutes ? `${unit(hours, 'hour')} ${unit(restMinutes, 'minute')}` : unit(hours, 'hour');
}
