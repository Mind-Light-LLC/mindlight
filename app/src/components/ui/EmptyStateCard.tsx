import type { CSSProperties, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { typography } from '@styles/tokens';

/**
 * The one-row card empty well: a small icon disc, a serif heading, one sentence,
 * and one action. Split out of `EmptyState` so the panel sizes stay under the
 * file budget.
 */
export function EmptyStateCard(props: {
  className?: string;
  style?: CSSProperties;
  icon: LucideIcon;
  iconBox: number;
  iconSize: number;
  titleSize: string;
  descSize: string;
  title: string;
  description?: ReactNode;
  titleColor: string;
  descColor: string;
  descOpacity: number;
  tintBg: string;
  tintColor: string;
  actions: ReactNode;
}) {
  const Icon = props.icon;
  return (
    <div
      className={props.className}
      role="status"
      aria-live="polite"
      data-empty-size="card"
      data-ph-safe=""
      style={{
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: '0.55rem',
        width: '100%',
        minWidth: 0,
        textAlign: 'left',
        color: props.titleColor,
        ...props.style,
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: props.iconBox,
          height: props.iconBox,
          borderRadius: '50%',
          background: props.tintBg,
          color: props.tintColor,
          flex: 'none',
        }}
      >
        <Icon size={props.iconSize} aria-hidden="true" />
      </div>
      <div
        style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: '0.2rem' }}
      >
        <div
          style={{
            fontFamily: typography.serif,
            fontSize: props.titleSize,
            fontWeight: 560,
            letterSpacing: '-0.01em',
            lineHeight: 1.25,
          }}
        >
          {props.title}
        </div>
        {props.description ? (
          <div
            style={{
              fontFamily: typography.family,
              fontSize: props.descSize,
              color: props.descColor,
              opacity: props.descOpacity,
              lineHeight: 1.35,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {props.description}
          </div>
        ) : null}
        {props.actions}
      </div>
    </div>
  );
}
