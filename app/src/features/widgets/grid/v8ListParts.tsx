/**
 * Shared primitives for data-driven v8 card faces: source footer line,
 * ghost row action pills, overlapping initials avatars, and typed table cell renderer.
 */
import type { ReactNode } from 'react';
import { Lock, Phone } from 'lucide-react';
import { V8Pill, v8Initials } from './v8Parts';
import type { V8Cell, V8ViewActionHandler } from './viewFaceModel';
import listStyles from './v8ListParts.module.css';

export type { V8Cell };

const AVATAR_TONES = [
  listStyles.av0,
  listStyles.av1,
  listStyles.av2,
  listStyles.av3,
  listStyles.av4,
] as const;

function avatarToneFor(initials: string): string {
  let hash = 0;
  for (let i = 0; i < initials.length; i += 1) {
    hash = (hash * 31 + initials.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length] ?? listStyles.av0;
}

export function V8Source({ children }: { children: ReactNode }) {
  return <div className={listStyles.source}>{children}</div>;
}

export function V8RowAction({
  label,
  ariaLabel,
  onClick,
  icon,
}: {
  label: string;
  ariaLabel: string;
  onClick: () => void;
  icon?: ReactNode;
}) {
  return (
    <button type="button" className={listStyles.rowAction} aria-label={ariaLabel} onClick={onClick}>
      {icon ? (
        <span className={listStyles.rowActionIcon} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {label}
    </button>
  );
}

export function V8Avatars({ names, label }: { names: readonly string[]; label: string }) {
  return (
    <span className={listStyles.avatars} role="img" aria-label={label}>
      {names.map((name, idx) => {
        const initials = v8Initials(name);
        return (
          <span
            key={`${name}-${idx}`}
            className={`${listStyles.avatar} ${avatarToneFor(initials)}`}
            aria-hidden="true"
          >
            {initials}
          </span>
        );
      })}
    </span>
  );
}

export function renderV8Cell(
  cell: V8Cell,
  onAction?: V8ViewActionHandler,
  rowId?: string,
): ReactNode {
  if (typeof cell === 'string') return cell;
  switch (cell.kind) {
    case 'warn':
      return <span className={listStyles.cellWarn}>{cell.text}</span>;
    case 'pill':
      return (
        <V8Pill tone={cell.tone} size="sm">
          {cell.label}
        </V8Pill>
      );
    case 'lock':
      return (
        <V8Pill tone="quiet" size="sm" icon={<Lock size={11} />}>
          {cell.label}
        </V8Pill>
      );
    case 'action':
      return (
        <V8RowAction
          label={cell.label}
          ariaLabel={cell.ariaLabel}
          icon={cell.icon === 'phone' ? <Phone size={11} /> : undefined}
          onClick={() => onAction?.(cell.actionId, rowId)}
        />
      );
    case 'avatars':
      return <V8Avatars names={cell.names} label={cell.label} />;
    default: {
      const unhandled: never = cell;
      void unhandled;
      return null;
    }
  }
}
