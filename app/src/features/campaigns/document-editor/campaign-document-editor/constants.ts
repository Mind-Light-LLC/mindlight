/* ─── Editor CSS ─── */
export const EDITOR_CSS = `
.campaign-doc-editor .ProseMirror {
  outline: none;
  min-height: 600px;
  padding: 3rem 3.5rem;
  font-family: 'Georgia', 'Times New Roman', serif;
  font-size: 1.08rem;
  line-height: 1.9;
  color: #1a1a1a;
  margin: 0 auto;
}
.campaign-doc-editor .ProseMirror p { margin: 0 0 1em 0; }
.campaign-doc-editor .ProseMirror h1 {
  font-size: 2rem; font-weight: 800; margin: 1.5rem 0 0.75rem;
  color: #111; font-family: 'Manrope', system-ui, sans-serif; letter-spacing: -0.02em;
}
.campaign-doc-editor .ProseMirror h2 {
  font-size: 1.4rem; font-weight: 700; margin: 1.5rem 0 0.6rem;
  color: #1a1a1a; font-family: 'Manrope', system-ui, sans-serif;
}
.campaign-doc-editor .ProseMirror h3 {
  font-size: 1.1rem; font-weight: 700; margin: 1rem 0 0.5rem;
  color: #222; font-family: 'Manrope', system-ui, sans-serif;
}
.campaign-doc-editor .ProseMirror ul,
.campaign-doc-editor .ProseMirror ol { padding-left: 1.5rem; margin: 0.75rem 0; }
.campaign-doc-editor .ProseMirror li { margin: 0.35rem 0; }
.campaign-doc-editor .ProseMirror blockquote {
  border-left: 4px solid #D4AF37; margin: 1.25rem 0;
  padding: 0.75rem 1.25rem; background: rgba(212,175,55,0.04);
  border-radius: 0 8px 8px 0; font-style: italic; color: #555;
}
.campaign-doc-editor .ProseMirror hr {
  border: none; border-top: 2px solid #f0f0f0; margin: 1.5rem 0;
}
.campaign-doc-editor .ProseMirror img {
  max-width: 100%; border-radius: 12px; margin: 1.25rem 0;
  box-shadow: 0 4px 20px rgba(0,0,0,0.08); cursor: pointer; display: block;
}
.campaign-doc-editor .ProseMirror img.ProseMirror-selectednode {
  outline: 3px solid #D4AF37; outline-offset: 2px;
}
.campaign-doc-editor .ProseMirror a { color: #D4AF37; text-decoration: underline; }
.campaign-doc-editor .ProseMirror table {
  border-collapse: collapse; width: 100%; margin: 1.25rem 0;
  border-radius: 8px; overflow: hidden;
}
.campaign-doc-editor .ProseMirror th {
  background: #f5f5f5; border: 1px solid #e0e0e0;
  padding: 0.6rem 0.9rem; font-size: 0.85rem; font-weight: 700;
  text-align: left; font-family: 'Manrope', sans-serif;
}
.campaign-doc-editor .ProseMirror td {
  border: 1px solid #e8e8e8; padding: 0.6rem 0.9rem;
  font-size: 0.9rem; vertical-align: top;
}
.campaign-doc-editor .ProseMirror tr:nth-child(even) td { background: #fafafa; }
.campaign-doc-editor .ProseMirror mark {
  padding: 0.1em 0.2em; border-radius: 3px;
}
.campaign-doc-editor .ProseMirror p.is-empty::before {
  content: attr(data-placeholder); color: #bbb;
  pointer-events: none; float: left; height: 0; font-style: italic;
}
.campaign-doc-editor .ProseMirror .selectedCell { background: rgba(212,175,55,0.1); }
@keyframes cdeSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
`;

/* ─── Device preview widths ─── */
export const DEVICE_WIDTHS: Record<string, string> = {
  desktop: '100%',
  tablet: '768px',
  mobile: '375px',
};

/* ─── AI Style Options ─── */
export const AI_STYLES = [
  { key: 'overview', label: '📋 Campaign Overview', desc: 'Comprehensive campaign document' },
  { key: 'newsletter', label: '📰 Newsletter', desc: 'Engaging donor update' },
  { key: 'donor_brief', label: '💎 Donor Brief', desc: 'Formal major gift prospect brief' },
  { key: 'social_media', label: '📱 Social Media Kit', desc: 'Multi-platform post templates' },
  { key: 'annual_report', label: '📊 Annual Report', desc: 'Report section for this campaign' },
];
