import React, { useState, useEffect, useRef } from 'react';
import { Clock, ChevronUp, ChevronDown } from 'lucide-react';
import {
  TIME_PICKER_SKIN as SKIN,
  TIME_QUICK_PICKS as QUICK_TIMES,
  TIME_SPIN_BTN as SPIN_BTN,
  TIME_SPINNER_COL as SPINNER_COL,
  TIME_VALUE_DISPLAY as VALUE_DISPLAY,
} from './timePickerSkin';

/**
 * ═══════════════════════════════════════════════════════════════════════
 *  CUSTOM TIME PICKER — Clean scrollable hour/minute/period selector
 * ═══════════════════════════════════════════════════════════════════════
 */

interface TimeShape {
  hour: number;
  minute: number;
  period: 'AM' | 'PM';
}

interface TimePickerProps {
  value?: string;
  onChange: (value: string) => void;
  style?: React.CSSProperties;
  disabled?: boolean;
  id?: string;
  name?: string;
  'aria-label'?: string;
  'data-testid'?: string;
}

const TimePicker: React.FC<TimePickerProps> = ({
  value,
  onChange,
  style = {},
  disabled = false,
  id,
  name,
  'aria-label': ariaLabel,
  'data-testid': dataTestId,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  // Parse value (format: "HH:mm" 24-hour or "h:mm AM/PM")
  const parseTime = (): TimeShape => {
    if (!value) return { hour: 12, minute: 0, period: 'PM' };
    const match = value.match(/^(\d{1,2}):(\d{2})$/);
    if (match) {
      let h = parseInt(match[1]);
      const m = parseInt(match[2]);
      const p: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM';
      if (h === 0) h = 12;
      else if (h > 12) h -= 12;
      return { hour: h, minute: m, period: p };
    }
    return { hour: 12, minute: 0, period: 'PM' };
  };

  const [time, setTime] = useState<TimeShape>(parseTime);

  useEffect(() => {
    setTime(parseTime());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const emitChange = (newTime: TimeShape) => {
    setTime(newTime);
    let h = newTime.hour;
    if (newTime.period === 'PM' && h !== 12) h += 12;
    if (newTime.period === 'AM' && h === 12) h = 0;
    const hh = String(h).padStart(2, '0');
    const mm = String(newTime.minute).padStart(2, '0');
    onChange(`${hh}:${mm}`);
  };

  const adjustHour = (delta: number) => {
    const newHour = ((time.hour - 1 + delta + 12) % 12) + 1;
    emitChange({ ...time, hour: newHour });
  };

  const adjustMinute = (delta: number) => {
    let newMin = time.minute + delta;
    if (newMin >= 60) newMin = 0;
    if (newMin < 0) newMin = 55;
    emitChange({ ...time, minute: newMin });
  };

  const togglePeriod = () => {
    emitChange({ ...time, period: time.period === 'AM' ? 'PM' : 'AM' });
  };

  const formatDisplay = () => {
    if (!value) return '';
    return `${time.hour}:${String(time.minute).padStart(2, '0')} ${time.period}`;
  };

  return (
    <div ref={ref} style={{ position: 'relative', ...style }}>
      {/* Trigger */}
      <button
        type="button"
        id={id}
        name={name}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        data-testid={dataTestId}
        onClick={() => !disabled && setOpen(!open)}
        style={{
          width: '100%',
          background: disabled ? SKIN.triggerDisabled : SKIN.trigger,
          border: `1.5px solid ${open ? SKIN.gold : SKIN.border}`,
          borderRadius: '14px',
          padding: '0.85rem 1rem',
          fontSize: '0.95rem',
          color: value ? SKIN.text : SKIN.faint,
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.6 : 1,
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          transition: 'border-color 0.2s',
          fontFamily: '"Inter", sans-serif',
          boxSizing: 'border-box',
          textAlign: 'left',
          ...style,
        }}
      >
        <Clock size={16} color={SKIN.gold} style={{ flexShrink: 0 }} />
        {formatDisplay() || 'Select time'}
      </button>

      {/* Dropdown */}
      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            zIndex: 1000,
            background: SKIN.calendar,
            borderRadius: '18px',
            boxShadow: SKIN.shadow,
            border: `1px solid ${SKIN.borderStrong}`,
            padding: '1.25rem',
            width: '260px',
            animation: 'fadeIn 0.15s ease',
          }}
        >
          {/* Spinner */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              marginBottom: '1rem',
            }}
          >
            {/* Hour */}
            <div style={SPINNER_COL}>
              <button
                type="button"
                onClick={() => adjustHour(1)}
                style={SPIN_BTN}
                onMouseEnter={(e) =>
                  ((e.target as HTMLButtonElement).style.background = SKIN.hover)
                }
                onMouseLeave={(e) =>
                  ((e.target as HTMLButtonElement).style.background = SKIN.trigger)
                }
              >
                <ChevronUp size={14} />
              </button>
              <div style={VALUE_DISPLAY}>{time.hour}</div>
              <button
                type="button"
                onClick={() => adjustHour(-1)}
                style={SPIN_BTN}
                onMouseEnter={(e) =>
                  ((e.target as HTMLButtonElement).style.background = SKIN.hover)
                }
                onMouseLeave={(e) =>
                  ((e.target as HTMLButtonElement).style.background = SKIN.trigger)
                }
              >
                <ChevronDown size={14} />
              </button>
            </div>

            <div
              style={{
                fontSize: '1.5rem',
                fontWeight: '800',
                color: SKIN.gold,
                userSelect: 'none',
              }}
            >
              :
            </div>

            {/* Minute */}
            <div style={SPINNER_COL}>
              <button
                type="button"
                onClick={() => adjustMinute(5)}
                style={SPIN_BTN}
                onMouseEnter={(e) =>
                  ((e.target as HTMLButtonElement).style.background = SKIN.hover)
                }
                onMouseLeave={(e) =>
                  ((e.target as HTMLButtonElement).style.background = SKIN.trigger)
                }
              >
                <ChevronUp size={14} />
              </button>
              <div style={VALUE_DISPLAY}>{String(time.minute).padStart(2, '0')}</div>
              <button
                type="button"
                onClick={() => adjustMinute(-5)}
                style={SPIN_BTN}
                onMouseEnter={(e) =>
                  ((e.target as HTMLButtonElement).style.background = SKIN.hover)
                }
                onMouseLeave={(e) =>
                  ((e.target as HTMLButtonElement).style.background = SKIN.trigger)
                }
              >
                <ChevronDown size={14} />
              </button>
            </div>

            {/* AM/PM */}
            <div style={SPINNER_COL}>
              <button
                type="button"
                onClick={togglePeriod}
                style={SPIN_BTN}
                onMouseEnter={(e) =>
                  ((e.target as HTMLButtonElement).style.background = SKIN.hover)
                }
                onMouseLeave={(e) =>
                  ((e.target as HTMLButtonElement).style.background = SKIN.trigger)
                }
              >
                <ChevronUp size={14} />
              </button>
              <div
                style={{
                  ...VALUE_DISPLAY,
                  fontSize: '1rem',
                  fontWeight: '800',
                  color: SKIN.gold,
                }}
              >
                {time.period}
              </div>
              <button
                type="button"
                onClick={togglePeriod}
                style={SPIN_BTN}
                onMouseEnter={(e) =>
                  ((e.target as HTMLButtonElement).style.background = SKIN.hover)
                }
                onMouseLeave={(e) =>
                  ((e.target as HTMLButtonElement).style.background = SKIN.trigger)
                }
              >
                <ChevronDown size={14} />
              </button>
            </div>
          </div>

          {/* Quick Select */}
          <div
            style={{
              borderTop: `1px solid ${SKIN.borderStrong}`,
              paddingTop: '0.75rem',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.4rem',
              justifyContent: 'center',
            }}
          >
            {QUICK_TIMES.map((qt) => (
              <button
                type="button"
                key={qt.label}
                onClick={() => {
                  emitChange({ hour: qt.hour, minute: qt.min, period: qt.period });
                  setOpen(false);
                }}
                style={{
                  padding: '0.35rem 0.7rem',
                  borderRadius: '8px',
                  border: `1px solid ${SKIN.borderStrong}`,
                  background:
                    time.hour === qt.hour && time.minute === qt.min && time.period === qt.period
                      ? SKIN.goldSoft
                      : SKIN.trigger,
                  color:
                    time.hour === qt.hour && time.minute === qt.min && time.period === qt.period
                      ? SKIN.gold
                      : SKIN.muted,
                  fontSize: '0.7rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  fontFamily: '"Inter", sans-serif',
                }}
              >
                {qt.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default TimePicker;
