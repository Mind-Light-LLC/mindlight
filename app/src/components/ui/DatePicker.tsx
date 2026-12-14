import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import CustomSelect from './CustomSelect';

/**
 * ═══════════════════════════════════════════════════════════════════════
 *  CUSTOM DATE PICKER — Calendar grid with month navigation
 * ═══════════════════════════════════════════════════════════════════════
 */

/**
 * Scene tokens, not fixed greys. Same treatment `CustomSelect` already carries,
 * and for the same reason: every date field in the product renders through this
 * component, and it was hardcoded to a light palette (#f8f8f8 trigger, #fff
 * calendar, #1a1a1a / #aaa / #666 type). Under the evening scene that painted a
 * pale box with grey text on a near-black workspace, sitting beside inputs that
 * had already flipped.
 *
 * `data-scene-native` flips the --ml-color-* set for the subtree, so reading
 * those variables makes one component correct in both scenes without a second
 * code path. The literals are FALLBACKS for the light scene, so a surface that
 * never opts into the token set looks exactly as it did before.
 *
 * Gold stays literal where it is an INDICATOR (the selected day's fill, the
 * focus ring) and becomes the muted wayfinding token where it is TYPE, which is
 * the same split the settings theme documents.
 */
const SKIN = {
  trigger: 'var(--ml-color-bg-surface, #f8f8f8)',
  triggerDisabled: 'var(--ml-color-bg-surface, #f3f3f3)',
  calendar: 'var(--ml-color-surface-card, #fff)',
  border: 'var(--ml-color-border-subtle, #e8e8e8)',
  borderStrong: 'var(--ml-color-border-strong, rgba(0,0,0,0.08))',
  text: 'var(--ml-color-text-primary, #1a1a1a)',
  muted: 'var(--ml-color-text-muted, #666)',
  faint: 'var(--ml-color-text-muted, #aaa)',
  disabled: 'var(--ml-color-border-strong, #ddd)',
  gold: 'var(--ml-color-accent-gold, #D4AF37)',
  goldSoft: 'var(--ml-color-accent-gold-soft, rgba(212,175,55,0.08))',
  hover: 'var(--ml-color-accent-gold-soft, rgba(0,0,0,0.04))',
  shadow: 'var(--ml-shadow-soft, 0 16px 48px rgba(0,0,0,0.12))',
  /** Ink ON the gold selected-day fill. That fill is a literal gradient in both
   *  scenes, so its ink is fixed too: it is contrast against gold, not ground. */
  selectedInk: '#1a1409',
} as const;

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * Parses a "YYYY-MM-DD" string into a local-midnight Date, avoiding the classic
 * `new Date("YYYY-MM-DD")` bug where the browser treats date-only ISO strings as
 * UTC midnight, which then displays as the previous day in any timezone behind UTC.
 */
const parseLocalDateString = (dateStr) => {
  if (!dateStr) return null;
  const [y, m, d] = String(dateStr).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
};

export interface DatePickerProps {
  value?: string;
  onChange: (value: string) => void;
  minDate?: string | null;
  style?: React.CSSProperties;
  disabled?: boolean;
  id?: string;
  name?: string;
  'aria-label'?: string;
  'data-testid'?: string;
}

const DatePicker = ({
  value,
  onChange,
  minDate = null,
  style = {},
  disabled = false,
  id,
  name,
  'aria-label': ariaLabel,
  'data-testid': dataTestId,
}: DatePickerProps) => {
  const [open, setOpen] = useState(false);
  const [viewDate, setViewDate] = useState(() => {
    const d = parseLocalDateString(value) ?? new Date();
    return { month: d.getMonth(), year: d.getFullYear() };
  });
  const ref = useRef(null);

  // Close on click outside
  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selected = parseLocalDateString(value);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const min = parseLocalDateString(minDate);
  if (min) min.setHours(0, 0, 0, 0);

  const getDaysInMonth = (month, year) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (month, year) => new Date(year, month, 1).getDay();

  const daysInMonth = getDaysInMonth(viewDate.month, viewDate.year);
  const firstDay = getFirstDayOfMonth(viewDate.month, viewDate.year);

  const prevMonth = () => {
    setViewDate((prev) =>
      prev.month === 0
        ? { month: 11, year: prev.year - 1 }
        : { month: prev.month - 1, year: prev.year },
    );
  };

  const nextMonth = () => {
    setViewDate((prev) =>
      prev.month === 11
        ? { month: 0, year: prev.year + 1 }
        : { month: prev.month + 1, year: prev.year },
    );
  };

  const selectDay = (day) => {
    const date = new Date(viewDate.year, viewDate.month, day);
    // Format as YYYY-MM-DD
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    onChange(`${yyyy}-${mm}-${dd}`);
    setOpen(false);
  };

  const isSelected = (day) => {
    if (!selected) return false;
    return (
      selected.getDate() === day &&
      selected.getMonth() === viewDate.month &&
      selected.getFullYear() === viewDate.year
    );
  };

  const isToday = (day) => {
    return (
      today.getDate() === day &&
      today.getMonth() === viewDate.month &&
      today.getFullYear() === viewDate.year
    );
  };

  const isDisabled = (day) => {
    if (!min) return false;
    const date = new Date(viewDate.year, viewDate.month, day);
    return date < min;
  };

  const formatDisplay = () => {
    if (!selected) return '';
    return selected.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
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
          color: selected ? SKIN.text : SKIN.faint,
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
        <Calendar size={16} style={{ color: SKIN.gold, flexShrink: 0 }} />
        {formatDisplay() || 'Select a date'}
      </button>

      {/* Dropdown Calendar */}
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
            border: `1px solid ${SKIN.border}`,
            padding: '1rem',
            width: '300px',
            animation: 'fadeIn 0.15s ease',
          }}
        >
          {/* Month & Year nav */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '0.75rem',
            }}
          >
            <button type="button" onClick={prevMonth} style={navBtnStyle}>
              <ChevronLeft size={16} />
            </button>

            <div style={{ display: 'flex', gap: '0.25rem' }}>
              <CustomSelect
                value={viewDate.month}
                onChange={(e) =>
                  setViewDate((prev) => ({ ...prev, month: parseInt(e.target.value) }))
                }
                options={MONTHS.map((m, i) => ({ label: m, value: i }))}
                style={monthYearSelectStyle}
                menuStyle={{ minWidth: '140px' }}
                aria-label="Month"
              />

              <CustomSelect
                value={viewDate.year}
                onChange={(e) =>
                  setViewDate((prev) => ({ ...prev, year: parseInt(e.target.value) }))
                }
                options={Array.from(
                  { length: 120 },
                  (_, i) => new Date().getFullYear() + 10 - i,
                ).map((y) => ({ label: y, value: y }))}
                style={monthYearSelectStyle}
                menuStyle={{ minWidth: '90px', maxHeight: '260px' }}
                aria-label="Year"
              />
            </div>

            <button type="button" onClick={nextMonth} style={navBtnStyle}>
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Day headers */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: '2px',
              marginBottom: '0.25rem',
            }}
          >
            {DAYS.map((d) => (
              <div
                key={d}
                style={{
                  textAlign: 'center',
                  fontSize: '0.6rem',
                  fontWeight: '800',
                  color: SKIN.faint,
                  textTransform: 'uppercase',
                  padding: '0.3rem 0',
                }}
              >
                {d}
              </div>
            ))}
          </div>

          {/* Day grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: '2px',
            }}
          >
            {/* Empty cells for offset */}
            {Array.from({ length: firstDay }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {/* Day cells */}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const sel = isSelected(day);
              const tod = isToday(day);
              const dis = isDisabled(day);
              return (
                <button
                  type="button"
                  key={day}
                  onClick={() => !dis && selectDay(day)}
                  disabled={dis}
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    border: 'none',
                    background: sel
                      ? 'linear-gradient(135deg, #D4AF37, #f0d060)'
                      : tod
                        ? SKIN.goldSoft
                        : 'transparent',
                    color: sel
                      ? SKIN.selectedInk
                      : dis
                        ? SKIN.disabled
                        : tod
                          ? SKIN.gold
                          : SKIN.text,
                    fontWeight: sel || tod ? '800' : '500',
                    fontSize: '0.82rem',
                    cursor: dis ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.15s ease',
                    fontFamily: '"Inter", sans-serif',
                    ...(!sel && !dis
                      ? {
                          ':hover': { background: SKIN.hover },
                        }
                      : {}),
                  }}
                  onMouseEnter={(e) => {
                    if (!sel && !dis)
                      (e.currentTarget as HTMLButtonElement).style.background = SKIN.goldSoft;
                  }}
                  onMouseLeave={(e) => {
                    if (!sel && !dis) {
                      (e.currentTarget as HTMLButtonElement).style.background = tod
                        ? SKIN.goldSoft
                        : 'transparent';
                    }
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Today shortcut */}
          <div
            style={{
              marginTop: '0.6rem',
              paddingTop: '0.6rem',
              borderTop: `1px solid ${SKIN.border}`,
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            <button
              type="button"
              onClick={() => {
                const t = new Date();
                setViewDate({ month: t.getMonth(), year: t.getFullYear() });
                selectDay(t.getDate());
              }}
              style={{
                background: 'none',
                border: 'none',
                color: SKIN.gold,
                fontSize: '0.72rem',
                fontWeight: '700',
                cursor: 'pointer',
              }}
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const navBtnStyle = {
  width: '32px',
  height: '32px',
  borderRadius: '50%',
  border: `1px solid ${SKIN.borderStrong}`,
  background: SKIN.trigger,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  color: SKIN.muted,
};

const monthYearSelectStyle = {
  border: 'none',
  background: 'transparent',
  boxShadow: 'none',
  padding: '0.1rem 0.4rem',
  fontSize: '0.9rem',
  fontWeight: '800',
  color: SKIN.text,
  minWidth: 'unset',
  width: 'auto',
};

export default DatePicker;
