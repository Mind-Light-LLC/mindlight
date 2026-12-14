/**
 * Client-side export pipeline (builders).
 *
 * Takes the application responses (plus the `document_checklist`) and compiles
 * a `CanonicalDocument` v1 AST, producing:
 *   - a spreadsheet of the answers and the required-docs checklist (via `xlsx`),
 *   - a DOCX narrative (via `docx`),
 *   - a PDF narrative (via `jspdf`),
 *   - and a submission package in any of the above formats.
 *
 * Pre-export readiness gaps and unanswered prompts live on
 * `CanonicalDocument.workspaceDiagnostics` rather than cluttering exported
 * correspondence with raw placeholder banners when structured sections exist.
 *
 * No `@lib/supabaseClient`, no React, no `any`, no em dashes.
 */

import * as XLSX from 'xlsx';
import { Document, Packer, Paragraph, HeadingLevel, TextRun } from 'docx';
import { jsPDF } from 'jspdf';
import {
  compileGrantApplicationToAst,
  type CanonicalBlock,
  type CanonicalDocument,
} from '@lib/documentAst';
import {
  readQuestionAnswers,
  buildQuestionList,
  readNofoQuestions,
  isAnswered,
  type NofoQuestionView,
  type AnswerValue,
} from '../answers/answerModel';

/** One required-document row, normalized from the loose `document_checklist` JSON. */
export interface RequiredDocView {
  name: string;
  status: string;
  required: boolean;
}

/** The normalized inputs the builders consume. */
export interface ExportInput {
  /** A human label for the application (funder name or similar). */
  title: string;
  /** Raw `question_answers` JSON (any shape; tolerated). */
  questionAnswers: unknown;
  /** Raw `grant_opportunities.nofo_parsed_questions` JSON (optional; tolerated). */
  nofoParsedQuestions?: unknown;
  /** Raw `document_checklist` JSON (any shape; tolerated). */
  documentChecklist?: unknown;
  /** Optional issuer organization display name. */
  issuerName?: string;
  /** Optional recipient foundation display name. */
  recipientName?: string | null;
  /** Optional prepared date string (YYYY-MM-DD). */
  preparedDate?: string;
  /** Clean external correspondence mode (defaults to true). */
  zeroFingerprint?: boolean;
}

/** The export formats the panel offers. */
export type ExportFormat = 'xlsx' | 'docx' | 'pdf';

/** MIME types per format (used by the panel for the download anchor). */
export const EXPORT_MIME: Record<ExportFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pdf: 'application/pdf',
};

/** File extension per format. */
export const EXPORT_EXT: Record<ExportFormat, string> = {
  xlsx: 'xlsx',
  docx: 'docx',
  pdf: 'pdf',
};

/** A resolved answer row paired with its question (for ordered rendering). */
interface AnswerRow {
  question: NofoQuestionView;
  answer: AnswerValue;
}

/**
 * Normalize a loose `document_checklist` value into doc views. Tolerant: a
 * non-array (or missing) value yields an empty list; entries may be strings or
 * objects with `document_name`/`name`, `status`, `required`.
 */
export function readDocumentChecklist(value: unknown): RequiredDocView[] {
  if (!Array.isArray(value)) return [];
  const out: RequiredDocView[] = [];
  for (const entry of value) {
    if (typeof entry === 'string') {
      const name = entry.trim();
      if (name.length > 0) out.push({ name, status: 'pending', required: true });
      continue;
    }
    if (!entry || typeof entry !== 'object') continue;
    const o = entry as {
      document_name?: unknown;
      name?: unknown;
      status?: unknown;
      required?: unknown;
    };
    const name =
      (typeof o.document_name === 'string' && o.document_name.trim()) ||
      (typeof o.name === 'string' && o.name.trim()) ||
      '';
    if (name.length === 0) continue;
    out.push({
      name,
      status:
        typeof o.status === 'string' && o.status.trim().length > 0 ? o.status.trim() : 'pending',
      required: o.required !== false,
    });
  }
  return out;
}

/** Build the ordered answer rows (question + its current answer) from the input. */
function resolveAnswerRows(input: ExportInput): AnswerRow[] {
  const answers = readQuestionAnswers(input.questionAnswers);
  const nofo = readNofoQuestions(input.nofoParsedQuestions);
  const questions = buildQuestionList(nofo, answers);
  return questions.map((question) => ({
    question,
    answer: answers.get(question.id) ?? { content: '', wordCount: null },
  }));
}

function safeTitle(title: string): string {
  const trimmed = typeof title === 'string' ? title.trim() : '';
  return trimmed.length > 0 ? trimmed : 'Grant application';
}

function bytesToBlob(bytes: ArrayBuffer | Uint8Array, mime: string): Blob {
  return new Blob([bytes instanceof Uint8Array ? bytes.slice() : bytes], { type: mime });
}

/** Compile an `ExportInput` into a `CanonicalDocument` v1 AST with separated `workspaceDiagnostics`. */
export function buildApplicationCanonicalDocument(input: ExportInput): CanonicalDocument {
  return compileGrantApplicationToAst({
    title: safeTitle(input.title),
    questionAnswers: input.questionAnswers,
    nofoParsedQuestions: input.nofoParsedQuestions,
    documentChecklist: input.documentChecklist,
    issuerName: input.issuerName,
    recipientName: input.recipientName,
    preparedDate: input.preparedDate,
    zeroFingerprint: input.zeroFingerprint ?? true,
  });
}

function countWordsLocal(text: string): number {
  const trimmed = text.trim();
  return trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
}

/**
 * Build a spreadsheet workbook: an "Answers" sheet (question, section, answer,
 * word count, answered flag) and a "Required documents" sheet from the
 * checklist. Empty inputs still produce a valid workbook.
 */
export function buildAnswersSpreadsheet(input: ExportInput): Blob {
  const rows = resolveAnswerRows(input);
  const docs = readDocumentChecklist(input.documentChecklist);

  const answersAoa: (string | number)[][] = [
    ['Question', 'Section', 'Answer', 'Word count', 'Answered'],
  ];
  if (rows.length === 0) {
    answersAoa.push(['No answers yet', '', '', 0, 'no']);
  } else {
    for (const row of rows) {
      const wc =
        row.answer.wordCount ?? (row.answer.content ? countWordsLocal(row.answer.content) : 0);
      answersAoa.push([
        row.question.text,
        row.question.section ?? '',
        row.answer.content,
        wc,
        isAnswered(row.answer) ? 'yes' : 'no',
      ]);
    }
  }

  const docsAoa: (string | number)[][] = [['Document', 'Required', 'Status']];
  if (docs.length === 0) {
    docsAoa.push(['No required documents listed', '', '']);
  } else {
    for (const doc of docs) {
      docsAoa.push([doc.name, doc.required ? 'required' : 'optional', doc.status]);
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(answersAoa), 'Answers');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(docsAoa), 'Required documents');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return bytesToBlob(out, EXPORT_MIME.xlsx);
}

function hasStructuredBodyBlocks(blocks: readonly CanonicalBlock[]): boolean {
  return blocks.some((b) => b.kind === 'paragraph' || b.kind === 'accounting_table');
}

function docxParagraphsFromAst(ast: CanonicalDocument): Paragraph[] {
  const paras: Paragraph[] = [
    new Paragraph({ text: ast.meta.title, heading: HeadingLevel.TITLE }),
    new Paragraph({
      children: [
        new TextRun({ text: ast.meta.subtitle ?? 'Grant Application Narrative', italics: true }),
      ],
    }),
  ];

  if (!hasStructuredBodyBlocks(ast.blocks)) {
    paras.push(new Paragraph({ text: 'No answers yet.' }));
    return paras;
  }

  for (const block of ast.blocks) {
    if (block.kind === 'section_heading') {
      const heading =
        block.level === 1
          ? HeadingLevel.HEADING_1
          : block.level === 2
            ? HeadingLevel.HEADING_2
            : HeadingLevel.HEADING_3;
      const prefix = block.numberLabel ? `${block.numberLabel}. ` : '';
      paras.push(
        new Paragraph({
          text: `${prefix}${block.title}`,
          heading,
          keepNext: block.keepWithNext,
        }),
      );
    } else if (block.kind === 'paragraph') {
      paras.push(
        new Paragraph({
          children: block.runs.map(
            (run) =>
              new TextRun({
                text: run.text,
                bold: run.bold,
                italics: run.italic,
              }),
          ),
        }),
      );
    }
  }
  return paras;
}

/**
 * Build a DOCX narrative from the CanonicalDocument AST. Structured answered
 * sections render with clean typography without raw placeholder clutter; empty
 * inputs produce a valid document with the title and an honest "No answers yet." line.
 */
export async function buildNarrativeDocx(input: ExportInput): Promise<Blob> {
  const ast = buildApplicationCanonicalDocument(input);
  const doc = new Document({ sections: [{ children: docxParagraphsFromAst(ast) }] });
  const buffer = await Packer.toBuffer(doc);
  return bytesToBlob(buffer, EXPORT_MIME.docx);
}

function writeWrapped(
  pdf: jsPDF,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineStep = 6,
): number {
  const lines = pdf.splitTextToSize(text, maxWidth) as string[];
  let y = startY;
  const pageHeight = pdf.internal.pageSize.getHeight();
  for (const line of lines) {
    if (y > pageHeight - 18) {
      pdf.addPage();
      y = 20;
    }
    pdf.text(line, x, y);
    y += lineStep;
  }
  return y;
}

/**
 * Build a PDF narrative from the CanonicalDocument AST. Uses clean ink-on-paper
 * typography without raw placeholder clutter when structured sections exist.
 */
export function buildNarrativePdf(input: ExportInput): Blob {
  const ast = buildApplicationCanonicalDocument(input);
  const pdf = new jsPDF('p', 'mm', 'letter');
  const margin = 20;
  const maxWidth = pdf.internal.pageSize.getWidth() - margin * 2;
  let y = 22;

  pdf.setTextColor(20, 17, 11);
  pdf.setFont('times', 'bold');
  pdf.setFontSize(18);
  y = writeWrapped(pdf, ast.meta.title, margin, y, maxWidth, 7.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(92, 91, 85);
  pdf.setFontSize(10);
  y = writeWrapped(
    pdf,
    ast.meta.subtitle ?? 'Grant Application Narrative',
    margin,
    y + 1,
    maxWidth,
    5,
  );
  pdf.setDrawColor(217, 214, 205);
  pdf.setLineWidth(0.3);
  pdf.line(margin, y + 2, margin + maxWidth, y + 2);
  y += 9;

  pdf.setTextColor(20, 17, 11);
  if (!hasStructuredBodyBlocks(ast.blocks)) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    writeWrapped(pdf, 'No answers yet.', margin, y, maxWidth, 6);
  } else {
    for (const block of ast.blocks) {
      if (block.kind === 'section_heading') {
        if (y > pdf.internal.pageSize.getHeight() - 32) {
          pdf.addPage();
          y = 20;
        }
        pdf.setFont('times', 'bold');
        pdf.setFontSize(block.level === 1 ? 14 : 12);
        const prefix = block.numberLabel ? `${block.numberLabel}. ` : '';
        y = writeWrapped(pdf, `${prefix}${block.title}`, margin, y + 2, maxWidth, 6.5);
      } else if (block.kind === 'paragraph') {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(10.5);
        const body = block.runs.map((r) => r.text).join('');
        y = writeWrapped(pdf, body, margin, y, maxWidth, 5.5);
        y += 3;
      }
    }
  }

  const bytes = pdf.output('arraybuffer');
  return bytesToBlob(bytes, EXPORT_MIME.pdf);
}

/** Build a submission package in the requested format. */
export async function buildSubmissionPackage(
  input: ExportInput,
  format: ExportFormat,
): Promise<Blob> {
  if (format === 'xlsx') return buildAnswersSpreadsheet(input);
  if (format === 'pdf') return buildNarrativePdf(input);
  return buildNarrativeDocx(input);
}
