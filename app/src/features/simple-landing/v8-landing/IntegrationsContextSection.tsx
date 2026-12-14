import React, { useState } from 'react';
import { getAppTileBackground, IntegrationAppIcon } from './integrationAppLogos';
import { IntegrationProvenanceFooter } from './IntegrationProvenanceFooter';
import { INTEGRATIONS_A, type IntegrationKey, type IntegrationMeta } from './integrationsDataA';
import { INTEGRATIONS_B } from './integrationsDataB';
import secStyles from './landingSections.module.css';
import shellStyles from './landingShell.module.css';

const ALL_INTEGRATIONS: ReadonlyArray<IntegrationMeta> = [...INTEGRATIONS_A, ...INTEGRATIONS_B];

export function IntegrationsContextSection(): JSX.Element {
  const [selectedKey, setSelectedKey] = useState<IntegrationKey>('googledrive');
  const active = ALL_INTEGRATIONS.find((item) => item.key === selectedKey) ?? ALL_INTEGRATIONS[0];
  const wireInD = `M 2 ${active.laneY} C 52 ${active.laneY}, 58 80, 84 80`;
  const wireOutD =
    active.outY === 80
      ? 'M 156 80 L 238 80'
      : `M 156 80 C 188 80, 196 ${active.outY}, 238 ${active.outY}`;

  return (
    <section
      id="sec-integrations"
      tabIndex={-1}
      data-draw-section="true"
      className={`${shellStyles.sectionWrap} ${secStyles.v8SurfaceMorning}`}
      style={{ background: '#f8f5ec' }}
    >
      <div className={shellStyles.sectionContainer}>
        <div className={shellStyles.drawLine} />

        <div
          data-scroll-fade="true"
          style={{ maxWidth: 760, margin: '0 auto', textAlign: 'center' }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: '#785c16' }}>
            Integrations &amp; context
          </div>
          <h2
            className={shellStyles.mlSerif}
            style={{
              margin: '6px 0 8px',
              fontSize: 'clamp(1.95rem, 3.5vw, 3.05rem)',
              fontWeight: 600,
              lineHeight: 1.06,
              letterSpacing: '-0.02em',
            }}
          >
            Your apps, files, memory, and staff flow into one record.
          </h2>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: '#52525b' }}>
            Keep the tools your team already runs. Click any icon below to see what Mind Light reads
            from it and how Phil cites it.
          </p>
        </div>

        <div className={secStyles.v8Card} style={{ padding: '26px 28px', background: '#ffffff' }}>
          <div className={secStyles.threeColIntegrations}>
            <div
              className={secStyles.scatterStage}
              role="group"
              aria-label="Integrations and organizational sources"
            >
              {ALL_INTEGRATIONS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  aria-label={item.shortLabel}
                  aria-pressed={item.key === selectedKey}
                  className={secStyles.appSquircle}
                  style={{
                    ['--sx' as string]: item.sx,
                    ['--sy' as string]: item.sy,
                    ['--app-bg' as string]: getAppTileBackground(item.key),
                  }}
                  onClick={() => setSelectedKey(item.key)}
                >
                  <IntegrationAppIcon keyName={item.key} />
                  <span className={secStyles.appSquircleTip}>{item.shortLabel}</span>
                </button>
              ))}
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg
                viewBox="0 0 240 160"
                style={{ width: '100%', maxWidth: 240, height: 156 }}
                aria-hidden="true"
              >
                <path
                  d="M 2 24 C 52 24, 58 80, 84 80"
                  fill="none"
                  stroke="rgba(24,24,27,0.12)"
                  strokeWidth="1.2"
                />
                <path
                  d="M 2 54 C 52 54, 58 80, 84 80"
                  fill="none"
                  stroke="rgba(24,24,27,0.12)"
                  strokeWidth="1.2"
                />
                <path
                  d="M 2 104 C 52 104, 58 80, 84 80"
                  fill="none"
                  stroke="rgba(24,24,27,0.12)"
                  strokeWidth="1.2"
                />
                <path
                  d="M 2 134 C 52 134, 58 80, 84 80"
                  fill="none"
                  stroke="rgba(24,24,27,0.12)"
                  strokeWidth="1.2"
                />
                <path
                  d="M 156 80 C 188 80, 196 44, 238 44"
                  fill="none"
                  stroke="rgba(24,24,27,0.12)"
                  strokeWidth="1.2"
                />
                <path
                  d="M 156 80 L 238 80"
                  fill="none"
                  stroke="rgba(24,24,27,0.12)"
                  strokeWidth="1.2"
                />
                <path
                  d="M 156 80 C 188 80, 196 116, 238 116"
                  fill="none"
                  stroke="rgba(24,24,27,0.12)"
                  strokeWidth="1.2"
                />
                <path d={wireInD} fill="none" stroke={active.color} strokeWidth="2.2" />
                <path d={wireOutD} fill="none" stroke={active.color} strokeWidth="2.2" />
                <circle
                  cx="120"
                  cy="80"
                  r="36"
                  fill="#faf8f2"
                  stroke={active.color}
                  strokeWidth="1.5"
                />
                <text
                  x="120"
                  y="76"
                  textAnchor="middle"
                  fontSize="8"
                  fontWeight="700"
                  letterSpacing="0.08em"
                  fill="#52525b"
                >
                  GOVERNED
                </text>
                <text
                  x="120"
                  y="88"
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="800"
                  fill="#09090b"
                >
                  RECORD
                </text>
              </svg>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  paddingBottom: 14,
                  borderBottom: '1px solid rgba(24, 24, 27, 0.09)',
                }}
              >
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    border: '1px solid rgba(24, 24, 27, 0.09)',
                    background: getAppTileBackground(active.key),
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <IntegrationAppIcon keyName={active.key} />
                </div>
                <div>
                  <h3
                    className={shellStyles.mlSerif}
                    style={{ margin: 0, fontSize: 20, fontWeight: 600, color: '#09090b' }}
                  >
                    {active.title}
                  </h3>
                  <div style={{ fontSize: 12, color: '#71717a', marginTop: 2 }}>{active.rooms}</div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: 11.5, fontWeight: 600, color: '#71717a', marginBottom: 4 }}>
                  Pulled into your workspace
                </div>
                <div style={{ borderBottom: '1px solid rgba(24, 24, 27, 0.08)' }}>
                  {active.pulledRows.map(([left, right], i) => (
                    <div
                      key={left}
                      style={{
                        padding: '8px 0',
                        display: 'flex',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        gap: 12,
                        borderTop: i > 0 ? '1px solid rgba(24, 24, 27, 0.08)' : 'none',
                        fontSize: 13.5,
                      }}
                    >
                      <span style={{ fontWeight: 500, color: '#18181b' }}>{left}</span>
                      <span
                        className={shellStyles.mlMono}
                        style={{ fontSize: 12, color: '#71717a', flexShrink: 0 }}
                      >
                        {right}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <IntegrationProvenanceFooter active={active} />
        </div>
      </div>
    </section>
  );
}
