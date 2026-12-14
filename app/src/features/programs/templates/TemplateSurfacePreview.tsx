import React from 'react';
import {
  Boxes,
  CalendarClock,
  Gauge,
  Link2,
  Lock,
  MapPin,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { colors, typography } from '@styles/tokens';
import type { ProgramSurfaceModuleType } from '@/lib/programSurfaceV1';
import type { ProgramTemplate } from './types';

const MODULE_ICON: Record<ProgramSurfaceModuleType, LucideIcon> = {
  kpi_strip: Gauge,
  inventory_catalog: Boxes,
  volunteer_shifts: CalendarClock,
  field_sites: MapPin,
  quick_links: Link2,
  staged_records: Workflow,
  confidential_notes: Lock,
};

const bar = (width: string, key: string) => (
  <span
    key={key}
    style={{
      display: 'block',
      height: 8,
      width,
      borderRadius: 999,
      background: 'rgba(20,30,22,0.09)',
    }}
  />
);

/** Placeholder body for each module type, shaped like the real thing. */
function ModuleBody({ type }: { type: ProgramSurfaceModuleType }) {
  if (type === 'kpi_strip') {
    return (
      <div style={{ display: 'flex', gap: '0.6rem' }}>
        {['a', 'b', 'c'].map((k) => (
          <div
            key={k}
            style={{
              flex: 1,
              padding: '0.55rem 0.6rem',
              borderRadius: 10,
              background: 'rgba(20,30,22,0.03)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            {bar('55%', `${k}-l`)}
            {bar('72%', `${k}-v`)}
          </div>
        ))}
      </div>
    );
  }

  if (type === 'quick_links') {
    return (
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
        {['60px', '84px', '52px'].map((w) => (
          <span
            key={w}
            style={{
              width: w,
              height: 20,
              borderRadius: 999,
              background: 'rgba(20,30,22,0.05)',
              border: '1px solid rgba(20,30,22,0.06)',
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {['r1', 'r2', 'r3'].map((k, i) => (
        <div key={k} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span
            style={{
              width: 14,
              height: 14,
              borderRadius: 4,
              background: 'rgba(20,30,22,0.07)',
              flexShrink: 0,
            }}
          />
          {bar(`${64 - i * 12}%`, `${k}-a`)}
          <span style={{ flex: 1 }} />
          {bar('34px', `${k}-b`)}
        </div>
      ))}
    </div>
  );
}

export type TemplateSurfacePreviewProps = {
  template: ProgramTemplate;
  /** Compact fits the card grid; full is the preview panel. */
  compact?: boolean;
};

/**
 * A chromeless mockup of the program home this template generates. It renders
 * the same module set the clone writes into `program_surface_v1`, with
 * placeholder rows instead of records, so the shape is honest before any data
 * exists.
 */
export function TemplateSurfacePreview({ template, compact = false }: TemplateSurfacePreviewProps) {
  const modules = compact ? template.modules.slice(0, 3) : template.modules;

  return (
    <div
      data-testid="template-surface-preview"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? '0.5rem' : '0.75rem',
        padding: compact ? '0.75rem' : '1rem',
        borderRadius: 14,
        background: 'var(--ml-glass-surface-bg)',
        border: '1px solid rgba(20,30,22,0.07)',
        boxShadow: '0 10px 30px rgba(16,32,20,0.06)',
      }}
    >
      <div
        style={{
          fontFamily: typography.serif,
          fontWeight: 800,
          fontSize: compact ? '0.85rem' : '1.05rem',
          color: colors.textPrimary,
        }}
      >
        {template.headline}
      </div>

      {modules.map((module) => {
        const Icon = MODULE_ICON[module.type];
        return (
          <div
            key={`${module.type}-${module.title}`}
            style={{
              padding: compact ? '0.55rem 0.6rem' : '0.75rem 0.85rem',
              borderRadius: 12,
              border: '1px solid rgba(20,30,22,0.06)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontSize: compact ? '0.7rem' : '0.78rem',
                fontWeight: 700,
                color: colors.textSecondary,
              }}
            >
              <Icon size={compact ? 13 : 15} />
              {module.title}
            </div>
            <ModuleBody type={module.type} />
          </div>
        );
      })}

      {compact && template.modules.length > modules.length ? (
        <div style={{ fontSize: '0.7rem', color: colors.textTertiary, fontWeight: 600 }}>
          +{template.modules.length - modules.length} more tool
          {template.modules.length - modules.length === 1 ? '' : 's'}
        </div>
      ) : null}
    </div>
  );
}
