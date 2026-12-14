/**
 * Nonprofit-specific PDF (`jsPDF` binary download), Word (`DOC`), and `CSV`
 * exporters for the Side Portal live document studio. Preserves each
 * nonprofit's own brand colors, font family, letterhead logo, and embedded
 * drag-and-drop images with zero Mind Light watermark. No em dashes.
 */
import type { SidePortalDocImage, SidePortalDocStyle } from './sidePortalDocStyle';
import { buildSidePortalDocPdfBytes, monogramForOrg } from './sidePortalPdfBuilder';

export { buildSidePortalDocPdfBytes };

export interface SidePortalDocExportInput {
  orgName: string;
  title: string;
  body: string;
  style: SidePortalDocStyle;
  images: readonly SidePortalDocImage[];
  citations: readonly string[];
  orgSubtitle?: string | null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function sanitizeExportFilename(orgName: string, title: string): string {
  const cleanPart = (raw: string, fallback: string) =>
    raw
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || fallback;
  return `${cleanPart(orgName, 'Organization')}_${cleanPart(title, 'Report')}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function resolveRemoteImageToDataUrl(src: string | null): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:image/')) return src;
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export function buildBrandedExportHtml(input: SidePortalDocExportInput): string {
  const { orgName, title, body, style, images, citations, orgSubtitle } = input;
  const isoDate = new Date().toISOString().substring(0, 10);
  const paragraphs = body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split('\n');
      const isBulletBlock = lines.every((l) => l.trim().startsWith('- '));
      if (isBulletBlock) {
        const items = lines.map((l) => `<li>${escapeHtml(l.trim().substring(2))}</li>`).join('');
        return `<ul style="margin:8px 0 12px; padding-left:20px; line-height:1.55;">${items}</ul>`;
      }
      return `<p style="margin:0 0 12px; line-height:1.6; white-space:pre-wrap;">${escapeHtml(block)}</p>`;
    })
    .join('\n');

  const imageMarkup = images
    .map(
      (img) => `
        <figure style="margin:14px 0;">
          <img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.alt)}" style="width:100%; max-height:280px; object-fit:cover; border-radius:8px; border:1px solid rgba(0,0,0,0.08);" />
          ${img.caption ? `<figcaption style="font-size:11px; color:#5b6b82; margin-top:4px;">${escapeHtml(img.caption)}</figcaption>` : ''}
        </figure>`,
    )
    .join('\n');

  const logoMarkup = style.logoDataUrl
    ? `<img src="${escapeHtml(style.logoDataUrl)}" alt="${escapeHtml(orgName)} logo" style="width:42px; height:42px; object-fit:contain; border-radius:8px;" />`
    : `<div style="width:40px; height:40px; border-radius:9px; background:${escapeHtml(style.primaryColor)}; color:#ffffff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:15px;">${escapeHtml(monogramForOrg(orgName))}</div>`;

  const footerNote =
    citations.length > 0
      ? `Cited records: ${escapeHtml(citations.join(', '))}`
      : escapeHtml(isoDate);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: letter; margin: 0.6in; }
    body { margin: 0; font-family: ${style.fontFamily}; color: #162235; background: #ffffff; }
    .stripe { height: 6px; background: linear-gradient(90deg, ${escapeHtml(style.primaryColor)} 74%, ${escapeHtml(style.accentColor)} 74%); margin-bottom: 20px; border-radius: 3px; }
    .head { display: flex; align-items: center; justify-content: space-between; border-bottom: 1.5px solid ${escapeHtml(style.primaryColor)}; padding-bottom: 12px; margin-bottom: 18px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .org { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: ${escapeHtml(style.primaryColor)}; }
    h1 { margin: 3px 0 0; font-size: 22px; color: #132540; }
    .foot { margin-top: 28px; padding-top: 10px; border-top: 1px solid rgba(0,0,0,0.12); font-size: 10px; color: #5b6b82; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="stripe"></div>
  <header class="head">
    <div class="brand">
      ${logoMarkup}
      <div>
        <div class="org">${escapeHtml(orgName)}</div>
        <h1>${escapeHtml(title)}</h1>
      </div>
    </div>
    <div style="font-size:11px; color:#5b6b82; text-align:right;">${escapeHtml(orgSubtitle?.trim() || isoDate)}</div>
  </header>
  ${imageMarkup}
  <main>${paragraphs}</main>
  <footer class="foot">
    <span>${escapeHtml(orgName)}</span>
    <span>${footerNote}</span>
  </footer>
</body>
</html>`;
}

export async function exportSidePortalDocPDF(
  input: SidePortalDocExportInput,
): Promise<Uint8Array<ArrayBuffer>> {
  const resolvedLogo = await resolveRemoteImageToDataUrl(input.style.logoDataUrl);
  const resolvedImages: SidePortalDocImage[] = await Promise.all(
    input.images.map(async (img) => ({
      ...img,
      src: (await resolveRemoteImageToDataUrl(img.src)) ?? img.src,
    })),
  );
  const bytes = buildSidePortalDocPdfBytes({
    ...input,
    style: { ...input.style, logoDataUrl: resolvedLogo ?? input.style.logoDataUrl },
    images: resolvedImages,
  });
  const blob = new Blob([bytes], { type: 'application/pdf' });
  triggerBlobDownload(blob, `${sanitizeExportFilename(input.orgName, input.title)}.pdf`);
  return bytes;
}

export function exportSidePortalDocWord(input: SidePortalDocExportInput): void {
  const html = buildBrandedExportHtml(input);
  const blob = new Blob([html], { type: 'application/msword;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeExportFilename(input.orgName, input.title)}.doc`);
}

export function exportSidePortalDocCSV(input: SidePortalDocExportInput): void {
  const lines = input.body
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const escapeCsv = (cell: string) => `"${cell.replace(/"/g, '""')}"`;
  const csv = [
    ['Organization', 'Document', 'Row', 'Content'].map(escapeCsv).join(','),
    ...lines.map((line, idx) =>
      [input.orgName, input.title, String(idx + 1), line].map(escapeCsv).join(','),
    ),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeExportFilename(input.orgName, input.title)}.csv`);
}
