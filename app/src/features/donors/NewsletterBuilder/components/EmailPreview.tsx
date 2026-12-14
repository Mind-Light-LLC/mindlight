import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Mail } from 'lucide-react';
import { resolveClientChartBlocks } from '@lib/newsletter/resolveClientChartBlocks';
import { TYPE_STYLE_FAMILY, type TypeStyle } from '../styleFamilyTypes';
import BlockRenderer from './email-preview/BlockRenderer';

type BrandColors = { primary: string; secondary: string; accent: string };

const EmailPreview = ({
  blocks,
  subject,
  brandColors,
  previewMode,
  nonprofitId,
  contentRunId: previewRunId,
  webPreview,
  typeStyle,
}: {
  blocks: any[];
  subject: string;
  brandColors: BrandColors;
  previewMode: string;
  nonprofitId?: string;
  contentRunId?: string | null;
  webPreview?: boolean;
  typeStyle?: TypeStyle;
}) => {
  const maxWidth = previewMode === 'mobile' ? '375px' : '600px';
  const ts: TypeStyle = typeStyle || TYPE_STYLE_FAMILY.modern;
  const darkHeader = ts.pageBg === TYPE_STYLE_FAMILY.signal.pageBg;
  const [resolved, setResolved] = useState(blocks);

  useEffect(() => {
    if (!nonprofitId) {
      setResolved(blocks);
      return undefined;
    }
    let alive = true;
    void resolveClientChartBlocks(nonprofitId, blocks).then((r) => {
      if (alive) setResolved(r);
    });
    return () => {
      alive = false;
    };
  }, [blocks, nonprofitId]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '2rem',
        background: webPreview
          ? 'transparent'
          : 'color-mix(in srgb, var(--ml-media-ink-on-light) 5%, var(--ml-media-overlay-light))',
        borderRadius: 20,
        minHeight: '400px',
      }}
    >
      {webPreview && (
        <style>{`@keyframes nlFade { from { opacity: 0.55; } to { opacity: 1; } }`}</style>
      )}
      <motion.div
        animate={{ maxWidth }}
        transition={{ duration: 0.3, ease: 'easeInOut' }}
        style={{
          width: '100%',
          maxWidth,
          background: darkHeader ? 'var(--ml-media-overlay-dark)' : 'var(--ml-media-overlay-light)',
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: '0 8px 30px rgba(0,0,0,0.08)',
        }}
      >
        <div
          style={{
            padding: '1.5rem 2rem',
            background: brandColors.primary,
            color: '#fff',
          }}
        >
          <div
            style={{
              fontSize: '0.65rem',
              opacity: 0.7,
              fontWeight: 600,
              letterSpacing: 1,
              textTransform: 'uppercase',
              marginBottom: '0.5rem',
            }}
          >
            From: Your Organization
          </div>
          <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>
            {subject || 'Newsletter Subject Line'}
          </div>
        </div>

        <div
          style={{
            padding: previewMode === 'mobile' ? '1.5rem' : '2.5rem',
            color: darkHeader ? ts.ink : undefined,
            background: darkHeader ? 'var(--ml-media-overlay-dark)' : undefined,
          }}
        >
          {resolved.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#ccc' }}>
              <Mail size={40} style={{ marginBottom: '1rem' }} />
              <p style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                Add content blocks to see preview
              </p>
            </div>
          ) : (
            resolved.map((b) => (
              <BlockRenderer
                key={b.id}
                block={b}
                previewMode={previewMode}
                brandColors={brandColors}
                ts={ts}
                darkHeader={darkHeader}
                webPreview={webPreview}
              />
            ))
          )}
        </div>

        <div
          style={{
            padding: '1.5rem 2rem',
            borderTop: darkHeader ? '1px solid #222' : '1px solid #f0f0f0',
            textAlign: 'center',
            fontSize: '0.7rem',
            color: darkHeader ? ts.muted : '#bbb',
            lineHeight: 1.8,
          }}
        >
          <p style={{ margin: 0 }}>Sent with care through Mind Light</p>
          <p style={{ margin: '0.25rem 0 0 0' }}>
            {nonprofitId && previewRunId ? (
              <span>
                <a
                  href={`/content-preview/${nonprofitId}/${previewRunId}`}
                  style={{ color: 'inherit' }}
                >
                  Open browser preview
                </a>
                {' · '}
              </span>
            ) : null}
            <a href="#" onClick={(e) => e.preventDefault()} style={{ color: 'inherit' }}>
              Unsubscribe
            </a>
            {' · '}
            <a href="#" onClick={(e) => e.preventDefault()} style={{ color: 'inherit' }}>
              Preferences
            </a>
          </p>
        </div>
      </motion.div>
    </div>
  );
};

export default EmailPreview;
