import React from 'react';
import { Image } from 'lucide-react';
import { type TypeStyle } from '../../styleFamilyTypes';

type BrandColors = { primary: string; secondary: string; accent: string };

const EMAIL_LIGHT_INK = 'var(--ml-media-ink-on-light)';
const EMAIL_DARK_SURFACE = 'var(--ml-media-overlay-dark)';
const EMAIL_LIGHT_SURFACE = 'var(--ml-media-overlay-light)';

interface BlockRendererProps {
  block: any;
  previewMode: string;
  brandColors: BrandColors;
  ts: TypeStyle;
  darkHeader: boolean;
  webPreview?: boolean;
}

const BlockRenderer = ({
  block,
  previewMode,
  brandColors,
  ts,
  darkHeader,
  webPreview,
}: BlockRendererProps) => {
  const getBlockStyles = (block: any) => {
    const s = block.styles || {};
    return {
      ...(s.fontSize && { fontSize: s.fontSize }),
      ...(s.fontWeight && { fontWeight: s.fontWeight }),
      ...(s.fontStyle && { fontStyle: s.fontStyle }),
      ...(s.textAlign && { textAlign: s.textAlign }),
      ...(s.color && { color: s.color }),
    };
  };

  const anim =
    webPreview && block.animation
      ? { animation: 'nlFade 2.4s ease-in-out infinite alternate' }
      : {};

  switch (block.type) {
    case 'heading':
      return (
        <h2
          key={block.id}
          style={{
            fontSize: previewMode === 'mobile' ? '1.3rem' : '1.6rem',
            fontWeight: ts.headingWeight,
            color: darkHeader ? ts.ink : brandColors.secondary,
            margin: '0 0 0.5rem 0',
            lineHeight: '1.3',
            letterSpacing: darkHeader ? '0.02em' : '-0.5px',
            fontFamily: ts.bodyFont,
            ...getBlockStyles(block),
          }}
        >
          {block.content || 'Heading'}
        </h2>
      );

    case 'text':
      return (
        <p
          key={block.id}
          style={{
            fontSize: previewMode === 'mobile' ? '0.9rem' : '1rem',
            color: darkHeader ? ts.ink : EMAIL_LIGHT_INK,
            lineHeight: '1.7',
            margin: '0 0 1rem 0',
            whiteSpace: 'pre-line',
            fontFamily: ts.bodyFont,
            ...getBlockStyles(block),
            ...anim,
          }}
        >
          {block.content || 'Your text goes here...'}
        </p>
      );

    case 'button':
    case 'cta_button': {
      const outline = block.type === 'cta_button';
      return (
        <div key={block.id} style={{ textAlign: 'center', margin: '1.5rem 0' }}>
          <a
            href={block.url || '#'}
            onClick={(e) => e.preventDefault()}
            style={{
              display: 'inline-block',
              padding: '0.9rem 2.5rem',
              background: outline ? 'transparent' : brandColors.primary,
              color: outline ? brandColors.primary : '#fff',
              border: outline ? `2px solid ${brandColors.primary}` : 'none',
              borderRadius: '12px',
              textDecoration: 'none',
              fontWeight: 800,
              fontSize: '0.95rem',
              letterSpacing: '0.5px',
              boxShadow: outline ? 'none' : `0 4px 14px ${brandColors.primary}40`,
            }}
          >
            {block.content || 'Click Here'}
          </a>
        </div>
      );
    }

    case 'quote':
      return (
        <blockquote
          key={block.id}
          style={{
            borderLeft: `4px solid ${brandColors.primary}`,
            padding: '1rem 1.5rem',
            margin: '1.5rem 0',
            background: brandColors.accent,
            borderRadius: '0 12px 12px 0',
            fontStyle: 'italic',
            color: darkHeader ? ts.muted : '#555',
            fontSize: '1rem',
            lineHeight: '1.6',
            fontFamily: ts.bodyFont,
          }}
        >
          {block.content || 'Your quote here...'}
        </blockquote>
      );

    case 'divider':
      return (
        <hr
          key={block.id}
          style={{
            border: 'none',
            borderTop: '2px solid #f0f0f0',
            margin: '2rem 0',
          }}
        />
      );

    case 'stats':
    case 'stats_row':
      return (
        <div
          key={block.id}
          style={{
            display: 'grid',
            gridTemplateColumns: previewMode === 'mobile' ? '1fr' : '1fr 1fr 1fr',
            gap: '1rem',
            margin: '1.5rem 0',
          }}
        >
          {(block.stats || []).map((stat: { label: string; value: string }, i: number) => (
            <div
              key={i}
              style={{
                textAlign: 'center',
                padding: '1.25rem',
                background: brandColors.accent,
                borderRadius: '14px',
                border: `1px solid ${brandColors.primary}15`,
              }}
            >
              <div
                style={{
                  fontSize: '1.6rem',
                  fontWeight: 900,
                  color: brandColors.primary,
                  letterSpacing: '-0.5px',
                  ...anim,
                }}
              >
                {stat.value || '—'}
              </div>
              <div
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  color: darkHeader ? ts.muted : '#888',
                  marginTop: '0.3rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                {stat.label || 'Label'}
              </div>
            </div>
          ))}
        </div>
      );

    case 'bar_chart': {
      const s = block.series || [];
      const max = Math.max(1, ...s.map((x: { value: number }) => x.value));
      return (
        <div key={block.id} style={{ margin: '1.5rem 0' }}>
          <div
            style={{
              fontWeight: 800,
              marginBottom: 8,
              color: darkHeader ? ts.ink : EMAIL_LIGHT_INK,
            }}
          >
            {block.title || 'Chart'}
          </div>
          {s.map((row: { label: string; value: number }, i: number) => {
            const pct = Math.round((row.value / max) * 100);
            return (
              <div
                key={i}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 4fr auto',
                  gap: 8,
                  alignItems: 'center',
                  marginBottom: 6,
                  fontSize: '0.8rem',
                }}
              >
                <span style={{ color: ts.muted }}>{row.label}</span>
                <div
                  style={{
                    height: 8,
                    background: darkHeader ? EMAIL_DARK_SURFACE : EMAIL_LIGHT_SURFACE,
                    borderRadius: 4,
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: 8,
                      background: brandColors.primary,
                      borderRadius: 4,
                      transition: webPreview ? 'width 0.6s ease' : undefined,
                    }}
                  />
                </div>
                <span style={{ color: darkHeader ? ts.ink : EMAIL_LIGHT_INK }}>{row.value}</span>
              </div>
            );
          })}
        </div>
      );
    }

    case 'line_chart': {
      const s = block.series || [];
      const line = s.map((p: { value: number }) => p.value).join(' → ');
      return (
        <p
          key={block.id}
          style={{
            fontSize: '0.85rem',
            color: ts.muted,
            margin: '1rem 0',
            fontFamily: ts.bodyFont,
          }}
        >
          <strong style={{ color: darkHeader ? ts.ink : EMAIL_LIGHT_INK }}>
            {block.title || 'Trend'}
          </strong>
          {': '}
          {line}
        </p>
      );
    }

    case 'donut_chart': {
      const segs = block.segments || [];
      const sum = segs.reduce((a: number, c: { value: number }) => a + c.value, 0) || 1;
      return (
        <div key={block.id} style={{ margin: '1.25rem 0' }}>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>{block.title || 'Breakdown'}</div>
          {segs.map((x: { label: string; value: number }, i: number) => (
            <div
              key={i}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.85rem',
                color: darkHeader ? ts.ink : EMAIL_LIGHT_INK,
              }}
            >
              <span>{x.label}</span>
              <span>{Math.round((x.value / sum) * 100)}%</span>
            </div>
          ))}
        </div>
      );
    }

    case 'goal_bar': {
      const cur = Number(block.current || 0);
      const tar = Math.max(1, Number(block.target || 1));
      const pct = Math.min(100, Math.round((cur / tar) * 100));
      return (
        <div key={block.id} style={{ margin: '1.5rem 0' }}>
          <div style={{ fontWeight: 800, marginBottom: 6 }}>{block.label || 'Progress'}</div>
          <div
            style={{
              height: 14,
              background: darkHeader ? EMAIL_DARK_SURFACE : EMAIL_LIGHT_SURFACE,
              borderRadius: 8,
            }}
          >
            <div
              style={{
                height: 14,
                width: `${pct}%`,
                background: brandColors.primary,
                borderRadius: 8,
                transition: webPreview ? 'width 1.2s ease' : undefined,
                ...anim,
              }}
            />
          </div>
          <div style={{ fontSize: '0.75rem', color: ts.muted, marginTop: 6 }}>
            ${cur.toLocaleString()} of ${tar.toLocaleString()}
          </div>
        </div>
      );
    }

    case 'sparkline': {
      const v = (block.values || []) as number[];
      return (
        <p
          key={block.id}
          style={{
            fontSize: 12,
            fontFamily: 'ui-monospace, monospace',
            color: darkHeader ? ts.ink : EMAIL_LIGHT_INK,
            letterSpacing: 1,
          }}
        >
          {v.join(' · ')}
        </p>
      );
    }

    case 'stat_grid': {
      const it = block.items || [];
      return (
        <div
          key={block.id}
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 12,
            margin: '1rem 0',
          }}
        >
          {it.map((x: { label: string; value: string }, i: number) => (
            <div key={i}>
              <div style={{ fontSize: '0.7rem', color: ts.muted, textTransform: 'uppercase' }}>
                {x.label}
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{x.value}</div>
            </div>
          ))}
        </div>
      );
    }

    case 'image':
    case 'hero_image': {
      const h = block.type === 'hero_image' ? 240 : 200;
      return (
        <div
          key={block.id}
          style={{
            width: '100%',
            height: h,
            background: darkHeader ? EMAIL_DARK_SURFACE : EMAIL_LIGHT_SURFACE,
            borderRadius: 14,
            margin: '1.5rem 0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#bbb',
            overflow: 'hidden',
          }}
        >
          {block.url ? (
            <img
              src={block.url}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <Image size={40} />
          )}
        </div>
      );
    }

    default:
      return (
        <div
          key={block.id || Math.random()}
          style={{
            fontSize: '0.75rem',
            color: 'var(--ml-color-text-muted, #999)',
            border: '1px dashed #ddd',
            padding: 8,
          }}
        >
          Unsupported block: {String(block.type)}
        </div>
      );
  }
};

export default BlockRenderer;
