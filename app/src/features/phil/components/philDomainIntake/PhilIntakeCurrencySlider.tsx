import React, { useMemo } from 'react';
import type { PhilIntakeFormFieldV1 } from '../../types';

import styles from './PhilIntakeCurrencySlider.module.css';

export type PhilIntakeCurrencySliderProps = {
  field: PhilIntakeFormFieldV1;
  value: string;
  onChange: (id: string, v: string) => void;
  busy: boolean;
};

function parseUsd(v: string, fallback: number): number {
  const n = parseFloat(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

function formatUsd(amount: number): string {
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(amount % 1_000_000 === 0 ? 0 : 1)}M`;
  }
  if (amount >= 1000) {
    return `$${Math.round(amount / 1000)}k`;
  }
  return `$${Math.round(amount).toLocaleString()}`;
}

export function PhilIntakeCurrencySlider({
  field: f,
  value: v,
  onChange,
  busy,
}: PhilIntakeCurrencySliderProps) {
  const min = typeof f.sliderMin === 'number' && Number.isFinite(f.sliderMin) ? f.sliderMin : 0;
  const maxRaw =
    typeof f.sliderMax === 'number' && Number.isFinite(f.sliderMax) ? f.sliderMax : 250000;
  const max = Math.max(maxRaw, min + 1000);
  const stepRaw =
    typeof f.sliderStep === 'number' && Number.isFinite(f.sliderStep) && f.sliderStep > 0
      ? f.sliderStep
      : 5000;

  const defaultVal = useMemo(() => {
    const mid = min + Math.round((max - min) / 2 / stepRaw) * stepRaw;
    return Math.min(Math.max(mid, min), max);
  }, [min, max, stepRaw]);

  const numeric = parseUsd(v, defaultVal);
  const clamped = Math.min(Math.max(numeric, min), max);

  const stepsCount = Math.max(1, Math.round((max - min) / stepRaw));
  const stepIndex = Math.round((clamped - min) / stepRaw);
  const safeIndex = Math.min(Math.max(0, stepIndex), stepsCount);

  return (
    <div className={styles.wrap}>
      <div className={styles.labelRow}>
        <span className={styles.label}>{f.label}</span>
        <span className={styles.readout}>{formatUsd(clamped)}</span>
      </div>
      <input
        type="range"
        aria-label={f.label}
        disabled={busy}
        min={0}
        max={stepsCount}
        step={1}
        value={safeIndex}
        onChange={(e) => {
          const idx = Number(e.target.value);
          const nextAmt = Math.min(max, min + idx * stepRaw);
          onChange(f.id, String(nextAmt));
        }}
        className={styles.slider}
      />
      <div className={styles.ticks}>
        <span>{formatUsd(min)}</span>
        <span>{formatUsd(max)}</span>
      </div>
      {f.placeholder ? <p className={styles.hint}>{f.placeholder}</p> : null}
    </div>
  );
}
