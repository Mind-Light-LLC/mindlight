import { neutralGlass } from '@styles/accentGlass';
import React, { useMemo, useState } from 'react';
import { ChevronRight, Wrench } from 'lucide-react';
import { resolveHandoffRowTitle } from '../utils/resolveHandoffRowTitle';

type ToolTraceEntry = Record<string, unknown> & {
  toolId?: string;
  name?: string;
  label?: string;
  pack?: string;
  status?: string;
  ok?: boolean;
  reason?: string;
  sourceCount?: number;
};

const statusTone: Record<string, { bg: string; color: string }> = {
  used: {
    bg: 'rgba(34, 197, 94, 0.12)',
    color: 'var(--ml-color-success-ink, #166534)',
  },
  skipped: {
    bg: 'rgba(100, 116, 139, 0.12)',
    color: 'var(--ml-color-text-primary, #475569)',
  },
  failed: { bg: 'rgba(220, 38, 38, 0.1)', color: 'var(--ml-color-text-primary, #b91c1c)' },
};

function toolTraceStatusUi(t: ToolTraceEntry): { toneKey: string; label: string } {
  const raw = typeof t.status === 'string' ? t.status.trim() : '';
  if (raw) {
    const toneKey = raw.toLowerCase();
    return { toneKey: statusTone[toneKey] ? toneKey : 'skipped', label: raw };
  }
  if (typeof t.ok === 'boolean') {
    return t.ok ? { toneKey: 'used', label: 'used' } : { toneKey: 'failed', label: 'failed' };
  }
  return { toneKey: 'skipped', label: 'skipped' };
}

function asToolEntries(raw: unknown): ToolTraceEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is ToolTraceEntry => x && typeof x === 'object');
}

/**
 * Compact, default-collapsed view of server {@link toolTrace} and {@link phaseSummary} on
 * the final operator assistant turn — transcript parity with the job card / processing metrics.
 */
export function PhilToolsHandoffsBlock({
  toolTrace,
  researchTrace,
  phaseSummary,
}: {
  toolTrace: unknown;
  researchTrace?: unknown;
  phaseSummary: unknown;
}) {
  const tools = useMemo(() => asToolEntries(toolTrace), [toolTrace]);
  const research = useMemo(() => asToolEntries(researchTrace), [researchTrace]);
  const phases = Array.isArray(phaseSummary) ? phaseSummary : [];

  const [open, setOpen] = useState(false);
  const count = tools.length + research.length + phases.length;
  if (count === 0) return null;

  return (
    <details
      onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}
      style={{
        marginTop: '0.4rem',
        maxWidth: '100%',
        borderRadius: '10px',
        border: '1px solid rgba(0,0,0,0.08)',
        background: String(neutralGlass().background),
        fontSize: '0.75rem',
        lineHeight: 1.45,
        color: 'var(--ml-color-text-primary, #444)',
      }}
    >
      <summary
        style={{
          listStyle: 'none',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          padding: '0.4rem 0.6rem',
          fontWeight: 600,
          color: 'var(--ml-color-text-primary, #555)',
        }}
      >
        <Wrench size={14} style={{ color: '#888', flexShrink: 0 }} />
        <span>Tools & handoffs</span>
        <span style={{ color: 'var(--ml-color-text-primary, #9ca3af)', fontWeight: 500 }}>
          ({count})
        </span>
        <ChevronRight
          size={14}
          style={{
            color: 'var(--ml-color-text-primary, #bbb)',
            marginLeft: 'auto',
            transform: open ? 'rotate(90deg)' : 'none',
            transition: 'transform 0.12s ease',
          }}
        />
      </summary>
      <div
        style={{
          padding: '0 0.65rem 0.55rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
        }}
      >
        {phases.length > 0 && (
          <div>
            <div
              style={{
                fontSize: '0.65rem',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                color: '#888',
                marginBottom: '0.2rem',
              }}
            >
              Operator pipeline
            </div>
            <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
              {phases.map((p: Record<string, unknown>, i: number) => {
                const label =
                  (typeof p.label === 'string' && p.label) ||
                  (typeof p.phase === 'string' && p.phase) ||
                  'phase';
                const st = (typeof p.status === 'string' && p.status) || '';
                return (
                  <li key={`ph-${i}`} style={{ marginBottom: '0.15rem' }}>
                    <span style={{ color: 'var(--ml-color-text-primary, #333)' }}>{label}</span>
                    {st ? (
                      <span style={{ color: '#888', marginLeft: '0.35rem' }}>({st})</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {tools.length > 0 && (
          <div>
            <div
              style={{
                fontSize: '0.65rem',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                color: '#888',
                marginBottom: '0.2rem',
              }}
            >
              Tool trace
            </div>
            <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
              {tools.map((t, i) => {
                const { toneKey, label: statusLabel } = toolTraceStatusUi(t);
                const tone = statusTone[toneKey] || statusTone.skipped;
                return (
                  <li
                    key={`${t.toolId || t.name || t.label || 't'}-${i}`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.1rem',
                      marginBottom: '0.4rem',
                      padding: '0.35rem 0.45rem',
                      borderRadius: '6px',
                      background: String(neutralGlass().background),
                      border: '1px solid rgba(0,0,0,0.04)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 600,
                          color: 'var(--ml-color-text-primary, #2a2a2a)',
                        }}
                      >
                        {resolveHandoffRowTitle(t, 'Tool')}
                      </span>
                      {t.pack ? (
                        <span
                          style={{
                            fontSize: '0.65rem',
                            color: 'var(--ml-color-text-muted, #9ca3af)',
                          }}
                        >
                          {t.pack}
                        </span>
                      ) : null}
                      <span
                        style={{
                          fontSize: '0.6rem',
                          textTransform: 'uppercase',
                          fontWeight: 700,
                          padding: '0.08rem 0.35rem',
                          borderRadius: '4px',
                          background: tone.bg,
                          color: tone.color,
                        }}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    {t.reason ? (
                      <div
                        style={{
                          color: 'var(--ml-color-text-muted, #6b7280)',
                          fontSize: '0.72rem',
                        }}
                      >
                        {t.reason}
                      </div>
                    ) : null}
                    {typeof t.sourceCount === 'number' && t.sourceCount > 0 ? (
                      <div
                        style={{
                          color: 'var(--ml-color-text-muted, #9ca3af)',
                          fontSize: '0.65rem',
                        }}
                      >
                        Sources: {t.sourceCount}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {research.length > 0 && (
          <div>
            <div
              style={{
                fontSize: '0.65rem',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                color: '#888',
                marginBottom: '0.2rem',
              }}
            >
              Research
            </div>
            <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
              {research.map((t, i) => (
                <li
                  key={`r-${i}`}
                  style={{
                    marginBottom: '0.3rem',
                    padding: '0.3rem 0.4rem',
                    borderRadius: '6px',
                    background: String(neutralGlass().background),
                    fontSize: '0.72rem',
                  }}
                >
                  {resolveHandoffRowTitle(t, 'Research step')}
                  {t.reason ? (
                    <div
                      style={{
                        color: 'var(--ml-color-text-primary, #6b7280)',
                        marginTop: '0.1rem',
                      }}
                    >
                      {t.reason}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}
