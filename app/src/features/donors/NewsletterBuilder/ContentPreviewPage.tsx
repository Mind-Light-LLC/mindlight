import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router';
import { contentAiApi } from '@api';
import { BRAND_PALETTES } from './constants';
import EmailPreview from './components/EmailPreview';
import { TYPE_STYLE_FAMILY, type BuilderStyleFamily } from './styleFamilyTypes';

/**
 * Full-page animated preview for a generation run (dashboard-auth users).
 * Route: /content-preview/:nonprofitId/:runId
 */
const ContentPreviewPage = () => {
  const { nonprofitId = '', runId = '' } = useParams<{
    nonprofitId: string;
    runId: string;
  }>();
  const [subject, setSubject] = useState('');
  const [blocks, setBlocks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [family, setFamily] = useState<BuilderStyleFamily>('modern');

  useEffect(() => {
    if (!runId) return undefined;
    let alive = true;
    void (async () => {
      setLoading(true);
      const { data, error } = await contentAiApi.getContentRun(runId);
      if (!alive) return;
      if (error || !data) {
        setErr('Could not load this content run.');
        setLoading(false);
        return;
      }
      if (String((data as { nonprofit_id?: string }).nonprofit_id) !== nonprofitId) {
        setErr('This preview does not match the organization in the URL.');
        setLoading(false);
        return;
      }
      const row = data as { variants?: unknown; params?: { variantCount?: number } };
      const v0 = Array.isArray(row.variants)
        ? (row.variants[0] as { email?: { subject?: string; blocks?: any[] } })
        : null;
      const em = v0?.email;
      setSubject(em?.subject || 'Newsletter');
      setBlocks(Array.isArray(em?.blocks) ? em!.blocks! : []);
      const { data: st } = await contentAiApi.getStyleProfile(nonprofitId);
      if (st?.family) setFamily((st.family as BuilderStyleFamily) || 'modern');
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [runId, nonprofitId]);

  const brandColors = BRAND_PALETTES[0];
  const typeStyle = TYPE_STYLE_FAMILY[family] || TYPE_STYLE_FAMILY.modern;

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <p style={{ color: 'var(--ml-color-text-muted, #666)' }}>Loading preview…</p>
      </div>
    );
  }
  if (err) {
    return (
      <div style={{ padding: '2rem', maxWidth: 480 }}>
        <p style={{ color: 'var(--ml-color-danger)' }}>{err}</p>
        <Link to={`/manage/${nonprofitId}`} style={{ color: '#D4AF37' }}>
          Back to dashboard
        </Link>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: typeStyle.pageBg,
        padding: '2rem 1rem',
        fontFamily: typeStyle.bodyFont,
        color: typeStyle.ink,
      }}
    >
      <div style={{ maxWidth: 720, margin: '0 auto 1.5rem' }}>
        <Link
          to={`/manage/${nonprofitId}`}
          style={{ fontSize: '0.85rem', color: typeStyle.muted, textDecoration: 'none' }}
        >
          ← Back to dashboard
        </Link>
        <h1 style={{ fontSize: '1.2rem', fontWeight: 800, margin: '0.75rem 0 0' }}>
          Browser preview
        </h1>
        <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem', color: typeStyle.muted }}>
          Animations and layout render here; email remains a static snapshot for inboxes.
        </p>
      </div>
      <EmailPreview
        blocks={blocks}
        subject={subject}
        brandColors={brandColors}
        previewMode="desktop"
        nonprofitId={nonprofitId}
        contentRunId={runId}
        webPreview
        typeStyle={typeStyle}
      />
    </div>
  );
};

export default ContentPreviewPage;
