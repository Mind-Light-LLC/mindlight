/**
 * Preview wireframes for the four workspace areas in the Product dropdown
 * (Grants, Donors, Programs, Finances), each a simplified sketch of what that
 * area's page shows. Shapes and short labels only (see wireKit).
 */
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { EASE, WARN, WIRE_SOFT, useTone } from './tone';
import { Bar, Card, Grow, Lbl, Pill, Rise, Row, WireHead } from './wireKit';
import { Bars, Check, Dot } from './wireMarks';
import type { ArtProps } from './artTypes';

const KanbanCard = ({ hot, w }: { hot?: boolean; w: number }) => {
  const { accent, glow, still } = useTone();
  const loop = hot && !still;
  return (
    <motion.div
      animate={
        loop
          ? { x: ['0%', '0%', '112%', '112%', '112%', '0%'], opacity: [1, 1, 1, 1, 0, 1] }
          : undefined
      }
      transition={
        loop
          ? {
              duration: 3.6,
              times: [0, 0.35, 0.5, 0.8, 0.9, 1],
              repeat: Infinity,
              delay: 1.2,
              ease: EASE,
            }
          : undefined
      }
      style={{
        padding: 5,
        borderRadius: 6,
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        background: 'rgba(255,255,255,0.06)',
        border: `1px solid ${hot ? accent : WIRE_SOFT}`,
        boxShadow: hot ? `0 0 0 3px ${glow}` : undefined,
      }}
    >
      <Bar w={w} kind={hot ? 'accent' : 'line'} />
      <Bar w={w - 30} />
    </motion.div>
  );
};

const Column = ({ title, children }: { title: string; children: ReactNode }) => (
  <div
    style={{
      minWidth: 0,
      padding: 6,
      borderRadius: 8,
      display: 'flex',
      flexDirection: 'column',
      gap: 5,
      background: 'rgba(255,255,255,0.025)',
      border: `1px solid ${WIRE_SOFT}`,
    }}
  >
    <Lbl tight>{title}</Lbl>
    {children}
  </div>
);

export const GrantsArt = ({ label, icon }: ArtProps) => (
  <>
    <WireHead icon={icon} label={label} chip="Deadline soon" />
    <Rise i={1}>
      <Card>
        <Lbl>Funders that fit</Lbl>
        <Row>
          <Dot />
          <Grow>
            <Bar w={78} kind="title" i={2} />
          </Grow>
          <Pill>Strong fit</Pill>
        </Row>
        <Row>
          <Dot opacity={0.45} />
          <Grow>
            <Bar w={60} kind="title" i={3} />
          </Grow>
          <Pill>Good fit</Pill>
        </Row>
      </Card>
    </Rise>
    <Rise i={3} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
      <Column title="Research">
        <KanbanCard w={80} />
        <KanbanCard w={64} />
      </Column>
      <Column title="Drafting">
        <KanbanCard w={86} hot />
        <KanbanCard w={70} />
      </Column>
      <Column title="Submitted">
        <KanbanCard w={72} />
      </Column>
    </Rise>
  </>
);

export const DonorsArt = ({ label, icon }: ArtProps) => {
  const { accent, glow } = useTone();
  return (
    <>
      <WireHead icon={icon} label={label} chip="One record" />
      <Rise i={1}>
        <Row>
          <span
            style={{
              width: 30,
              height: 30,
              flex: 'none',
              borderRadius: '50%',
              background: glow,
              border: `1px solid ${accent}`,
            }}
          />
          <Grow>
            <Bar w={70} kind="title" i={1} />
            <Bar w={42} i={2} />
          </Grow>
          <Pill>Monthly</Pill>
        </Row>
      </Rise>
      <Rise i={2}>
        <Card>
          <Lbl>Giving history</Lbl>
          <Bars heights={[30, 45, 38, 60, 52, 70, 48, 66, 58, 80, 74, 92]} />
        </Card>
      </Rise>
      <Rise i={4}>
        <Card>
          <Lbl>Thank-you note in your voice</Lbl>
          <Bar w={92} i={5} />
          <Bar w={86} i={6} />
          <Bar w={40} i={7} />
          <Row end>
            <Pill go>Approve and send</Pill>
          </Row>
        </Card>
      </Rise>
    </>
  );
};

export const ProgramsArt = ({ label, icon }: ArtProps) => {
  const { accent } = useTone();
  const rows: Array<[number, number, number]> = [
    [0.9, 14, 72],
    [0.6, 9, 56],
    [0.35, 5, 64],
  ];
  return (
    <>
      <WireHead icon={icon} label={label} chip="Who it serves" />
      <Card gap={10}>
        {rows.map(([o, n, w], i) => (
          <Rise key={w} i={i + 1}>
            <Row>
              <span
                style={{
                  width: 22,
                  height: 22,
                  flex: 'none',
                  borderRadius: 6,
                  background: accent,
                  opacity: o,
                }}
              />
              <Grow>
                <Bar w={w} kind="title" i={i + 1} />
                <Bar w={w - 22} i={i + 2} />
              </Grow>
              <span
                style={{
                  width: 60,
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 3,
                  justifyContent: 'flex-end',
                }}
              >
                {Array.from({ length: n }, (_, k) => (
                  <span
                    key={k}
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: accent,
                      opacity: 0.55,
                    }}
                  />
                ))}
              </span>
            </Row>
          </Rise>
        ))}
      </Card>
      <Rise i={5}>
        <Card>
          <Lbl>People served, by program</Lbl>
          <div style={{ display: 'flex', gap: 2, height: 8, borderRadius: 8, overflow: 'hidden' }}>
            {[50, 30, 20].map((w, k) => (
              <span key={w} style={{ width: `${w}%`, background: accent, opacity: 1 - k * 0.35 }} />
            ))}
          </div>
        </Card>
      </Rise>
    </>
  );
};

const SPARKS = [
  'M0 16 L12 13 L24 14 L36 8 L48 9 L60 4',
  'M0 12 L12 12 L24 10 L36 11 L48 9 L60 9',
  'M0 6 L12 9 L24 8 L36 12 L48 11 L60 14',
];

export const FinancesArt = ({ label, icon }: ArtProps) => {
  const { accent } = useTone();
  return (
    <>
      <WireHead icon={icon} label={label} chip="Up to date" />
      <Rise i={1} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
        {['Cash', 'Restricted', 'Spending'].map((t, k) => (
          <div
            key={t}
            style={{
              minWidth: 0,
              padding: 7,
              borderRadius: 8,
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
              background: 'rgba(255,255,255,0.04)',
              border: `1px solid ${WIRE_SOFT}`,
            }}
          >
            <Lbl tight>{t}</Lbl>
            <svg
              viewBox="0 0 60 22"
              preserveAspectRatio="none"
              style={{ width: '100%', height: 22, display: 'block' }}
            >
              <path
                d={SPARKS[k]}
                fill="none"
                stroke={accent}
                strokeWidth={1.6}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
        ))}
      </Rise>
      <Rise i={3}>
        <Card>
          <Lbl>Needs a decision</Lbl>
          {[74, 58].map((w, k) => (
            <Row key={w}>
              <Dot colour={WARN} />
              <Grow>
                <Bar w={w} kind="title" i={3 + k} />
              </Grow>
              <Pill go>Review</Pill>
            </Row>
          ))}
        </Card>
      </Rise>
      <Rise i={5}>
        <Card>
          <Lbl>Ready to report</Lbl>
          {[66, 80].map((w, k) => (
            <Row key={w}>
              <Check />
              <Grow>
                <Bar w={w} kind="title" i={5 + k} />
              </Grow>
            </Row>
          ))}
        </Card>
      </Rise>
    </>
  );
};
