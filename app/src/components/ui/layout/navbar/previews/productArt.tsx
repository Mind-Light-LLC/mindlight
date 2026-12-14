/**
 * Preview wireframes for the Product dropdown's Meet Phil and Giving Map
 * items. The four workspace areas live in workspaceArt.tsx. Shapes and short
 * labels only (see wireKit).
 */
import { motion } from 'framer-motion';
import { Search, Sparkles } from 'lucide-react';
import { EASE, WIRE_SOFT, useTone } from './tone';
import { Bar, Card, Grow, IconTile, Lbl, Pill, Rise, Row, WireHead } from './wireKit';
import type { ArtProps } from './artTypes';

/** Three dots pulsing in turn: someone is writing. */
const Typing = () => {
  const { accent, still } = useTone();
  return (
    <div style={{ display: 'flex', gap: 4, paddingLeft: 31 }}>
      {[0, 1, 2].map((k) => (
        <motion.span
          key={k}
          animate={still ? { opacity: 0.6 } : { opacity: [0.3, 1, 0.3] }}
          transition={
            still ? { duration: 0 } : { duration: 1.2, repeat: Infinity, delay: k * 0.15 }
          }
          style={{ width: 5, height: 5, borderRadius: '50%', background: accent }}
        />
      ))}
    </div>
  );
};

export const PhilArt = ({ label, icon }: ArtProps) => (
  <>
    <WireHead icon={icon} label={label} chip="Waiting for you" />
    <Rise
      i={1}
      style={{
        alignSelf: 'flex-end',
        width: '62%',
        padding: 8,
        borderRadius: '10px 10px 2px 10px',
        background: 'rgba(255,255,255,0.07)',
        display: 'flex',
        flexDirection: 'column',
        gap: 5,
      }}
    >
      <Bar w={90} kind="title" i={1} />
      <Bar w={55} kind="title" i={2} />
    </Rise>
    <Rise i={2}>
      <Row top>
        <IconTile icon={Sparkles} size={24} />
        <Grow>
          <Bar w={92} i={3} />
          <Bar w={74} i={4} />
          <Bar w={48} i={5} />
        </Grow>
      </Row>
    </Rise>
    <Rise i={4}>
      <Card dashed>
        <Lbl>Draft for your review</Lbl>
        <Bar w={94} i={5} />
        <Bar w={82} i={6} />
        <Bar w={60} i={7} />
        <Row end>
          <Pill>Edit</Pill>
          <Pill go>Approve</Pill>
        </Row>
      </Card>
    </Rise>
    <Rise i={6}>
      <Typing />
    </Rise>
  </>
);

const POINTS: Array<[number, number]> = [
  [14, 22],
  [22, 30],
  [18, 64],
  [34, 40],
  [40, 72],
  [48, 26],
  [66, 30],
  [72, 62],
  [80, 40],
  [86, 74],
  [30, 84],
  [62, 80],
];

export const MapArt = ({ label, icon }: ArtProps) => {
  const { accent, still } = useTone();
  return (
    <>
      <WireHead icon={icon} label={label} chip="Live" />
      <Rise i={1}>
        <Row>
          <Search size={11} color="rgba(255,255,255,0.42)" />
          <Grow>
            <Bar w={54} i={1} />
          </Grow>
        </Row>
      </Rise>
      <Rise
        i={2}
        style={{
          position: 'relative',
          flex: 1,
          minHeight: 150,
          borderRadius: 10,
          overflow: 'hidden',
          border: `1px solid ${WIRE_SOFT}`,
          background:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.045) 0 1px, transparent 1px 16px), repeating-linear-gradient(90deg, rgba(255,255,255,0.045) 0 1px, transparent 1px 16px)',
        }}
      >
        {POINTS.map(([x, y], k) => (
          <motion.span
            key={`${x}-${y}`}
            initial={still ? false : { scale: 0 }}
            animate={{ scale: 1 }}
            transition={
              still ? { duration: 0 } : { duration: 0.35, ease: EASE, delay: 0.15 + k * 0.045 }
            }
            style={{
              position: 'absolute',
              left: `${x}%`,
              top: `${y}%`,
              width: 7,
              height: 7,
              margin: -3.5,
              borderRadius: '50%',
              background: accent,
              opacity: 0.6,
            }}
          />
        ))}
        <span
          style={{
            position: 'absolute',
            left: '58%',
            top: '40%',
            width: 12,
            height: 12,
            margin: -6,
            borderRadius: '50%',
            background: accent,
          }}
        >
          {still ? null : (
            <motion.span
              animate={{ scale: [0.5, 2], opacity: [1, 0] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
              style={{
                position: 'absolute',
                inset: -6,
                borderRadius: '50%',
                border: `1.5px solid ${accent}`,
              }}
            />
          )}
        </span>
        <div style={{ position: 'absolute', left: 10, bottom: 10, width: '56%' }}>
          <div
            style={{
              padding: 9,
              borderRadius: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              background: 'rgba(16,15,13,0.92)',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <Bar w={84} kind="title" i={6} />
            <Bar w={56} i={7} />
            <Row end>
              <Pill go>View</Pill>
            </Row>
          </div>
        </div>
      </Rise>
    </>
  );
};
