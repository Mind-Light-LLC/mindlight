import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import { ExternalLink } from 'lucide-react';
import { dispatchDashboardTabNavigation } from '../runtime/philUiActionBus';
import type { PhilCanvasEntity } from '../types';

const KIND_LABELS: Record<PhilCanvasEntity['kind'], string> = {
  campaign: 'Campaign',
  program: 'Program',
  event: 'Event',
  volunteer: 'Volunteer',
};

const dashboardTabForEntityKind = (kind: PhilCanvasEntity['kind']): string =>
  kind === 'campaign'
    ? 'campaigns'
    : kind === 'event'
      ? 'events'
      : kind === 'volunteer'
        ? 'volunteers'
        : 'programs';

export const PhilCanvasDock = ({
  entities,
  activeSelections,
  onSelectEntity,
  stacked = false,
}: {
  entities: PhilCanvasEntity[];
  activeSelections: PhilCanvasEntity[];
  onSelectEntity: (entity: PhilCanvasEntity) => void;
  stacked?: boolean;
}) => {
  const activeIds = new Set(activeSelections.map((entity) => `${entity.kind}:${entity.id}`));

  if (!entities || entities.length === 0) return null;

  return (
    <div
      style={{
        width: '100%',
        marginTop: '0.5rem',
        padding: '0.75rem 0 0',
        display: 'grid',
        gap: '0.8rem',
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: stacked ? '1fr' : 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '0.75rem',
        }}
      >
        {entities.map((entity) => {
          const key = `${entity.kind}:${entity.id}`;
          const isActive = activeIds.has(key);
          return (
            <div
              key={key}
              style={{
                borderRadius: '18px',
                border: isActive
                  ? '1px solid rgba(139, 108, 47, 0.42)'
                  : '1px solid rgba(15, 23, 42, 0.08)',
                background: String(neutralGlass().background),
                padding: '0.85rem 0.95rem',
                display: 'grid',
                gap: '0.5rem',
                boxShadow: isActive ? '0 16px 30px rgba(139, 108, 47, 0.12)' : 'none',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  alignItems: 'flex-start',
                }}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectEntity(entity)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectEntity(entity);
                    }
                  }}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    cursor: 'pointer',
                    display: 'grid',
                    gap: '0.35rem',
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                      color: isActive
                        ? 'var(--ml-color-text-primary, #8B6C2F)'
                        : 'var(--ml-color-text-primary, #6B7280)',
                    }}
                  >
                    {KIND_LABELS[entity.kind]}
                  </span>
                  <div
                    style={{
                      fontSize: '0.88rem',
                      fontWeight: 800,
                      color: 'var(--ml-color-text-primary, #111827)',
                    }}
                  >
                    {entity.title}
                  </div>
                  {entity.subtitle ? (
                    <div
                      style={{
                        fontSize: '0.74rem',
                        lineHeight: 1.5,
                        color: 'var(--ml-color-text-muted, #5B6472)',
                      }}
                    >
                      {entity.subtitle}
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  aria-label={`Open ${KIND_LABELS[entity.kind]} tab`}
                  onClick={() =>
                    dispatchDashboardTabNavigation(
                      dashboardTabForEntityKind(entity.kind),
                      `Open ${KIND_LABELS[entity.kind]} workspace`,
                    )
                  }
                  style={{
                    borderRadius: '12px',
                    border: '1px solid rgba(139, 108, 47, 0.28)',
                    background: String(neutralGlass().background),
                    padding: '0.45rem 0.55rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ExternalLink
                    size={16}
                    color="var(--ml-color-text-primary, #8B6C2F)"
                    strokeWidth={2.25}
                    aria-hidden
                  />
                </button>
              </div>
              <div
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  color: isActive
                    ? 'var(--ml-color-text-primary, #8B6C2F)'
                    : 'var(--ml-color-text-primary, #9CA3AF)',
                }}
              >
                {isActive ? 'Active' : entity.source === 'thread' ? 'Thread' : 'Workspace'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
