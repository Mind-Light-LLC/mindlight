/**
 * Mutable card lens bar rendered inside a card workbench: exposes an expandable
 * "Tune card" editor for personal and organization overrides, forking a variant
 * onto the grid, asking Phil to reshape, or resetting to baseline.
 */
import { lazy, Suspense, useState } from 'react';
import type { CSSProperties } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import { useCardLensConfig } from './cardLensStore';
import type { CardModule } from './cardModule';
import type { CardViewer } from './cardVisibility';
import v8Chrome from './v8Chrome.module.css';

const LazyCardLensEditor = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy lens editor loads only when Tune card expands
  import('./CardLensEditor').then((m) => ({ default: m.CardLensEditor })),
);

const BAR_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.6rem',
  marginBottom: '0.85rem',
  padding: '0.55rem 0.75rem',
  borderRadius: radius.lg,
  border: '1px solid var(--wg-line, var(--ml-color-border-subtle))',
  background: 'var(--wg-well, transparent)',
  fontFamily: typography.family,
};
const SUMMARY_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.5rem 0.75rem',
};
const ROW_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '0.45rem',
};
const BADGE_STYLE: CSSProperties = {
  fontSize: typography.xs,
  fontWeight: typography.bold,
  padding: '0.15rem 0.5rem',
  borderRadius: radius.full,
  background: 'var(--wg-accent-soft)',
  color: 'var(--wg-accent-ink)',
};

export interface CardLensBarProps {
  readonly module: CardModule;
  readonly viewer?: CardViewer;
  readonly orgKey?: string | null;
  readonly onAskPhil?: (module: CardModule) => void;
}

export function CardLensBar({ module, viewer, orgKey, onAskPhil }: CardLensBarProps) {
  const { card } = module;
  const { override, isCustomized, philAuthority, savePersonal, saveOrg, reset } = useCardLensConfig(
    card.page,
    card.key,
    orgKey,
  );
  const [expanded, setExpanded] = useState(false);

  return (
    <div data-testid="card-lens-bar" style={BAR_STYLE}>
      <div style={SUMMARY_STYLE}>
        <div style={ROW_STYLE}>
          <button
            type="button"
            className={`${v8Chrome.v8Btn} ${v8Chrome.v8BtnSm}`}
            aria-expanded={expanded}
            data-testid="card-lens-tune-toggle"
            onClick={() => setExpanded((prev) => !prev)}
          >
            <SlidersHorizontal size={13} aria-hidden="true" />
            <span>Tune card</span>
          </button>
          {isCustomized ? (
            <span data-testid="card-lens-customized-badge" style={BADGE_STYLE}>
              {override?.scope === 'org' ? 'Org lens' : 'Customized'}
            </span>
          ) : null}
        </div>
      </div>
      {expanded ? (
        <Suspense fallback={null}>
          <LazyCardLensEditor
            module={module}
            override={override}
            philAuthority={philAuthority}
            canSaveForOrg={!viewer || viewer.tier <= 1}
            onSavePersonal={savePersonal}
            onSaveOrg={saveOrg}
            onReset={reset}
            onAskPhil={onAskPhil}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
