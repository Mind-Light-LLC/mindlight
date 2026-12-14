import React from 'react';
import { motion } from 'framer-motion';
import {
  GLASS_WIRE_COLORS,
  LEFT_Y,
  buildOutgoingBranch,
  type TaskSummaryChip,
  type WorkflowLaneId,
} from './stackConvergenceTasksData';
import styles from './onePlatformPublicBenefit.module.css';

export interface StackConvergenceWiresSvgProps {
  visibleTasks: readonly TaskSummaryChip[];
}

export function StackConvergenceWiresSvg({
  visibleTasks,
}: StackConvergenceWiresSvgProps): React.ReactElement {
  return (
    <svg
      className={styles.convFullSvg}
      viewBox="0 0 660 360"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mlLeftTaperMaskGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="white" stopOpacity="0" />
          <stop offset="16%" stopColor="white" stopOpacity="0.85" />
          <stop offset="35%" stopColor="white" stopOpacity="1" />
          <stop offset="100%" stopColor="white" stopOpacity="1" />
        </linearGradient>
        <mask id="mlLeftTaperMask">
          <rect x="0" y="0" width="120" height="360" fill="url(#mlLeftTaperMaskGrad)" />
          <rect x="120" y="0" width="540" height="360" fill="white" />
        </mask>
      </defs>

      <g mask="url(#mlLeftTaperMask)">
        {(Object.keys(LEFT_Y) as WorkflowLaneId[]).map((laneId, idx) => {
          const y = LEFT_Y[laneId];
          const c = GLASS_WIRE_COLORS[laneId];
          const leftPath = `M 0 ${y} C 56 ${y}, 66 180, 120 180`;
          return (
            <g key={`in-${laneId}`}>
              <path
                d={leftPath}
                fill="none"
                stroke={c.glow}
                strokeOpacity={0.13}
                strokeWidth={7.5}
                strokeLinecap="round"
              />
              <path
                d={leftPath}
                fill="none"
                stroke={c.mid}
                strokeOpacity={0.32}
                strokeWidth={3.4}
                strokeLinecap="round"
              />
              <path
                d={leftPath}
                fill="none"
                stroke="rgba(255, 255, 255, 0.88)"
                strokeWidth={1.1}
                strokeLinecap="round"
              />
              <path
                d={leftPath}
                fill="none"
                stroke={c.beam}
                strokeWidth={2.6}
                strokeLinecap="round"
                className={styles.convPulseLine}
                style={{ animationDelay: `${idx * 0.42}s` }}
              />
            </g>
          );
        })}
      </g>

      {visibleTasks.map((chip, idx) => {
        const c = GLASS_WIRE_COLORS[chip.laneId];
        const { endX, endY } = buildOutgoingBranch(chip);
        const cp1X = chip.col === 0 ? 172 : 210;
        const cp2X = chip.col === 0 ? endX - 46 : endX - 115;
        const rightPath = `M 120 180 C ${cp1X} 180, ${cp2X} ${endY}, ${endX} ${endY}`;
        return (
          <g key={`out-slot-${idx}`}>
            <motion.path
              animate={{ d: rightPath }}
              transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
              fill="none"
              stroke={c.glow}
              strokeOpacity={chip.col === 0 ? 0.13 : 0.09}
              strokeWidth={chip.col === 0 ? 7.2 : 6}
              strokeLinecap="round"
            />
            <motion.path
              animate={{ d: rightPath }}
              transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
              fill="none"
              stroke={c.mid}
              strokeOpacity={chip.col === 0 ? 0.3 : 0.22}
              strokeWidth={chip.col === 0 ? 3.2 : 2.6}
              strokeLinecap="round"
            />
            <motion.path
              animate={{ d: rightPath }}
              transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
              fill="none"
              stroke="rgba(255, 255, 255, 0.85)"
              strokeWidth={1}
              strokeLinecap="round"
            />
            <motion.path
              animate={{ d: rightPath }}
              transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
              fill="none"
              stroke={c.beam}
              strokeWidth={2.5}
              strokeLinecap="round"
              className={styles.convPulseLineLong}
              style={{ animationDelay: `${idx * 0.28 + 0.2}s` }}
            />
          </g>
        );
      })}
    </svg>
  );
}
