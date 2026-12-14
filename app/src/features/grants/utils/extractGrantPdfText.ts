/**
 * Browser-side PDF → plain text so `grant-api` parse-rfp-intake receives solicitation copy.
 */

import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as pdfjs from 'pdfjs-dist';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export interface GrantPdfDocument {
  /** Whitespace-normalized full text of every page. */
  text: string;
  /** Page count, so the workspace can report how big the document actually is. */
  pageCount: number;
}

/**
 * Extracts text plus the page count. Prefer this over `extractGrantPdfPlainText`
 * when the caller reports back to the user what it read.
 */
export async function extractGrantPdfDocument(file: File): Promise<GrantPdfDocument> {
  if (!file?.name?.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    throw new Error('Please upload a PDF file.');
  }

  const data = await file.arrayBuffer();
  const pdfDoc = await pdfjs.getDocument({ data }).promise;

  let out = '';
  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const textContent = await page.getTextContent();
    const chunk = textContent.items
      .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    out += `\n${chunk}`;
  }

  const normalized = out.replace(/\s+/g, ' ').trim();
  if (normalized.length < 200) {
    throw new Error(
      'This PDF has very little selectable text — it may be scanned. Export a text PDF or OCR first.',
    );
  }
  return { text: normalized, pageCount: pdfDoc.numPages };
}

export async function extractGrantPdfPlainText(file: File): Promise<string> {
  const { text } = await extractGrantPdfDocument(file);
  return text;
}
