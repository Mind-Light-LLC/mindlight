/**
 * A value you drag, with a box you can also type in.
 *
 * WHY BOTH. A slider is the fast way to land near a number and a terrible way to
 * land ON one: at any usable width a $0 to $500 track gives roughly five dollars
 * per pixel, so "exactly $150" is luck. The number box is the precise input and
 * the slider is the coarse one, and they edit the same value.
 *
 * The slider is per-unit (`step = 1`), so dragging moves a dollar or a seat at a
 * time and reads as smooth rather than notched.
 *
 * THE RANGE FOLLOWS THE VALUE. A ticket is usually under a few hundred dollars
 * and a table of ten is a few thousand, so a fixed maximum is wrong for one of
 * them. Typing a number above the current ceiling raises the ceiling instead of
 * clamping, which means the box can always express a value the track cannot.
 */
import React from 'react';

import { EVENT_WORKSPACE_TOKENS as T } from '../../theme/workspaceTokens';

import styles from './SliderField.module.css';

export interface SliderFieldProps {
  /** Current value as a string, because it is bound to a text input. */
  value: string;
  onChange: (next: string) => void;
  min?: number;
  /** Ceiling of the TRACK. The typed value may exceed it; see headroom below. */
  max: number;
  /** Rendered to the left of the box, e.g. "$". */
  prefix?: string;
  /** Rendered under the control, e.g. "guests". */
  unit?: string;
  label: string;
  disabled?: boolean;
  /** Shown in place of the number when the control is off, e.g. "No limit". */
  disabledText?: string;
}

export function SliderField({
  value,
  onChange,
  min = 0,
  max,
  prefix,
  unit,
  label,
  disabled = false,
  disabledText,
}: SliderFieldProps) {
  const numeric = Number(value);
  const current = Number.isFinite(numeric) ? numeric : min;

  // Headroom: a typed value past the ceiling extends the track rather than being
  // snapped back to it, so the slider never silently rewrites what was typed.
  const trackMax = Math.max(max, current);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <input
          className={styles.slider}
          type="range"
          min={min}
          max={trackMax}
          step={1}
          value={disabled ? min : current}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
        />

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.2rem',
            padding: '0.35rem 0.55rem',
            borderRadius: '10px',
            border: `1px solid ${T.borderSubtle}`,
            background: T.bgSurface,
            flexShrink: 0,
            minWidth: '5.5rem',
            justifyContent: 'center',
          }}
        >
          {disabled ? (
            <span style={{ fontSize: '0.85rem', color: T.muted }}>{disabledText}</span>
          ) : (
            <>
              {prefix ? (
                <span style={{ fontSize: '0.9rem', fontWeight: 700, color: T.muted }}>
                  {prefix}
                </span>
              ) : null}
              <input
                type="number"
                inputMode="numeric"
                min={min}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                aria-label={`${label}, exact value`}
                style={{
                  width: '4rem',
                  border: 'none',
                  background: 'transparent',
                  outline: 'none',
                  color: T.ink,
                  fontSize: '0.95rem',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  textAlign: 'center',
                  padding: 0,
                }}
              />
            </>
          )}
        </div>
      </div>

      {unit && !disabled ? (
        <span style={{ fontSize: '0.72rem', color: T.muted }}>{unit}</span>
      ) : null}
    </div>
  );
}
