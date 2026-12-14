import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { colors } from '@styles/tokens';

/**
 * Hand-rolled SVG area-line chart (framer-motion). The accent drives the chrome
 * (gradient, line stroke, glow, tooltip, active period pill, average stat) so a
 * caller can theme it per workspace. The accent defaults to the brand gold, so
 * existing callers are visually unchanged; Finance passes the green financial
 * accent. Peak and trend stats stay semantic (success / danger), not the accent.
 */
const GRAPH_ID_SEED = () => Math.random().toString(36).slice(2, 9);

export const LiquidGraph = ({
  data: initialData,
  labels = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
  title = 'WEEKLY ACTIVITY',
  unit = 'actions',
  animated = true,
  accent = colors.gold,
}) => {
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const [selectedPeriod, setSelectedPeriod] = useState('week');
  const [animatedData, _setAnimatedData] = useState(initialData);
  // Unique gradient/filter ids so multiple instances on a page do not collide.
  const ids = useMemo(() => {
    const seed = GRAPH_ID_SEED();
    return { gradient: `liquidGradient-${seed}`, glow: `liquidGlow-${seed}` };
  }, []);

  const data = animated ? animatedData : initialData;
  const maxVal = Math.max(...data, 1);
  const total = data.reduce((a, b) => a + b, 0);
  const average = Math.round(total / data.length);
  const trend = data[data.length - 1] > data[0] ? 'up' : 'down';

  const graphHeight = 220;
  const graphWidth = 800;
  const paddingX = 50;
  const paddingY = 30;
  const plotWidth = graphWidth - paddingX * 2;
  const plotHeight = graphHeight - paddingY * 2;

  const points = useMemo(() => {
    return data.map((val, i) => ({
      x: paddingX + (i / (data.length - 1)) * plotWidth,
      y: paddingY + plotHeight - (val / maxVal) * plotHeight,
      value: val,
    }));
  }, [data, maxVal, plotWidth, plotHeight]);

  const smoothPathD = useMemo(() => {
    if (points.length < 2) return '';
    let d = `M ${points[0].x},${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const cp1x = prev.x + (curr.x - prev.x) / 2.5;
      const cp2x = curr.x - (curr.x - prev.x) / 2.5;
      d += ` C ${cp1x},${prev.y} ${cp2x},${curr.y} ${curr.x},${curr.y}`;
    }
    return d;
  }, [points]);

  const smoothAreaD = `${smoothPathD} L ${paddingX + plotWidth},${graphHeight - paddingY} L ${paddingX},${graphHeight - paddingY} Z`;

  return (
    <div style={{ width: '100%', position: 'relative', fontFamily: '"Manrope", sans-serif' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '2rem',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '0.7rem',
              fontWeight: '900',
              color: accent,
              letterSpacing: '3px',
              marginBottom: '0.5rem',
              fontFamily: '"Manrope", sans-serif',
            }}
          >
            {title}
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: '900', color: '#FFF' }}>
            {total.toLocaleString()}{' '}
            <span style={{ fontSize: '0.8rem', color: '#555', fontWeight: '600' }}>
              TOTAL {unit.toUpperCase()}
            </span>
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            gap: '0.5rem',
            background: '#111',
            padding: '4px',
            borderRadius: '12px',
            border: '1px solid #222',
          }}
        >
          {['week', 'month', 'year'].map((p) => (
            <button
              key={p}
              onClick={() => setSelectedPeriod(p)}
              style={{
                padding: '6px 12px',
                fontSize: '0.65rem',
                fontWeight: '900',
                background: selectedPeriod === p ? accent : 'transparent',
                color: selectedPeriod === p ? '#000' : '#666',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                transition: '0.3s',
              }}
            >
              {p.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div
        style={{
          position: 'relative',
          background: '#080808',
          borderRadius: '24px',
          padding: '1rem',
          border: '1px solid rgba(255,255,255,0.03)',
        }}
      >
        <svg
          viewBox={`0 0 ${graphWidth} ${graphHeight}`}
          style={{ width: '100%', height: 'auto', overflow: 'visible' }}
        >
          <defs>
            <linearGradient id={ids.gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accent} stopOpacity="0.15" />
              <stop offset="100%" stopColor={accent} stopOpacity="0" />
            </linearGradient>
            <filter id={ids.glow}>
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Grid Lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((lvl, i) => (
            <line
              key={i}
              x1={paddingX}
              y1={paddingY + plotHeight * lvl}
              x2={paddingX + plotWidth}
              y2={paddingY + plotHeight * lvl}
              stroke="rgba(255,255,255,0.03)"
              strokeWidth="1"
            />
          ))}

          <motion.path
            d={smoothAreaD}
            fill={`url(#${ids.gradient})`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          />

          <motion.path
            d={smoothPathD}
            fill="none"
            stroke={accent}
            strokeWidth="4"
            strokeLinecap="round"
            filter={`url(#${ids.glow})`}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.5, ease: 'easeInOut' }}
          />

          {points.map((p, i) => (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r="5"
              fill="#000"
              stroke={accent}
              strokeWidth="2"
              onMouseEnter={() => setHoveredIndex(i)}
              onMouseLeave={() => setHoveredIndex(null)}
              style={{ cursor: 'pointer' }}
            />
          ))}
        </svg>

        {/* Legend */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '0 40px',
            marginTop: '1rem',
          }}
        >
          {labels.map((l, i) => (
            <div
              key={i}
              style={{ fontSize: '0.6rem', color: '#444', fontWeight: '900', letterSpacing: '1px' }}
            >
              {l}
            </div>
          ))}
        </div>

        {/* Tooltip */}
        <AnimatePresence>
          {hoveredIndex !== null && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              style={{
                position: 'absolute',
                left: points[hoveredIndex].x - 10,
                top: points[hoveredIndex].y - 50,
                background: accent,
                color: '#000',
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontWeight: '900',
                pointerEvents: 'none',
                boxShadow: '0 10px 20px rgba(0,0,0,0.3)',
              }}
            >
              {points[hoveredIndex].value}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '1rem',
          marginTop: '2rem',
        }}
      >
        {[
          { label: 'PEAK', value: maxVal, color: colors.successAlt },
          { label: 'AVERAGE', value: average, color: accent },
          {
            label: 'TREND',
            value: trend === 'up' ? 'POSITIVE' : 'NEGATIVE',
            color: trend === 'up' ? colors.successAlt : colors.errorAlt,
          },
        ].map((stat, i) => (
          <div
            key={i}
            style={{
              background: '#0C0C0C',
              padding: '1.2rem',
              borderRadius: '16px',
              border: '1px solid #161616',
            }}
          >
            <div
              style={{
                fontSize: '0.55rem',
                color: '#555',
                fontWeight: '900',
                letterSpacing: '2px',
                marginBottom: '0.5rem',
              }}
            >
              {stat.label}
            </div>
            <div style={{ fontSize: '1.1rem', fontWeight: '900', color: stat.color }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
