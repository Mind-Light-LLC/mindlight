/**
 * v8 card face builders ported from the approved Workspace Widget Grids film:
 * numbers, headings, subcopy, pills, tables, people rows, meters, strips, and
 * waiting-for-tools chips. Pure React + CSS modules (no dnd-kit or framer-motion),
 * so feature card modules can import these without pulling grid drag chunks.
 */
import type { CSSProperties, ReactNode } from 'react';
import { Check } from 'lucide-react';
import type { V8MeterPace, V8PillTone, V8TableAlign } from './viewFaceModel';
import v8Faces from './v8Faces.module.css';
import listStyles from './v8ListParts.module.css';

export { v8Faces };

export type V8Fmt = 'usd' | 'int' | 'd1';

export const v8Usd = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;

export const v8K = (n: number): string => {
  const r = Math.round(n * 10) / 10;
  return `$${r % 1 ? r.toFixed(1) : String(r)}K`;
};

const FMT: Record<V8Fmt, (n: number) => string> = {
  usd: v8Usd,
  int: (n) => Math.round(n).toLocaleString('en-US'),
  d1: (n) => n.toFixed(1),
};

export const v8Vars = (v: Record<string, string | number>): CSSProperties => v as CSSProperties;

export const v8Initials = (name: string): string =>
  name
    .split(' ')
    .map((part) => part[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase();

export function V8Number({
  v,
  f = 'usd',
  x,
  u,
}: {
  v: number;
  f?: V8Fmt;
  x?: boolean;
  u?: string;
}) {
  return (
    <div className={x ? v8Faces.nx : v8Faces.n} data-zero={v === 0 ? 'true' : undefined}>
      <span>{FMT[f](v)}</span>
      {u ? <span className={v8Faces.u}>{u}</span> : null}
    </div>
  );
}

export const V8TitleStat = ({ children, unit }: { children: ReactNode; unit?: ReactNode }) => (
  <div className={v8Faces.nt}>
    {children}
    {unit ? <span className={v8Faces.ntUnit}>{unit}</span> : null}
  </div>
);
export const V8Sub = ({ children }: { children: ReactNode }) => (
  <div className={v8Faces.s}>{children}</div>
);
export const V8Cap = ({ children }: { children: ReactNode }) => (
  <div className={v8Faces.cap}>{children}</div>
);
export const V8Prose = ({ children }: { children: ReactNode }) => (
  <p className={v8Faces.pv}>{children}</p>
);
export const V8Pill = ({
  children,
  ok,
  tone,
  icon,
  size = 'md',
}: {
  children: ReactNode;
  ok?: boolean;
  tone?: V8PillTone;
  icon?: ReactNode;
  size?: 'md' | 'sm';
}) => {
  const resolved: V8PillTone = tone ?? (ok ? 'ok' : 'warn');
  const toneCls =
    resolved === 'ok'
      ? v8Faces.plOk
      : resolved === 'quiet'
        ? v8Faces.plQuiet
        : resolved === 'accent'
          ? v8Faces.plAccent
          : '';
  const cls = [v8Faces.pl, toneCls, size === 'sm' ? v8Faces.plSm : ''].filter(Boolean).join(' ');
  return (
    <span className={cls}>
      {icon ? (
        <span className={v8Faces.plIcon} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children}
    </span>
  );
};
export const V8Col = ({ children, g }: { children: ReactNode; g?: boolean }) => (
  <div className={g ? `${v8Faces.c} ${v8Faces.cg}` : v8Faces.c}>{children}</div>
);
export const V8Two = ({ children }: { children: ReactNode }) => (
  <div className={v8Faces.two}>{children}</div>
);
export const V8Head = ({ children, split }: { children: ReactNode; split?: boolean }) => (
  <div className={split ? v8Faces.hdSplit : v8Faces.hd}>{children}</div>
);
export const V8List = ({ children }: { children: ReactNode }) => (
  <div className={v8Faces.ls}>{children}</div>
);

export function V8Axis({ a, ev }: { a: readonly string[]; ev?: boolean }) {
  return (
    <div className={ev ? `${v8Faces.ax} ${v8Faces.axEv}` : v8Faces.ax}>
      {a.map((item, idx) => (
        <span key={`${item}-${idx}`}>{item}</span>
      ))}
    </div>
  );
}

export function V8Mini({ rows }: { rows: readonly (readonly [string, string])[] }) {
  return (
    <div className={v8Faces.mini}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <span title={label}>{label}</span>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}

export function V8Ring({ v }: { v: number }) {
  return (
    <svg className={v8Faces.ring} viewBox="0 0 44 44" aria-hidden="true">
      <circle className={v8Faces.q0} cx="22" cy="22" r="17" />
      <circle
        className={v8Faces.q1}
        cx="22"
        cy="22"
        r="17"
        pathLength={100}
        transform="rotate(-90 22 22)"
        style={v8Vars({ '--v': Math.max(0, Math.min(100, v)) })}
      />
    </svg>
  );
}

export function V8Table({
  tpl,
  head,
  rows,
  max,
  more,
  align,
  hideHead,
  warn,
}: {
  tpl: string;
  head: readonly string[];
  rows: readonly (readonly ReactNode[])[];
  max?: number;
  more?: string;
  align?: readonly V8TableAlign[];
  hideHead?: readonly number[];
  warn?: (row: number, col: number) => boolean;
}) {
  const show = rows.slice(0, max ?? rows.length);
  const left = rows.length - show.length;
  return (
    <>
      <div className={v8Faces.tb} style={{ gridTemplateColumns: tpl }}>
        {head.map((col, ci) => {
          const cls = [
            v8Faces.th,
            hideHead?.includes(ci) ? listStyles.srOnly : '',
            align?.[ci] === 'end' ? listStyles.cellEnd : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <span key={`${col}-${ci}`} className={cls}>
              {col}
            </span>
          );
        })}
        {show.flatMap((row, ri) =>
          row.map((cell, ci) => {
            const cls = [
              ci ? v8Faces.cellMuted : v8Faces.cellBold,
              align?.[ci] === 'end' ? listStyles.cellEnd : '',
              warn?.(ri, ci) ? listStyles.cellWarn : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <span key={`${ri}-${ci}`} className={cls}>
                {cell}
              </span>
            );
          }),
        )}
      </div>
      {more ? <V8Sub>{more}</V8Sub> : left > 0 ? <V8Sub>and {left} more</V8Sub> : null}
    </>
  );
}

export function V8People({
  list,
  max,
  sl,
  emTone,
}: {
  list: readonly (readonly [string, string, string])[];
  max: number;
  sl?: boolean;
  emTone?: (row: readonly [string, string, string]) => 'accent' | 'muted' | 'ok' | undefined;
}) {
  const toneClass = (tone: 'accent' | 'muted' | 'ok' | undefined) => {
    if (tone === 'accent') return v8Faces.emWsn;
    if (tone === 'muted') return v8Faces.emLv;
    if (tone === 'ok') return v8Faces.emOkm;
    return undefined;
  };
  return (
    <>
      {list.slice(0, max).map((person, idx) => (
        <div
          key={`${person[0]}-${idx}`}
          className={sl ? `${v8Faces.pp} ${v8Faces.ppSlim}` : v8Faces.pp}
        >
          <span className={v8Faces.av}>{v8Initials(person[0])}</span>
          <div>
            <b>{person[0]}</b>
            <span>{person[1]}</span>
          </div>
          <em className={toneClass(emTone?.(person))}>{person[2]}</em>
        </div>
      ))}
      {list.length > max ? <V8Sub>and {list.length - max} more</V8Sub> : null}
    </>
  );
}

export function V8Meters({
  rows,
  notes,
  grid2,
  tight,
  pace,
}: {
  rows: readonly (readonly [string, number, number, string, string?])[];
  notes?: boolean;
  grid2?: boolean;
  tight?: boolean;
  pace?: V8MeterPace;
}) {
  const cls = [v8Faces.rows, grid2 ? v8Faces.rowsG2 : '', tight ? v8Faces.rowsTight : '']
    .filter(Boolean)
    .join(' ');
  const pacePct = pace ? Math.max(0, Math.min(1, pace.at)) * 100 : null;
  const showPaceAxis = Boolean(pace && (pace.start || pace.label || pace.end));
  return (
    <div className={cls}>
      {rows.map(([label, val, max, note, valueText], idx) => {
        const safeMax = Math.max(1, max);
        const pct = Math.min(100, Math.round((val / safeMax) * 100));
        const showHead = label !== '' || Boolean(valueText);
        return (
          <div key={`${label}-${idx}`} className={v8Faces.rw}>
            {showHead ? (
              <>
                <span className={v8Faces.rl}>{label}</span>
                <span className={v8Faces.rv}>{valueText ?? `${val} of ${max}`}</span>
              </>
            ) : null}
            <span
              className={val >= max && max > 0 ? `${v8Faces.tr} ${v8Faces.trGold}` : v8Faces.tr}
            >
              <b style={{ width: `${pct}%` }} />
              {pacePct !== null ? (
                <i className={v8Faces.pace} style={{ left: `${pacePct}%` }} aria-hidden="true" />
              ) : null}
            </span>
            {notes && note ? <span className={v8Faces.rn}>{note}</span> : null}
          </div>
        );
      })}
      {showPaceAxis && pace ? (
        <div className={listStyles.meterAxis}>
          <span>{pace.start ?? ''}</span>
          <span className={listStyles.meterAxisMid}>{pace.label ?? ''}</span>
          <span>{pace.end ?? ''}</span>
        </div>
      ) : null}
    </div>
  );
}

export function V8Strip({
  parts,
  h,
}: {
  parts: readonly (readonly [number, string])[];
  h?: number;
}) {
  return (
    <div className={v8Faces.sg} style={h ? { height: h } : undefined}>
      {parts
        .filter(([n]) => n > 0)
        .map(([n, bg], idx) => (
          <b key={`${bg}-${idx}`} style={{ flex: n, background: bg }} />
        ))}
    </div>
  );
}

export interface V8WaitingToolChip {
  key: string;
  mark: string;
  color: string;
  label: string;
  connected?: boolean;
}

export function V8WaitingTools({
  title,
  detail,
  tools,
  centered = true,
}: {
  title: string;
  detail?: string;
  tools: readonly V8WaitingToolChip[];
  centered?: boolean;
}) {
  return (
    <div className={centered ? `${v8Faces.nob} ${v8Faces.nobMid}` : v8Faces.nob}>
      <div className={v8Faces.emp}>{title}</div>
      {detail ? <V8Sub>{detail}</V8Sub> : null}
      <div className={v8Faces.nbt}>
        {tools.map((tool) => (
          <span key={tool.key} className={tool.connected ? v8Faces.nbtOn : undefined}>
            <b style={{ background: tool.color }}>{tool.mark}</b>
            {tool.label}
            {tool.connected ? <Check size={12} aria-hidden="true" /> : null}
          </span>
        ))}
      </div>
    </div>
  );
}
