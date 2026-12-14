import { jsPDF } from 'jspdf';
import type { ReportFontStyle } from '../reportAssets';
import type { PreparedReport } from './prepare';
import { drawLine, wrapRuns, type TextLine } from './pdfText';
import type { ReportParagraph, ReportTable } from './types';

const LEFT = 42,
  TOP = 42;
/** Letter and A4 in points; the margins are the same on both. */
const PAGES = {
  letter: { width: 612, height: 792 },
  a4: { width: 595.28, height: 841.89 },
} as const;
interface CellLine {
  line: TextLine;
  indent: number;
  align?: 'left' | 'center' | 'right';
}
function base64(bytes: Uint8Array): string {
  let result = '';
  for (let i = 0; i < bytes.length; i += 8192)
    result += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(result);
}
export function renderReportPDF({ content, fonts, logo }: PreparedReport): Blob {
  const size = PAGES[content.page];
  const WIDTH = size.width - LEFT * 2;
  const BOTTOM = size.height - 48;
  const pdf = new jsPDF({
    unit: 'pt',
    format: content.page,
    compress: true,
    putOnlyUsedFonts: true,
  });
  for (const style of Object.keys(fonts.faces) as ReportFontStyle[]) {
    const name = `report-${style}.ttf`;
    pdf.addFileToVFS(name, base64(fonts.faces[style].bytes));
    pdf.addFont(name, fonts.family, style);
  }
  pdf.setProperties({
    title: content.title,
    creator: 'Mind Light',
    subject: `Saved report revision ${content.revision.version}`,
  });
  pdf.setCreationDate(new Date(content.revision.savedAt));
  let y = TOP;
  const paintGround = () => {
    pdf.setFillColor(content.theme.ground).rect(0, 0, size.width, size.height, 'F');
  };
  paintGround();
  const page = () => {
    pdf.addPage();
    paintGround();
    y = TOP;
    pdf
      .setDrawColor(content.theme.accent)
      .setLineWidth(2)
      .line(LEFT, 27, LEFT + WIDTH, 27);
  };
  if (logo) {
    const scale = Math.min(110 / logo.width, 48 / logo.height);
    pdf.addImage(
      logo.bytes,
      logo.mime === 'image/png' ? 'PNG' : 'JPEG',
      LEFT,
      y,
      logo.width * scale,
      logo.height * scale,
    );
    y += logo.height * scale + 12;
  }
  const text = (paragraph: ReportParagraph) => {
    const size = paragraph.heading === 1 ? 21 : paragraph.heading ? 14 : 10.5;
    const indent = (paragraph.indent ?? 0) * 14;
    const runs = paragraph.runs.map((run) => ({
      ...run,
      bold: run.bold || Boolean(paragraph.heading),
    }));
    if (paragraph.list)
      runs.unshift({
        text: paragraph.list.kind === 'bullet' ? '• ' : `${paragraph.list.index}. `,
        bold: false,
      });
    const width = WIDTH - indent;
    const lines = wrapRuns(pdf, runs, size, width);
    if (paragraph.heading && y + size * 2.7 > BOTTOM) page();
    for (const line of lines) {
      if (y + size * 1.35 > BOTTOM) page();
      drawLine(
        pdf,
        line,
        LEFT + indent,
        y,
        size,
        paragraph.heading ? content.theme.accentInk : content.theme.ink,
        width,
        paragraph.align,
      );
      y += size * 1.35;
    }
    y += paragraph.heading ? 9 : 6;
  };
  const table = (table: ReportTable) => {
    const cellWidth = WIDTH / table.rows[0].cells.length;
    const layouts = table.rows.map((row) => ({
      header: row.header,
      cells: row.cells.map((cell) =>
        cell.paragraphs.flatMap((paragraph) => {
          const runs = paragraph.runs.map((run) => ({
            ...run,
            bold: run.bold || row.header || Boolean(paragraph.heading),
          }));
          if (paragraph.list)
            runs.unshift({
              text: paragraph.list.kind === 'bullet' ? '• ' : `${paragraph.list.index}. `,
              bold: row.header,
            });
          const indent = (paragraph.indent ?? 0) * 14;
          return wrapRuns(pdf, runs, 10, cellWidth - 12 - indent).map((line): CellLine => ({
            line,
            indent,
            align: paragraph.align,
          }));
        }),
      ),
    }));
    const header = layouts.filter(
      (row, index) => row.header && layouts.slice(0, index).every((r) => r.header),
    );
    const lineCount = (cells: CellLine[][]) => Math.max(1, ...cells.map((cell) => cell.length));
    const headerHeight = header.reduce((height, row) => height + lineCount(row.cells) * 14 + 12, 0);
    if (headerHeight > 200) throw new Error('Shorten the table header before exporting.');
    const drawRow = (row: (typeof layouts)[number], start: number, count: number) => {
      const height = count * 14 + 12;
      row.cells.forEach((lines, column) => {
        const x = LEFT + column * cellWidth;
        pdf.setFillColor(row.header ? content.theme.accentInk : content.theme.ground);
        pdf.setDrawColor('#d4d4d4').setLineWidth(0.4).rect(x, y, cellWidth, height, 'FD');
        lines.slice(start, start + count).forEach(({ line, indent, align }, index) => {
          drawLine(
            pdf,
            line,
            x + 6 + indent,
            y + 6 + index * 14,
            10,
            row.header ? '#ffffff' : content.theme.ink,
            cellWidth - 12 - indent,
            align,
          );
        });
      });
      y += height;
    };
    const newTablePage = () => {
      page();
      for (const row of header) drawRow(row, 0, lineCount(row.cells));
    };
    layouts.forEach((row, rowIndex) => {
      const total = lineCount(row.cells);
      if (rowIndex < header.length) {
        if (rowIndex === 0 && y + headerHeight + 26 > BOTTOM) page();
        drawRow(row, 0, total);
        return;
      }
      if (y + total * 14 + 12 > BOTTOM && total * 14 + 12 <= BOTTOM - TOP - headerHeight)
        newTablePage();
      let start = 0;
      while (start < total) {
        const capacity = Math.floor((BOTTOM - y - 12) / 14);
        if (capacity < 1) {
          newTablePage();
          continue;
        }
        const count = Math.min(capacity, total - start);
        drawRow(row, start, count);
        start += count;
        if (start < total) newTablePage();
      }
    });
    y += 12;
  };
  for (const block of content.blocks) {
    if (block.type === 'paragraph') text(block);
    else table(block);
  }
  const pages = pdf.getNumberOfPages();
  const footerY = size.height - 21;
  for (let number = 1; number <= pages; number++) {
    pdf
      .setPage(number)
      .setFont(fonts.family, 'normal')
      .setFontSize(8)
      .setTextColor(content.theme.ink);
    const parts = [`Revision ${content.revision.version}`];
    if (content.pageNumbers) parts.push(`Page ${number} of ${pages}`);
    pdf.text(parts.join('   |   '), LEFT, footerY);
    if (content.pageNumbers)
      pdf.text(content.theme.orgName, LEFT + WIDTH, footerY, { align: 'right' });
    if (content.draftMark) {
      pdf.setFont(fonts.family, 'bold').setFontSize(9).setTextColor(content.theme.accentInk);
      pdf.text('DRAFT', LEFT + WIDTH, TOP - 22, { align: 'right' });
    }
  }
  return new Blob([pdf.output('arraybuffer')], { type: 'application/pdf' });
}
