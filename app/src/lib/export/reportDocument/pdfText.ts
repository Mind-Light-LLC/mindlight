import type { jsPDF } from 'jspdf';
import { runStyle } from './prepare';
import type { ReportRun } from './types';

export interface TextPiece {
  run: ReportRun;
  text: string;
  width: number;
}
export interface TextLine {
  pieces: TextPiece[];
  width: number;
}
export function wrapRuns(pdf: jsPDF, runs: ReportRun[], size: number, width: number): TextLine[] {
  if (width < size) throw new Error('Reduce table columns or list nesting before exporting.');
  const lines: TextLine[] = [{ pieces: [], width: 0 }];
  const next = () => {
    lines.push({ pieces: [], width: 0 });
  };
  const append = (run: ReportRun, text: string, measured: number) => {
    const line = lines[lines.length - 1];
    const last = line.pieces[line.pieces.length - 1];
    if (last?.run === run) {
      last.text += text;
      last.width += measured;
    } else line.pieces.push({ run, text, width: measured });
    line.width += measured;
  };
  for (const run of runs) {
    pdf.setFont('Liberation Sans', runStyle(run)).setFontSize(size);
    const tokens = run.text.match(/\r\n|\r|\n|[^\S\r\n]+|\S+/g) ?? [];
    for (const token of tokens) {
      if (/^[\r\n]+$/.test(token)) {
        next();
        continue;
      }
      const measured = pdf.getTextWidth(token);
      if (measured <= width) {
        if (lines[lines.length - 1].width + measured > width) {
          next();
          if (/^\s+$/.test(token)) continue;
        }
        append(run, token, measured);
      } else {
        for (const character of token) {
          const charWidth = pdf.getTextWidth(character);
          if (charWidth > width) throw new Error('A table column is too narrow for this text.');
          if (lines[lines.length - 1].width + charWidth > width) next();
          append(run, character, charWidth);
        }
      }
    }
  }
  return lines;
}
export function drawLine(
  pdf: jsPDF,
  line: TextLine,
  x: number,
  y: number,
  size: number,
  color: string,
  width: number,
  align = 'left',
): void {
  let at =
    x +
    (align === 'right' ? width - line.width : align === 'center' ? (width - line.width) / 2 : 0);
  for (const piece of line.pieces) {
    pdf.setFont('Liberation Sans', runStyle(piece.run)).setFontSize(size).setTextColor(color);
    pdf.text(piece.text, at, y, { baseline: 'top' });
    if (piece.run.link) pdf.link(at, y, piece.width, size * 1.25, { url: piece.run.link });
    if (piece.run.underline || piece.run.link) {
      pdf
        .setDrawColor(color)
        .setLineWidth(0.4)
        .line(at, y + size + 1, at + piece.width, y + size + 1);
    }
    if (piece.run.strike) pdf.line(at, y + size * 0.55, at + piece.width, y + size * 0.55);
    at += piece.width;
  }
}
