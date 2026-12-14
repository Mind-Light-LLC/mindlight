/**
 * SurfaceRenderer — draws a validated `SurfaceDescriptorV1` with our components.
 *
 * This file is the reason the protocol is worth having. Every colour, radius
 * and spacing below is ours; the descriptor carries none of them. So a surface
 * a model composed months ago renders correctly in both scenes today, and
 * follows the design system when it moves.
 *
 * The switch is exhaustive over the catalog, and there is no default branch
 * that renders unknown markup. A component the catalog declares but this file
 * does not draw is caught by `SurfaceRenderer.test.tsx`, which walks
 * `CATALOG_COMPONENT_NAMES` and fails on the gap. A descriptor that validates
 * and then draws nothing would be the worst of both worlds.
 */
import {
  Box,
  CheckCircle2,
  Clock,
  DollarSign,
  MapPin,
  Sprout,
  TrendingUp,
  Users,
} from 'lucide-react';
import { workspaceAccent, type WorkspaceAccentName } from '@styles/palette';
import {
  flattenFromRoot,
  resolveBinding,
  type SurfaceDescriptorV1,
  type SurfaceNodeV1,
} from '@/lib/surfaceProtocol';
import { ApprovalGateBannerNode, ProofStatusStripNode } from './SafetyNetSurfaceParts';

const INK = 'var(--ml-color-text-primary, #111827)';
const INK_MUTED = 'var(--ml-color-text-muted, #64748b)';
const BORDER = 'var(--ml-color-border-subtle, rgba(15,23,42,0.10))';
const GLASS = 'var(--ml-glass-surface-bg, rgba(255,255,255,0.66))';

const ICONS = {
  sprout: Sprout,
  users: Users,
  'map-pin': MapPin,
  chart: TrendingUp,
  clock: Clock,
  dollar: DollarSign,
  check: CheckCircle2,
  box: Box,
} as const;

const GAPS = { tight: '0.4rem', normal: '0.75rem', loose: '1.25rem' } as const;

function accentOf(value: unknown): string {
  const name = typeof value === 'string' ? value : 'programs';
  return workspaceAccent[name as WorkspaceAccentName] ?? workspaceAccent.programs;
}

function gapOf(value: unknown): string {
  const key = typeof value === 'string' ? value : 'normal';
  return GAPS[key as keyof typeof GAPS] ?? GAPS.normal;
}

/** A number a person can read. Bindings that resolve to nothing say so. */
function fmt(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return value.toLocaleString();
  if (typeof value === 'string' && value.trim()) return value;
  return 'Not yet';
}

export interface SurfaceRendererProps {
  descriptor: SurfaceDescriptorV1;
  /** Invoked when an ActionButton is pressed. The id is a registered action. */
  onAction?: (actionId: string) => void;
}

export function SurfaceRenderer({ descriptor, onAction }: SurfaceRendererProps) {
  const byId = new Map(descriptor.nodes.map((n) => [n.id, n]));
  // Touch the flattened order so an unreachable node is never drawn.
  const reachable = new Set(flattenFromRoot(descriptor).map((n) => n.id));

  const draw = (id: string, depth = 0): React.ReactNode => {
    const node = byId.get(id);
    if (!node || !reachable.has(id)) return null;
    return (
      <Node
        key={id}
        node={node}
        descriptor={descriptor}
        draw={draw}
        depth={depth}
        onAction={onAction}
      />
    );
  };

  return <>{draw(descriptor.root)}</>;
}

function Node({
  node,
  descriptor,
  draw,
  depth,
  onAction,
}: {
  node: SurfaceNodeV1;
  descriptor: SurfaceDescriptorV1;
  draw: (id: string, depth?: number) => React.ReactNode;
  depth: number;
  onAction?: (actionId: string) => void;
}) {
  const p = node.props;
  const kids = node.children.map((childId) => draw(childId, depth + 1));

  switch (node.component) {
    case 'Stack':
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: gapOf(p.gap) }}>{kids}</div>
      );

    case 'Row':
      return <div style={{ display: 'flex', flexWrap: 'wrap', gap: gapOf(p.gap) }}>{kids}</div>;

    case 'Panel': {
      const accent = accentOf(p.accent);
      return (
        <section
          style={{
            background: GLASS,
            border: `1px solid ${BORDER}`,
            borderRadius: 16,
            padding: '0.95rem 1.05rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.7rem',
            backdropFilter: 'blur(12px) saturate(1.2)',
            WebkitBackdropFilter: 'blur(12px) saturate(1.2)',
          }}
        >
          {typeof p.title === 'string' ? (
            <h3
              style={{
                margin: 0,
                fontSize: '0.74rem',
                fontWeight: 800,
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
                color: accent,
              }}
            >
              {p.title}
            </h3>
          ) : null}
          {kids}
        </section>
      );
    }

    case 'MetricTile': {
      const accent = accentOf(p.accent);
      const Icon = ICONS[p.icon as keyof typeof ICONS] ?? Box;
      const value = resolveBinding(descriptor.data, String(p.value));
      const shown = fmt(value);
      const known = shown !== 'Not yet';
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.4rem',
            padding: '0.7rem 0.8rem',
            borderRadius: 13,
            border: `1px solid ${BORDER}`,
            minWidth: 150,
            color: accent,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <span
              style={{
                width: 24,
                height: 24,
                borderRadius: 7,
                display: 'grid',
                placeItems: 'center',
                background: 'color-mix(in srgb, currentColor 14%, transparent)',
              }}
            >
              <Icon size={13} aria-hidden="true" />
            </span>
            <span
              style={{
                fontSize: '0.66rem',
                fontWeight: 800,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: INK_MUTED,
              }}
            >
              {String(p.label)}
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '0.28rem',
              fontSize: '1.4rem',
              fontWeight: 700,
              letterSpacing: '-0.02em',
              fontVariantNumeric: 'tabular-nums',
              color: known ? INK : INK_MUTED,
            }}
          >
            {shown}
            {known ? (
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: INK_MUTED }}>
                {String(p.unit)}
              </span>
            ) : null}
          </div>
          {typeof p.subValue === 'string' ? (
            <span style={{ fontSize: '0.7rem', color: INK_MUTED }}>{p.subValue}</span>
          ) : null}
        </div>
      );
    }

    case 'ProgressRow': {
      const accent = accentOf(p.accent);
      const value = Number(resolveBinding(descriptor.data, String(p.value)) ?? 0);
      const target = Number(resolveBinding(descriptor.data, String(p.target)) ?? 0);
      const pct = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
            <span style={{ color: INK }}>{String(p.label)}</span>
            <span style={{ color: INK_MUTED, fontVariantNumeric: 'tabular-nums' }}>
              {target > 0 ? `${value} of ${target}` : 'No target set'}
            </span>
          </div>
          <div style={{ height: 5, borderRadius: 999, background: 'rgba(127,127,127,0.18)' }}>
            <div
              style={{ width: `${pct}%`, height: '100%', borderRadius: 999, background: accent }}
            />
          </div>
        </div>
      );
    }

    case 'RecordList': {
      const raw = resolveBinding(descriptor.data, String(p.items));
      const items = Array.isArray(raw) ? raw : [];
      if (items.length === 0) {
        return (
          <p style={{ margin: 0, fontSize: '0.78rem', color: INK_MUTED }}>
            {typeof p.emptyText === 'string' ? p.emptyText : 'Nothing here yet.'}
          </p>
        );
      }
      return (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {items.map((item, i) => {
            const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
            return (
              <div
                key={`${node.id}-${i}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '0.6rem',
                  fontSize: '0.78rem',
                  padding: '0.35rem 0',
                  borderTop: i === 0 ? 'none' : `1px solid ${BORDER}`,
                }}
              >
                <span style={{ color: INK }}>{String(row.label ?? '')}</span>
                <span style={{ color: INK_MUTED, fontVariantNumeric: 'tabular-nums' }}>
                  {String(row.value ?? '')}
                </span>
              </div>
            );
          })}
        </div>
      );
    }

    case 'Prose': {
      const tone =
        p.tone === 'warning' ? workspaceAccent.events : p.tone === 'muted' ? INK_MUTED : INK;
      return (
        <p style={{ margin: 0, fontSize: '0.85rem', lineHeight: 1.5, color: tone }}>
          {String(p.text)}
        </p>
      );
    }

    case 'ActionButton': {
      const actionId = String(p.action);
      return (
        <button
          type="button"
          onClick={() => onAction?.(actionId)}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: 1,
            minHeight: 44,
            padding: '0.6rem 0.8rem',
            borderRadius: 12,
            cursor: 'pointer',
            fontFamily: 'inherit',
            textAlign: 'left',
            color: INK,
            background: 'color-mix(in srgb, currentColor 6%, transparent)',
            border: `1px solid ${BORDER}`,
          }}
        >
          <span style={{ fontSize: '0.84rem', fontWeight: 700 }}>{String(p.label)}</span>
          {typeof p.hint === 'string' ? (
            <span style={{ fontSize: '0.72rem', color: INK_MUTED }}>{p.hint}</span>
          ) : null}
        </button>
      );
    }

    case 'ProofStatusStrip':
      return <ProofStatusStripNode node={node} data={descriptor.data} />;

    case 'ApprovalGateBanner':
      return <ApprovalGateBannerNode node={node} data={descriptor.data} onAction={onAction} />;

    default:
      // Unreachable: parse rejects anything not in the catalog. Kept as a
      // silent null rather than a throw so one stale node cannot blank a page.
      return null;
  }
}
