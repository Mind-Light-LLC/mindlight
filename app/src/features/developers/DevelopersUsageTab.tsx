import React, { useEffect, useState } from 'react';
import { developerApi, type DeveloperApiUsage } from '@api';
import { errorText, formatDay, formatNumber, formatPercent } from './developersFormat';
import { API_DOCS_URL, DEV_THEME, buttonStyle, mutedText } from './developersStyles';

const USAGE_DAYS = 14;

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; usage: DeveloperApiUsage };

export function DevelopersUsageTab({ nonprofitId }: { nonprofitId: string }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    void developerApi.getApiUsage({ nonprofitId, days: USAGE_DAYS }).then((result) => {
      if (!live) return;
      setState(
        result.data
          ? { status: 'ready', usage: result.data }
          : { status: 'error', message: errorText(result.error, 'Could not load usage.') },
      );
    });
    return () => {
      live = false;
    };
  }, [nonprofitId, attempt]);

  if (state.status === 'loading')
    return (
      <p role="status" style={mutedText}>
        Loading usage…
      </p>
    );
  if (state.status === 'error') {
    return (
      <p role="alert" style={{ ...mutedText, color: DEV_THEME.danger }}>
        {state.message}{' '}
        <button type="button" style={buttonStyle} onClick={() => setAttempt((n) => n + 1)}>
          Retry loading usage
        </button>
      </p>
    );
  }

  const { usage } = state;
  if (usage.totals.calls === 0) {
    return (
      <p style={mutedText}>
        No API calls in the last {USAGE_DAYS} days. Start with the guides at{' '}
        <a href={API_DOCS_URL} target="_blank" rel="noreferrer" style={{ color: DEV_THEME.ink }}>
          api.mindlight.studio
        </a>
        .
      </p>
    );
  }
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <Totals usage={usage} />
      <DailyBars days={usage.days} />
      <TopRoutes routes={usage.topRoutes} />
    </div>
  );
}

function Totals({ usage }: { usage: DeveloperApiUsage }) {
  const { calls, errors, rateLimited, medianLatencyMs } = usage.totals;
  const atLeast = usage.truncated ? 'at least ' : '';
  const tiles: { label: string; value: string }[] = [
    { label: 'Calls', value: `${atLeast}${formatNumber(calls)}` },
    { label: 'Error rate', value: formatPercent(errors, calls) },
    { label: 'Rate limited', value: `${atLeast}${formatNumber(rateLimited)}` },
    { label: 'Median latency', value: medianLatencyMs === null ? 'None' : `${medianLatencyMs} ms` },
  ];
  return (
    <div style={{ display: 'grid', gap: '0.4rem' }}>
      <dl
        style={{
          margin: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(8rem, 1fr))',
          gap: '0.5rem',
        }}
      >
        {tiles.map((tile) => (
          <div
            key={tile.label}
            style={{ padding: '0.6rem 0.75rem', borderRadius: 12, background: DEV_THEME.surface }}
          >
            <dt style={{ fontSize: '0.68rem', color: DEV_THEME.muted, fontWeight: 700 }}>
              {tile.label}
            </dt>
            <dd style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: DEV_THEME.ink }}>
              {tile.value}
            </dd>
          </div>
        ))}
      </dl>
      {usage.truncated && (
        <p style={mutedText}>
          Totals are lower bounds: this window has more requests than the usage read covers.
        </p>
      )}
    </div>
  );
}

function DailyBars({ days }: { days: DeveloperApiUsage['days'] }) {
  const peak = Math.max(1, ...days.map((d) => d.calls));
  return (
    <figure style={{ margin: 0 }}>
      <figcaption style={{ fontSize: '0.72rem', fontWeight: 700, color: DEV_THEME.muted }}>
        Calls per day, errors in red
      </figcaption>
      <ul style={{ listStyle: 'none', margin: '0.4rem 0 0', padding: 0, display: 'grid', gap: 4 }}>
        {days.map((d) => {
          const okShare = ((d.calls - Math.min(d.errors, d.calls)) / peak) * 100;
          const errShare = (Math.min(d.errors, d.calls) / peak) * 100;
          return (
            <li
              key={d.day}
              aria-label={`${formatDay(d.day)}: ${d.calls} calls, ${d.errors} errors`}
              style={{ display: 'grid', gridTemplateColumns: '4rem 1fr 5.5rem', gap: '0.5rem' }}
            >
              <span style={{ fontSize: '0.7rem', color: DEV_THEME.muted }}>{formatDay(d.day)}</span>
              <span style={{ display: 'flex', height: 12, alignSelf: 'center' }}>
                <span
                  style={{ width: `${okShare}%`, background: DEV_THEME.accent, borderRadius: 3 }}
                />
                <span
                  style={{ width: `${errShare}%`, background: DEV_THEME.danger, borderRadius: 3 }}
                />
              </span>
              <span style={{ fontSize: '0.7rem', color: DEV_THEME.ink, textAlign: 'right' }}>
                {formatNumber(d.calls)}
                {d.errors > 0 ? ` (${formatNumber(d.errors)} err)` : ''}
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

function TopRoutes({ routes }: { routes: DeveloperApiUsage['topRoutes'] }) {
  if (routes.length === 0) return null;
  return (
    <div>
      <h4 style={{ margin: '0 0 0.35rem', fontSize: '0.74rem', color: DEV_THEME.muted }}>
        Top routes
      </h4>
      <ol style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.74rem', color: DEV_THEME.ink }}>
        {routes.map((r) => (
          <li key={r.route} style={{ padding: '0.15rem 0' }}>
            <code>{r.route}</code>{' '}
            <span style={{ color: DEV_THEME.muted }}>{formatNumber(r.calls)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
