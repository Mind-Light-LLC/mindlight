/**
 * Export a letter to PDF via a print window (no dependency, no server round-trip).
 *
 * Mirrors the print-to-PDF approach in the grant workspace exporter but stays
 * local to the letters slice so the Phil feature does not deep-import grants.
 * `bodyHtml` is TipTap `getHTML()` output (a closed node/mark set: p, headings,
 * lists, bold/italic) so it carries no scripts; the title is escaped defensively.
 */

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const PRINT_CSS = `
  @page { margin: 22mm; }
  html, body { margin: 0; }
  body { font-family: "Manrope", system-ui, -apple-system, sans-serif; color: #1a1a17; }
  .letter { max-width: 640px; margin: 0 auto; font-size: 12.5pt; line-height: 1.6; }
  .letter h2 { font-size: 15pt; font-weight: 700; margin: 0 0 8pt; }
  .letter h3 { font-size: 13pt; font-weight: 700; margin: 0 0 6pt; }
  .letter p { margin: 0 0 10pt; }
  .letter ul { margin: 0 0 10pt 16pt; padding: 0; }
  .letter li { margin: 0 0 4pt; }
`;

/**
 * Open a print window seeded with the letter and trigger the print dialog.
 * Returns false when the pop-up was blocked (window.open === null) so the caller
 * can prompt the user to allow pop-ups or copy instead; true once it opened.
 */
export function exportLetterPdf(title: string, bodyHtml: string): boolean {
  const win = window.open('', '_blank', 'width=820,height=1000');
  if (!win) return false;

  const safeTitle = escapeHtml(title);
  win.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title>` +
      `<style>${PRINT_CSS}</style></head>` +
      `<body><article class="letter">${bodyHtml}</article>` +
      `<script>window.onload=function(){setTimeout(function(){window.print();},180);};</scr` +
      `ipt>` +
      `</body></html>`,
  );
  win.document.close();
  return true;
}
