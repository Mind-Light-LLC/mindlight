import React, { useEffect, useState } from 'react';
import {
  Calendar,
  FileCheck2,
  Heart,
  Landmark,
  Mail,
  ShieldCheck,
  Target,
  Ticket,
} from 'lucide-react';
import { ORG_STACK_PRESETS, STACK_WORKFLOW_COMPARISONS } from './ecosystemBentoData';
import { IntegrationBrandMark } from './IntegrationBrandMarks';
import {
  LANE_SHORT_LABELS,
  ORG_TAB_META,
  ORG_TASK_POOLS,
  type TaskSummaryChip,
  type WorkflowLaneId,
} from './stackConvergenceTasksData';
import { StackConvergenceWiresSvg } from './StackConvergenceWiresSvg';
import styles from './onePlatformPublicBenefit.module.css';

function LaneIcon({
  laneId,
  color,
  alt,
}: {
  laneId: WorkflowLaneId;
  color: string;
  alt?: boolean;
}): JSX.Element {
  switch (laneId) {
    case 'donors':
      return alt ? (
        <Mail size={12} style={{ color }} aria-hidden="true" />
      ) : (
        <Heart size={12} style={{ color }} aria-hidden="true" />
      );
    case 'grants':
      return <FileCheck2 size={12} style={{ color }} aria-hidden="true" />;
    case 'programs':
      return alt ? (
        <Calendar size={12} style={{ color }} aria-hidden="true" />
      ) : (
        <Target size={12} style={{ color }} aria-hidden="true" />
      );
    case 'finances':
      return alt ? (
        <ShieldCheck size={12} style={{ color }} aria-hidden="true" />
      ) : (
        <Landmark size={12} style={{ color }} aria-hidden="true" />
      );
    case 'community':
    default:
      return <Ticket size={12} style={{ color }} aria-hidden="true" />;
  }
}

export function StackConvergenceCanvas(): JSX.Element {
  const [presetIdx, setPresetIdx] = useState(0);
  const [waveIdx, setWaveIdx] = useState<0 | 1>(0);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    let beat = 0;
    const timer = window.setInterval(() => {
      beat += 1;
      if (beat % 2 === 1) {
        setWaveIdx(1);
      } else {
        setWaveIdx(0);
        setPresetIdx((prev) => (prev + 1) % ORG_STACK_PRESETS.length);
      }
    }, 2800);
    return () => window.clearInterval(timer);
  }, []);

  const total = ORG_STACK_PRESETS.length;
  const activePreset = ORG_STACK_PRESETS[presetIdx] ?? ORG_STACK_PRESETS[0];
  const highlightedTools = new Set(activePreset.highlightedIds);
  const pool = ORG_TASK_POOLS[activePreset.id];

  const visibleTasks: readonly TaskSummaryChip[] =
    waveIdx === 0
      ? pool.slice(0, 10)
      : [
          pool[0],
          pool[1],
          pool[10],
          pool[3],
          pool[4],
          pool[11],
          pool[6],
          pool[7],
          pool[12],
          pool[9],
        ];

  const centeredSlots = [-2, -1, 0, 1, 2].map((offset) => {
    const idx = (presetIdx + offset + total) % total;
    return { offset, preset: ORG_STACK_PRESETS[idx] };
  });

  return (
    <div
      id="integrations-comparison-panel"
      className={styles.comparisonDropdown}
      data-testid="integrations-comparison-panel"
    >
      <div className={styles.orgCenteredViewport} aria-label="Organization types">
        <div className={styles.orgCenteredTrack}>
          {centeredSlots.map(({ offset, preset }) => {
            const isCenter = offset === 0;
            const meta = ORG_TAB_META[preset.id];
            const PresetIcon = meta.icon;
            return (
              <span
                key={preset.id}
                className={styles.orgTickerPill}
                style={
                  isCenter
                    ? {
                        backgroundColor: meta.accent,
                        borderColor: meta.accent,
                        color: '#fffdf9',
                        boxShadow: `0 6px 18px ${meta.border}`,
                        opacity: 1,
                        transform: 'scale(1.04)',
                      }
                    : {
                        borderColor: meta.border,
                        opacity: Math.abs(offset) === 1 ? 0.72 : 0.36,
                        transform: Math.abs(offset) === 1 ? 'scale(0.96)' : 'scale(0.9)',
                      }
                }
              >
                <span
                  className={styles.orgGlassIcon}
                  style={
                    isCenter
                      ? { backgroundColor: 'rgba(255, 255, 255, 0.2)', color: '#ffffff' }
                      : { backgroundColor: meta.softBg, color: meta.accent }
                  }
                  aria-hidden="true"
                >
                  <PresetIcon size={13} strokeWidth={2} />
                </span>
                <span>{preset.label}</span>
              </span>
            );
          })}
        </div>
      </div>

      <div className={styles.convArtGrid}>
        <div className={styles.convLeftColTight}>
          {STACK_WORKFLOW_COMPARISONS.map((row) => {
            const laneId = row.id as WorkflowLaneId;
            return (
              <div key={row.id} className={styles.convClusterRightAligned}>
                <div className={styles.convClusterLabel}>{LANE_SHORT_LABELS[laneId]}</div>
                <div className={styles.convClusterLogosRight}>
                  {row.toolIds.map((toolId) => {
                    const isActive = highlightedTools.has(toolId);
                    return (
                      <span
                        key={toolId}
                        className={`${styles.convLogoTileStatic} ${
                          isActive ? styles.convLogoTileActive : styles.convLogoTileMuted
                        }`}
                      >
                        <IntegrationBrandMark id={toolId} />
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className={styles.convUnifiedRightStage}>
          <StackConvergenceWiresSvg visibleTasks={visibleTasks} />

          <div className={styles.convCoreGlassStage} aria-hidden="true">
            <img
              src="/images/mind-light-mark-clean.svg"
              alt=""
              className={styles.convCoreLogoClean}
            />
          </div>

          <div className={styles.convFloatingCloudOverlay}>
            <div className={styles.convCloudCanvas}>
              {visibleTasks.map((chip, idx) => (
                <div
                  key={chip.id}
                  className={styles.convCloudItem}
                  style={{
                    top: `${chip.topPct}%`,
                    left:
                      chip.col === 0
                        ? `calc(34% + ${chip.shiftX}px)`
                        : `calc(68% + ${chip.shiftX}px)`,
                  }}
                >
                  <div
                    className={styles.convFloatingChip}
                    style={{
                      borderColor: `${chip.accent}36`,
                      background: `linear-gradient(135deg, rgba(255,253,249,0.97) 0%, ${chip.accentBg} 100%)`,
                    }}
                  >
                    <span
                      className={styles.convChipIcon}
                      style={{ backgroundColor: chip.accentBg }}
                      aria-hidden="true"
                    >
                      <LaneIcon laneId={chip.laneId} color={chip.accent} alt={idx % 2 === 1} />
                    </span>
                    <span className={styles.convChipLabel}>{chip.label}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
