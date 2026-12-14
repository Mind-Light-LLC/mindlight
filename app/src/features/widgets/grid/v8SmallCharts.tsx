/**
 * Small v8 strip charts: the 12-cell runway battery, whose month cells charge in sequence
 * on mount (v8Motion.module.css), and compact week or month bars.
 */
import { v8Faces, v8Vars } from './v8Parts';
import motion from './v8Motion.module.css';

export function V8Battery({
  months,
  exact = false,
  label,
}: {
  months: number;
  exact?: boolean;
  label?: string;
}) {
  const offset = exact ? 0 : 0.13;
  return (
    <div
      className={v8Faces.bat}
      role={label ? 'img' : undefined}
      aria-label={label}
      data-v8-motion="battery"
    >
      {Array.from({ length: 12 }, (_, idx) => (
        <i key={idx}>
          <b
            className={motion.cellCharge}
            style={v8Vars({
              '--f': Math.max(0, Math.min(1, months + offset - idx)).toFixed(2),
              '--cell-idx': idx,
            })}
          />
        </i>
      ))}
    </div>
  );
}

export function V8WeekBars({ days }: { days: readonly (readonly [string, number, boolean])[] }) {
  return (
    <div className={v8Faces.wk}>
      {days.map(([day, height, isToday], idx) => (
        <span key={`${day}-${idx}`} className={isToday ? v8Faces.wkTd : undefined}>
          <b
            className={height > 0 ? undefined : v8Faces.wkZero}
            style={v8Vars({ '--h': Math.max(0.12, Math.min(1, height)) })}
          />
          <i>{day}</i>
        </span>
      ))}
    </div>
  );
}
