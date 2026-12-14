import { describe, it, expect } from 'vitest';
import { validateCanonicalDocument } from '@lib/documentAst';
import {
  buildAnswersSpreadsheet,
  buildApplicationCanonicalDocument,
  buildNarrativeDocx,
  buildNarrativePdf,
  buildSubmissionPackage,
  readDocumentChecklist,
  type ExportInput,
} from './exportPipeline';

/**
 * The export builders must produce valid, non-empty output for populated, empty,
 * and malformed inputs, and never throw.
 */

const populated: ExportInput = {
  title: 'Ford Foundation',
  questionAnswers: {
    need: { content: 'Our community faces a documented gap.', word_count: 6 },
    budget: 'Indirect costs are recovered at our negotiated rate.',
    empty: { content: '' },
  },
  nofoParsedQuestions: [
    { id: 'need', text: 'Statement of need', section: 'Narrative' },
    { id: 'budget', text: 'Budget narrative' },
  ],
  documentChecklist: [
    { document_name: 'IRS letter', status: 'pending', required: true },
    { document_name: 'Board list', status: 'complete', required: true },
  ],
};

const empty: ExportInput = { title: '', questionAnswers: null };

const malformed: ExportInput = {
  title: 'Broken',
  questionAnswers: 42,
  nofoParsedQuestions: 'not an array',
  documentChecklist: { not: 'an array' },
};

async function expectValidBlob(blob: Blob, mimeFragment: string): Promise<void> {
  expect(blob).toBeInstanceOf(Blob);
  expect(blob.size).toBeGreaterThan(0);
  expect(blob.type).toContain(mimeFragment);
}

describe('readDocumentChecklist', () => {
  it('normalizes a populated checklist', () => {
    const docs = readDocumentChecklist(populated.documentChecklist);
    expect(docs).toHaveLength(2);
    expect(docs[0]).toMatchObject({ name: 'IRS letter', status: 'pending', required: true });
  });

  it('tolerates a malformed or missing checklist', () => {
    expect(readDocumentChecklist(undefined)).toEqual([]);
    expect(readDocumentChecklist({ not: 'an array' })).toEqual([]);
    expect(readDocumentChecklist(null)).toEqual([]);
  });

  it('accepts string entries', () => {
    const docs = readDocumentChecklist(['Logo', 'Budget sheet']);
    expect(docs).toHaveLength(2);
    expect(docs[0].name).toBe('Logo');
  });
});

describe('buildApplicationCanonicalDocument', () => {
  it('compiles populated input into CanonicalDocument v1 and isolates unanswered/pending items in workspaceDiagnostics', () => {
    const ast = buildApplicationCanonicalDocument({
      ...populated,
      preparedDate: '2026-10-12',
    });
    expect(ast.schemaVersion).toBe(1);
    expect(ast.meta.zeroFingerprint).toBe(true);
    expect(validateCanonicalDocument(ast).ok).toBe(true);
    expect(ast.workspaceDiagnostics.unrecordedFields).toContain('empty');
    expect(ast.workspaceDiagnostics.blockedLabels).toEqual(['IRS letter']);

    const paragraphText = ast.blocks
      .filter((b) => b.kind === 'paragraph')
      .flatMap((b) => b.runs.map((r) => r.text))
      .join(' ');
    expect(paragraphText).toContain('Our community faces a documented gap.');
    expect(paragraphText).not.toContain('Not answered yet.');
  });
});

describe('buildAnswersSpreadsheet', () => {
  it('builds a valid workbook from populated input', () => {
    return expectValidBlob(buildAnswersSpreadsheet(populated), 'spreadsheet');
  });
  it('builds a valid "no answers yet" workbook from empty input', () => {
    return expectValidBlob(buildAnswersSpreadsheet(empty), 'spreadsheet');
  });
  it('tolerates malformed input without throwing', () => {
    expect(() => buildAnswersSpreadsheet(malformed)).not.toThrow();
    return expectValidBlob(buildAnswersSpreadsheet(malformed), 'spreadsheet');
  });
});

describe('buildNarrativeDocx', () => {
  it('builds a valid DOCX from populated input', async () => {
    await expectValidBlob(await buildNarrativeDocx(populated), 'wordprocessing');
  });
  it('builds a valid DOCX from empty input', async () => {
    await expectValidBlob(await buildNarrativeDocx(empty), 'wordprocessing');
  });
  it('tolerates malformed input', async () => {
    await expectValidBlob(await buildNarrativeDocx(malformed), 'wordprocessing');
  });
});

describe('buildNarrativePdf', () => {
  it('builds a valid PDF from populated input', () => {
    return expectValidBlob(buildNarrativePdf(populated), 'pdf');
  });
  it('builds a valid PDF from empty input', () => {
    return expectValidBlob(buildNarrativePdf(empty), 'pdf');
  });
  it('tolerates malformed input', () => {
    expect(() => buildNarrativePdf(malformed)).not.toThrow();
    return expectValidBlob(buildNarrativePdf(malformed), 'pdf');
  });
});

describe('buildSubmissionPackage', () => {
  it('builds each format', async () => {
    await expectValidBlob(await buildSubmissionPackage(populated, 'xlsx'), 'spreadsheet');
    await expectValidBlob(await buildSubmissionPackage(populated, 'docx'), 'wordprocessing');
    await expectValidBlob(await buildSubmissionPackage(populated, 'pdf'), 'pdf');
  });
  it('builds a valid package from empty input', async () => {
    await expectValidBlob(await buildSubmissionPackage(empty, 'pdf'), 'pdf');
  });
});
