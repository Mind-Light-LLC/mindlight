import React, { useState } from 'react';
import shellStyles from './landingShell.module.css';
import secStyles from './landingSections.module.css';

const MODEL_CARDS = [
  {
    code: 'phil-31b-router',
    codeColor: '#ebc969',
    title: 'Routing & memory',
    body: 'Reads incoming chats, SMS texts, and iMessages in milliseconds to open the right workspace room, title threads, and flag standing facts for review.',
    laneY: 42,
    nodeLabel: 'phil-31b-router · Routing & memory',
  },
  {
    code: 'phil-31b-lam-ops',
    codeColor: '#ebc969',
    title: 'Answers & staged actions',
    body: 'Answers budget, grant, donor, and pantry questions from your record with clickable citations, and stages proposed edits for a human yes.',
    laneY: 88,
    nodeLabel: 'phil-31b-lam-ops · Cited Q&A',
  },
  {
    code: 'phil-31b-drafter',
    codeColor: '#ebc969',
    title: 'Grant & donor writing',
    body: 'Writes grant LOIs, post-award narratives, board summaries, and donor thank-you letters in your organization’s voice from your Answer Library.',
    laneY: 134,
    nodeLabel: 'phil-31b-drafter · Grant & letter drafts',
  },
  {
    code: 'Vision · Search · Voice',
    codeColor: '#a1a1aa',
    title: 'Photos, PDFs & voice',
    body: 'Multimodal vision counts pantry delivery photos and reads PDFs, embeddings index grant clauses for search, and voice handles spoken check-ins.',
    laneY: 180,
    nodeLabel: 'Photos, PDF search & live voice',
  },
] as const;

export function LandingModelsSection(): JSX.Element {
  const [activeIdx, setActiveIdx] = useState(0);

  return (
    <section
      id="sec-model"
      tabIndex={-1}
      data-draw-section="true"
      className={`${shellStyles.sectionWrap} ${secStyles.v8SurfaceEvening}`}
      style={{ background: '#13141a', color: '#f4f4f5', paddingTop: 20 }}
    >
      <div className={shellStyles.sectionContainer}>
        <div className={`${shellStyles.drawLine} ${shellStyles.drawLineDark}`} />

        <div
          className={secStyles.v8Card}
          style={{ padding: '32px 30px', background: 'rgba(24, 25, 32, 0.96)', gap: 24 }}
        >
          <div
            data-scroll-fade="true"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: 18,
            }}
          >
            <div style={{ maxWidth: 720 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#ebc969' }}>
                Our fine-tuned models · Hosted in Mind Light’s AWS
              </div>
              <h2
                className={shellStyles.mlSerif}
                style={{
                  margin: '6px 0 8px',
                  fontSize: 'clamp(1.85rem, 3.1vw, 2.65rem)',
                  fontWeight: 500,
                  lineHeight: 1.08,
                  letterSpacing: '-0.02em',
                }}
              >
                Your record in the middle, wired to the right model for each job.
              </h2>
              <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.56, color: '#a1a1aa' }}>
                Instead of sending every prompt to one general-purpose chatbot, Mind Light serves
                its own fine-tuned Gemma 4 31B model inside Mind Light’s AWS account with three
                specialized adapters, alongside dedicated tools for photos, document search, and
                voice.
              </p>
            </div>

            <div style={{ fontSize: 12, color: '#a1a1aa' }}>
              <div style={{ fontWeight: 600, color: '#f4f4f5' }}>Gemma 4 31B · Mind Light AWS</div>
              <div style={{ marginTop: 2 }}>Zero customer workspaces used in training</div>
            </div>
          </div>

          {/* Clean Hairline Wiring Diagram */}
          <div
            style={{
              borderRadius: 18,
              border: '1px solid rgba(255, 255, 255, 0.08)',
              background: '#111218',
              padding: '20px 22px',
              overflowX: 'auto',
            }}
          >
            <svg
              viewBox="0 0 860 220"
              style={{ width: '100%', minWidth: 640, height: 210 }}
              aria-hidden="true"
            >
              {MODEL_CARDS.map((m, idx) => {
                const selected = idx === activeIdx;
                const stroke = selected ? '#ebc969' : 'rgba(255, 255, 255, 0.18)';
                const width = selected ? 2 : 1.25;
                return (
                  <g key={m.code}>
                    <path
                      d={`M 230 110 C 295 110, 305 ${m.laneY}, 350 ${m.laneY}`}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={width}
                    />
                    <path
                      d={`M 560 ${m.laneY} C 605 ${m.laneY}, 615 110, 660 110`}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={width}
                    />
                    <rect
                      x="350"
                      y={m.laneY - 17}
                      width="210"
                      height="34"
                      rx="10"
                      fill="#181a23"
                      stroke={selected ? 'rgba(235, 201, 105, 0.55)' : 'rgba(255, 255, 255, 0.16)'}
                    />
                    <text
                      x="455"
                      y={m.laneY + 4}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="600"
                      fill="#f4f4f5"
                    >
                      {m.nodeLabel}
                    </text>
                  </g>
                );
              })}

              <rect
                x="76"
                y="74"
                width="154"
                height="72"
                rx="16"
                fill="#181a23"
                stroke="rgba(235, 201, 105, 0.50)"
                strokeWidth="1.4"
              />
              <text
                x="153"
                y="104"
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#ebc969"
              >
                Your governed record
              </text>
              <text x="153" y="122" textAnchor="middle" fontSize="9.5" fill="#a1a1aa">
                Scoped to the user’s role
              </text>

              <rect
                x="660"
                y="74"
                width="154"
                height="72"
                rx="16"
                fill="#181a23"
                stroke="rgba(255, 255, 255, 0.22)"
                strokeWidth="1.3"
              />
              <text
                x="737"
                y="104"
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#f4f4f5"
              >
                Citations &amp; human yes
              </text>
              <text x="737" y="122" textAnchor="middle" fontSize="9.5" fill="#a1a1aa">
                Uncited lines stripped
              </text>
            </svg>
          </div>

          {/* 4 Interactive Model Role Cards */}
          <div className={secStyles.fourColGrid}>
            {MODEL_CARDS.map((m, idx) => {
              const selected = idx === activeIdx;
              return (
                <button
                  key={m.code}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setActiveIdx(idx)}
                  style={{
                    textAlign: 'left',
                    padding: 20,
                    borderRadius: 18,
                    border: selected
                      ? '1.5px solid rgba(235, 201, 105, 0.55)'
                      : '1px solid rgba(255, 255, 255, 0.09)',
                    background: '#181a23',
                    color: '#f4f4f5',
                    cursor: 'pointer',
                    transition: 'transform 180ms ease, border-color 180ms ease',
                    transform: selected ? 'translateY(-2px)' : 'none',
                  }}
                >
                  <div className={shellStyles.mlMono} style={{ fontSize: 11, color: m.codeColor }}>
                    {m.code}
                  </div>
                  <div
                    className={shellStyles.mlSerif}
                    style={{ fontSize: 18, fontWeight: 500, color: '#f4f4f5', marginTop: 8 }}
                  >
                    {m.title}
                  </div>
                  <p
                    style={{
                      margin: '8px 0 0',
                      fontSize: 12.5,
                      lineHeight: 1.52,
                      color: '#a1a1aa',
                    }}
                  >
                    {m.body}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
