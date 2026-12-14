/**
 * Duplicate of src/lib/newsletter/renderEmailBlocksHtml.ts for Deno edge bundle.
 * Keep in sync when editing the app version.
 */
export type NewsletterBlock = {
  type: string;
  id?: string;
  content?: string;
  url?: string;
  level?: number;
  stats?: { label: string; value: string }[];
  title?: string;
  series?: { label: string; value: number }[];
  segments?: { label: string; value: number }[];
  current?: number;
  target?: number;
  label?: string;
  items?: { label: string; value: string }[];
  attribution?: string;
  animation?: string;
  values?: number[];
};

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function renderEmailBlocksHtml(
  blocks: NewsletterBlock[],
  opts: { accent?: string; width?: number } = {},
): string {
  const accent = opts.accent || '#D4AF37';
  const maxW = opts.width || 600;
  const inner: string[] = [];
  for (const b of blocks) {
    switch (b.type) {
      case 'heading': {
        const size = b.level === 1 ? '28px' : b.level === 2 ? '22px' : '18px';
        inner.push(
          `<h2 style="margin:0 0 12px 0;font-family:Georgia,serif;font-size:${size};color:#111;">${esc(String(b.content || ''))}</h2>`,
        );
        break;
      }
      case 'text':
        inner.push(
          `<p style="margin:0 0 14px 0;font-family:system-ui,-apple-system,sans-serif;font-size:15px;line-height:1.6;color:#333;white-space:pre-wrap;">${esc(String(b.content || ''))}</p>`,
        );
        break;
      case 'button':
        inner.push(
          `<p style="margin:20px 0;"><a href="${esc(String(b.url || '#'))}" style="display:inline-block;padding:12px 22px;background:${accent};color:#111;text-decoration:none;border-radius:10px;font-weight:700;font-family:system-ui;">${esc(String(b.content || 'Learn more'))}</a></p>`,
        );
        break;
      case 'quote':
        inner.push(
          `<blockquote style="margin:16px 0;padding:12px 16px;border-left:3px solid ${accent};color:#555;font-style:italic;">${esc(String(b.content || ''))}</blockquote>`,
        );
        break;
      case 'divider':
        inner.push(`<hr style="border:0;border-top:1px solid #e5e5e5;margin:20px 0;" />`);
        break;
      case 'stats':
      case 'stats_row': {
        const rows = b.stats || [];
        const cells = rows
          .map(
            (s) =>
              `<td style="padding:10px 12px;border:1px solid #eee;text-align:center;"><div style="font-size:12px;color:#888;">${esc(s.label)}</div><div style="font-size:20px;font-weight:800;color:#111;">${esc(s.value)}</div></td>`,
          )
          .join('');
        inner.push(
          `<table role="presentation" width="100%" style="border-collapse:collapse;margin:12px 0;"><tr>${cells}</tr></table>`,
        );
        break;
      }
      case 'bar_chart': {
        const s = b.series || [];
        const bars = s
          .map((row) => {
            const max = Math.max(1, ...s.map((x) => x.value));
            const pct = Math.round((row.value / max) * 100);
            return `<tr><td style="padding:4px 8px;font-size:12px;color:#666;">${esc(row.label)}</td><td style="padding:4px 8px;"><div style="height:8px;background:#eee;border-radius:4px;"><div style="height:8px;width:${pct}%;background:${accent};border-radius:4px;"></div></div></td><td style="font-size:12px;">${row.value}</td></tr>`;
          })
          .join('');
        inner.push(
          `<p style="font-size:14px;font-weight:700;margin:8px 0;">${esc(String(b.title || 'Chart'))}</p><table role="presentation" width="100%">${bars}</table>`,
        );
        break;
      }
      case 'line_chart': {
        const s = b.series || [];
        const line = s.map((p) => `${p.value}`).join(' · ');
        inner.push(
          `<p style="font-size:13px;color:#666;margin:8px 0;">${esc(String(b.title || 'Trend'))}: ${line}</p>`,
        );
        break;
      }
      case 'goal_bar': {
        const cur = Number(b.current || 0);
        const tar = Math.max(1, Number(b.target || 1));
        const pct = Math.min(100, Math.round((cur / tar) * 100));
        inner.push(
          `<p style="font-size:14px;font-weight:700;">${esc(String(b.label || 'Progress'))}</p><div style="height:14px;background:#f0f0f0;border-radius:8px;overflow:hidden;"><div style="height:14px;width:${pct}%;background:${accent};"></div></div><p style="font-size:12px;color:#666;">$${cur} of $${tar}</p>`,
        );
        break;
      }
      case 'stat_grid': {
        const it = b.items || [];
        const tds = it
          .map(
            (x) =>
              `<td style="width:50%;padding:8px;vertical-align:top;"><div style="font-size:12px;color:#888;">${esc(x.label)}</div><div style="font-size:18px;font-weight:800;">${esc(x.value)}</div></td>`,
          )
          .join('');
        inner.push(`<table role="presentation" width="100%"><tr>${tds}</tr></table>`);
        break;
      }
      case 'donut_chart': {
        const segs = b.segments || [];
        const sum = segs.reduce((a, c) => a + c.value, 0) || 1;
        const bits = segs
          .map(
            (x) =>
              `<tr><td>${esc(x.label)}</td><td style="text-align:right;">${Math.round((x.value / sum) * 100)}%</td></tr>`,
          )
          .join('');
        inner.push(
          `<p style="font-weight:700;">${esc(String(b.title || 'Breakdown'))}</p><table role="presentation" width="100%">${bits}</table>`,
        );
        break;
      }
      case 'sparkline': {
        const v = b.values || [];
        inner.push(
          `<p style="font-size:12px;font-family:ui-monospace,monospace;">${v.map((n) => n.toString()).join(' ')}</p>`,
        );
        break;
      }
      case 'image':
        inner.push(
          b.url
            ? `<p><img src="${esc(b.url)}" alt="" style="max-width:100%;border-radius:12px;" /></p>`
            : `<p style="color:#999;">[image]</p>`,
        );
        break;
      case 'cta_button':
        inner.push(
          `<p style="margin:20px 0;"><a href="${esc(String(b.url || '#'))}" style="display:inline-block;padding:12px 22px;border:1px solid ${accent};color:#111;border-radius:10px;font-weight:800;">${esc(String(b.content || 'Act'))}</a></p>`,
        );
        break;
      default:
        inner.push(`<!-- unknown block: ${esc(b.type)} -->`);
    }
  }

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f6f6f4;padding:24px 12px;">
  <div style="max-width:${maxW}px;margin:0 auto;background:#fff;border-radius:16px;padding:24px 28px;border:1px solid #ececec;">
    ${inner.join('\n')}
  </div>
</body></html>`;
}
