import * as React from 'react';
import { Section } from '@react-email/components';

import { BaseLayout, EmailHeading, EmailText, HighlightBox } from './BaseLayout.tsx';

/**
 * Internal ops alert for the prod truth signal. Sent to the platform inbox by
 * two independent senders:
 *   - prod-truth-probe (Edge fn): kind 'probe_failed' / 'recovered'.
 *   - public.prod_truth_watchdog() (SQL dead-man): kind 'probe_silent'.
 *
 * Written to be read at 2am. Every alert answers three questions in order:
 * what broke, what it does NOT mean, and what to do next. An alert that only
 * says "something is wrong" is a source of anxiety, not information.
 *
 * PII: props carry ids, codes, and timings only. Never Phil's answer text.
 */
export interface ProdTruthAlertEmailProps {
  kind: 'probe_failed' | 'probe_silent' | 'recovered';
  /** Which probe reported. Today always 'phil-v3'. */
  probe: string;
  /** One-line summary, e.g. "The prod probe has gone silent". */
  headline: string;
  /** The paragraph that explains the situation and its blast radius. */
  detail: string;
  /** ISO timestamp of the last passing heartbeat, if there has ever been one. */
  lastGoodAt?: string | null;
  /** ISO timestamp of the check that produced this alert. */
  checkedAt: string;
  /** Ordered, copy-pasteable remediation steps. */
  nextSteps?: string[];
  /** Round-trip time of the probe call, when it completed at all. */
  latencyMs?: number | null;
}

const TONE: Record<
  ProdTruthAlertEmailProps['kind'],
  { label: string; color: string; bg: string; border: string }
> = {
  probe_failed: {
    label: 'Phil is failing in production',
    color: '#8B1A1A',
    bg: '#FDF3F3',
    border: '#F0D6D6',
  },
  probe_silent: {
    label: 'Production is unobserved',
    color: '#8A5A00',
    bg: '#FDF8EF',
    border: '#EFE2C8',
  },
  recovered: { label: 'Recovered', color: '#1F5C34', bg: '#F1F8F3', border: '#D6E8DC' },
};

const fmt = (iso?: string | null): string => {
  if (!iso) return 'never';
  try {
    return new Date(iso).toUTCString();
  } catch {
    return iso;
  }
};

export function ProdTruthAlertEmail({
  kind,
  probe,
  headline,
  detail,
  lastGoodAt,
  checkedAt,
  nextSteps,
  latencyMs,
}: ProdTruthAlertEmailProps) {
  const tone = TONE[kind];

  return (
    <BaseLayout previewText={headline}>
      <Section style={{ ...styles.banner, background: tone.bg, borderColor: tone.border }}>
        <span style={{ ...styles.bannerText, color: tone.color }}>{tone.label}</span>
      </Section>

      <EmailHeading>{headline}</EmailHeading>

      <EmailText>{detail}</EmailText>

      <HighlightBox>
        <span style={styles.rowLabel}>Probe</span>
        <span style={styles.rowValue}>{probe}</span>
        <br />
        <span style={styles.rowLabel}>Detected at</span>
        <span style={styles.rowValue}>{fmt(checkedAt)}</span>
        <br />
        <span style={styles.rowLabel}>Last known good</span>
        <span style={styles.rowValue}>{fmt(lastGoodAt)}</span>
        {typeof latencyMs === 'number' ? (
          <>
            <br />
            <span style={styles.rowLabel}>Round trip</span>
            <span style={styles.rowValue}>{latencyMs} ms</span>
          </>
        ) : null}
      </HighlightBox>

      {nextSteps && nextSteps.length > 0 ? (
        <>
          <EmailText>
            <strong>What to do next</strong>
          </EmailText>
          {nextSteps.map((step, i) => (
            <Section key={i} style={styles.step}>
              <span style={styles.stepIndex}>{i + 1}</span>
              <span style={styles.stepBody}>{step}</span>
            </Section>
          ))}
        </>
      ) : null}

      <EmailText>
        <span style={styles.footnote}>
          You are receiving this because a synthetic probe asks the deployed phil a real question
          every 10 minutes and writes the verdict to prod_truth_heartbeat. It exists because
          telemetry-based alerting cannot see a total outage: a dead Phil emits no rows, and no rows
          look exactly like a quiet, healthy hour.
        </span>
      </EmailText>
    </BaseLayout>
  );
}

const styles = {
  banner: {
    borderRadius: '6px',
    borderStyle: 'solid',
    borderWidth: '1px',
    padding: '10px 14px',
    marginBottom: '20px',
  },
  bannerText: {
    fontFamily: 'Manrope, Helvetica, Arial, sans-serif',
    fontSize: '12px',
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase' as const,
  },
  rowLabel: {
    fontFamily: 'Manrope, Helvetica, Arial, sans-serif',
    fontSize: '12px',
    color: '#888888',
    display: 'inline-block',
    minWidth: '130px',
  },
  rowValue: {
    fontFamily: 'Manrope, Helvetica, Arial, sans-serif',
    fontSize: '13px',
    color: '#1a1a1a',
    fontWeight: 600,
  },
  step: { marginBottom: '10px' },
  stepIndex: {
    fontFamily: 'Manrope, Helvetica, Arial, sans-serif',
    fontSize: '11px',
    fontWeight: 700,
    color: '#D4AF37',
    display: 'inline-block',
    minWidth: '18px',
  },
  stepBody: {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    fontSize: '12px',
    color: '#444444',
    lineHeight: '1.6',
  },
  footnote: {
    fontSize: '12px',
    color: '#888888',
    lineHeight: '1.6',
  },
} as const;

ProdTruthAlertEmail.PreviewProps = {
  kind: 'probe_silent',
  probe: 'phil',
  headline: 'The prod probe has gone silent',
  detail:
    'No heartbeat in the last 45 minutes (quiet for 02:10 (hh:mm)). This does NOT mean Phil is down. It means the thing that watches Phil stopped reporting, so prod is currently unobserved and an outage would not be caught.',
  lastGoodAt: '2026-07-16T09:40:00Z',
  checkedAt: '2026-07-16T11:50:00Z',
  nextSteps: [
    'Confirm the prod-truth-probe function is still deployed: npx supabase functions list',
    "Check the cron job is scheduled and succeeding: select * from cron.job where jobname = 'prod-truth-probe';",
    'Re-ship the function if it is missing: npm run ship:edge (from .worktrees/integration, never the root)',
  ],
} as ProdTruthAlertEmailProps;

export default ProdTruthAlertEmail;
