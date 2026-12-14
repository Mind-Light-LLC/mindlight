/**
 * SVG figures for "Anatomy of an honest answer". Static, accessible
 * (role img + title/desc), and styled with the blog tokens. Wide figures
 * scroll inside their own container so the article never scrolls sideways.
 */
import React from 'react';
import { BLOG, SANS } from '../../blogStyles';

const scrollWrap: React.CSSProperties = { overflowX: 'auto' };

const boxFill = BLOG.card;
const boxStroke = BLOG.hair;
const accent = BLOG.goldDeep;
const accentSoft = BLOG.goldSoft;
const ink = BLOG.ink;
const muted = BLOG.muted;

function ArrowDefs({ id, stroke }: { id: string; stroke: string }) {
  return (
    <defs>
      <marker
        id={id}
        viewBox="0 0 10 10"
        refX="8"
        refY="5"
        markerWidth="7"
        markerHeight="7"
        orient="auto"
      >
        <path
          d="M1 1L9 5L1 9"
          fill="none"
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </marker>
    </defs>
  );
}

export function PipelineFigure() {
  return (
    <div style={scrollWrap}>
      <svg
        viewBox="0 0 700 240"
        role="img"
        aria-label="Pipeline diagram: a question flows through access checks and a router into either a specialist skill or the research loop, then verification, then a typed answer"
        xmlns="http://www.w3.org/2000/svg"
        style={{ minWidth: 620, display: 'block', width: '100%', height: 'auto' }}
      >
        <ArrowDefs id="blog-fig1-arrow" stroke={muted} />
        <g fontFamily={SANS}>
          <rect x="8" y="86" width="104" height="58" rx="8" fill={boxFill} stroke={boxStroke} />
          <text x="60" y="111" textAnchor="middle" fontSize="13" fontWeight="700" fill={ink}>
            Your question
          </text>
          <text x="60" y="128" textAnchor="middle" fontSize="11" fill={muted}>
            chat, any device
          </text>
          <line
            x1="112"
            y1="115"
            x2="136"
            y2="115"
            stroke={muted}
            strokeWidth="1.2"
            markerEnd="url(#blog-fig1-arrow)"
          />
          <rect x="140" y="86" width="110" height="58" rx="8" fill={boxFill} stroke={boxStroke} />
          <text x="195" y="111" textAnchor="middle" fontSize="13" fontWeight="700" fill={ink}>
            Access checks
          </text>
          <text x="195" y="128" textAnchor="middle" fontSize="11" fill={muted}>
            your workspace only
          </text>
          <line
            x1="250"
            y1="115"
            x2="274"
            y2="115"
            stroke={muted}
            strokeWidth="1.2"
            markerEnd="url(#blog-fig1-arrow)"
          />
          <rect x="278" y="86" width="96" height="58" rx="8" fill={accentSoft} stroke={accent} />
          <text x="326" y="111" textAnchor="middle" fontSize="13" fontWeight="700" fill={accent}>
            Router
          </text>
          <text x="326" y="128" textAnchor="middle" fontSize="11" fill={muted}>
            deterministic
          </text>
          <path
            d="M374 104 h18 V52 h18"
            fill="none"
            stroke={muted}
            strokeWidth="1.2"
            markerEnd="url(#blog-fig1-arrow)"
          />
          <path
            d="M374 126 h18 V188 h18"
            fill="none"
            stroke={muted}
            strokeWidth="1.2"
            markerEnd="url(#blog-fig1-arrow)"
          />
          <rect x="414" y="22" width="132" height="60" rx="8" fill={boxFill} stroke={boxStroke} />
          <text x="480" y="45" textAnchor="middle" fontSize="13" fontWeight="700" fill={ink}>
            Specialist skills
          </text>
          <text x="480" y="62" textAnchor="middle" fontSize="11" fill={muted}>
            grants, mission, docs
          </text>
          <rect x="414" y="158" width="132" height="60" rx="8" fill={boxFill} stroke={boxStroke} />
          <text x="480" y="181" textAnchor="middle" fontSize="13" fontWeight="700" fill={ink}>
            Research loop
          </text>
          <text x="480" y="198" textAnchor="middle" fontSize="11" fill={muted}>
            12 read-only tools
          </text>
          <path
            d="M546 52 h20 V104 h16"
            fill="none"
            stroke={muted}
            strokeWidth="1.2"
            markerEnd="url(#blog-fig1-arrow)"
          />
          <path
            d="M546 188 h20 V126 h16"
            fill="none"
            stroke={muted}
            strokeWidth="1.2"
            markerEnd="url(#blog-fig1-arrow)"
          />
          <rect x="586" y="86" width="106" height="58" rx="8" fill={accentSoft} stroke={accent} />
          <text x="639" y="111" textAnchor="middle" fontSize="13" fontWeight="700" fill={accent}>
            Verification
          </text>
          <text x="639" y="128" textAnchor="middle" fontSize="11" fill={muted}>
            then a typed answer
          </text>
        </g>
      </svg>
    </div>
  );
}

const BATTERY_ROWS: { label: string; width: number; count: string; dashed?: boolean }[] = [
  { label: 'Engine tests', width: 420, count: '1,418' },
  { label: 'Live-engine golden checks', width: 193, count: '653' },
  { label: 'Interface tests', width: 181, count: '612' },
  { label: 'Frozen behavior cases', width: 24, count: '41, pass bar 100%' },
  { label: 'Model-graded review', width: 24, count: 'nightly, over golden answers', dashed: true },
];

export function BatteryFigure() {
  return (
    <div style={scrollWrap}>
      <svg
        viewBox="0 0 700 240"
        role="img"
        aria-label="Horizontal bars: 1,418 engine tests, 653 live-engine golden checks, 612 interface tests, 41 frozen behavior cases, plus a nightly model-graded review"
        xmlns="http://www.w3.org/2000/svg"
        style={{ minWidth: 560, display: 'block', width: '100%', height: 'auto' }}
      >
        <g fontFamily={SANS} fontSize="13">
          {BATTERY_ROWS.map((row, i) => {
            const y = 14 + i * 44;
            return (
              <g key={row.label}>
                <text x="0" y={y + 12} fill={ink} fontWeight="700">
                  {row.label}
                </text>
                <rect
                  x="220"
                  y={y}
                  width={row.width}
                  height="18"
                  rx="4"
                  fill={row.dashed ? 'none' : accent}
                  stroke={row.dashed ? accent : 'none'}
                  strokeDasharray={row.dashed ? '4 3' : undefined}
                  opacity={row.dashed ? 1 : 1 - i * 0.12}
                />
                <text
                  x={228 + row.width}
                  y={y + 14}
                  fill={row.dashed ? muted : ink}
                  fontSize="12.5"
                >
                  {row.count}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

const LOOP_NODES: { x: number; w: number; title: string; sub: string[]; accented?: boolean }[] = [
  { x: 20, w: 140, title: 'You work', sub: ['ask, draft, review'] },
  { x: 196, w: 150, title: 'You react', sub: ['approve, edit, rate'] },
  {
    x: 382,
    w: 150,
    title: 'Preference pairs',
    sub: ['your edit vs the draft,', 'scrubbed of personal data'],
  },
  { x: 568, w: 118, title: 'Human review', sub: ['then the exams'], accented: true },
];

export function LearningLoopFigure() {
  return (
    <div style={scrollWrap}>
      <svg
        viewBox="0 0 700 220"
        role="img"
        aria-label="A cycle: you ask, Phil answers with sources, you react by approving or editing, reactions become reviewed preference pairs, and improvements ship only after passing the exam suite"
        xmlns="http://www.w3.org/2000/svg"
        style={{ minWidth: 560, display: 'block', width: '100%', height: 'auto' }}
      >
        <ArrowDefs id="blog-fig4-arrow" stroke={accent} />
        <g fontFamily={SANS}>
          {LOOP_NODES.map((node) => (
            <g key={node.title}>
              <rect
                x={node.x}
                y="80"
                width={node.w}
                height="60"
                rx="8"
                fill={node.accented ? accentSoft : boxFill}
                stroke={node.accented ? accent : boxStroke}
              />
              <text
                x={node.x + node.w / 2}
                y={node.sub.length > 1 ? 99 : 105}
                textAnchor="middle"
                fontSize="13"
                fontWeight="700"
                fill={node.accented ? accent : ink}
              >
                {node.title}
              </text>
              {node.sub.map((line, i) => (
                <text
                  key={line}
                  x={node.x + node.w / 2}
                  y={(node.sub.length > 1 ? 116 : 122) + i * 14}
                  textAnchor="middle"
                  fontSize="11"
                  fill={muted}
                >
                  {line}
                </text>
              ))}
            </g>
          ))}
          <line
            x1="160"
            y1="110"
            x2="192"
            y2="110"
            stroke={accent}
            strokeWidth="1.2"
            markerEnd="url(#blog-fig4-arrow)"
          />
          <line
            x1="346"
            y1="110"
            x2="378"
            y2="110"
            stroke={accent}
            strokeWidth="1.2"
            markerEnd="url(#blog-fig4-arrow)"
          />
          <line
            x1="532"
            y1="110"
            x2="564"
            y2="110"
            stroke={accent}
            strokeWidth="1.2"
            markerEnd="url(#blog-fig4-arrow)"
          />
          <path
            d="M627 140 V178 H90 V144"
            fill="none"
            stroke={accent}
            strokeWidth="1.2"
            strokeDasharray="5 4"
            markerEnd="url(#blog-fig4-arrow)"
          />
          <text x="358" y="196" textAnchor="middle" fontSize="11" fill={muted}>
            improvements ship only after passing the full battery, then the loop begins again
          </text>
        </g>
      </svg>
    </div>
  );
}
