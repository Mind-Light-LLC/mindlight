import { DISCIPLINE_FOLDERS, DISCIPLINE_LABEL, type Discipline } from '@lib/disciplines';
import type { IngestSummary } from '@api';

/**
 * Every sentence the ingest card says, in one place, so the honesty rules are
 * readable as rules rather than scattered through JSX.
 *
 * The governing rule: the card never claims more than the pipeline did. If no
 * tier could read the bytes it says so in those words, because the alternative
 * is a user who believes Phil can answer from a document Phil never saw. If the
 * filing is a revision of what they chose, it says that too, rather than letting
 * the file appear to have moved on its own.
 *
 * No em dashes (user-facing copy).
 */

export function destinationLabel(
  discipline: Discipline | null,
  folder: string | null,
): string | null {
  if (!discipline) return null;
  const label = DISCIPLINE_LABEL[discipline];
  const folderLabel = folder
    ? (DISCIPLINE_FOLDERS[discipline].find((f) => f.id === folder)?.label ?? null)
    : null;
  return folderLabel ? `${label} / ${folderLabel}` : label;
}

/** Did any tier genuinely read this document? */
export function wasRead(summary: IngestSummary): boolean {
  return summary.tier !== 'none';
}

/**
 * The one line that always appears, naming what actually happened to the bytes.
 * This is the load-bearing sentence of the whole card.
 */
export function provenanceLine(summary: IngestSummary): string {
  switch (summary.tier) {
    case 'text':
      return 'Read as text.';
    case 'ooxml':
      return 'Read from the document body.';
    case 'pdf_textlayer':
      return "Read from the PDF's text layer.";
    case 'model_vision':
      return 'Read by looking at the pages.';
    default:
      return 'We could not read this one, so Phil knows it exists but cannot answer from inside it.';
  }
}

/** The headline, which is a question when a name is being proposed. */
export function headline(summary: IngestSummary): string {
  if (!wasRead(summary)) return 'Saved, but not readable';
  return summary.title ? 'Here is what we found' : 'Saved and read';
}

/** How the proposed name relates to what is on the file right now. */
export function renameLine(summary: IngestSummary): string | null {
  if (!summary.title || !summary.previousTitle) return null;
  if (summary.title === summary.previousTitle) return null;
  return `Currently saved as ${summary.previousTitle}`;
}

/** Whether we are proposing a filing at all, and how confident we are. */
export function filingLine(summary: IngestSummary): string | null {
  const destination = destinationLabel(summary.discipline, summary.folder);
  if (!destination) {
    return wasRead(summary)
      ? 'Nothing in it pointed clearly to one area, so it stays Unfiled.'
      : null;
  }
  return `Looks like ${destination}`;
}
