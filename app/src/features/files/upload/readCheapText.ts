/**
 * Text we can read from a file without asking anyone for anything.
 *
 * "Cheap" is the whole contract: no parsing library, no network, no worker, no
 * model. That means text-shaped files only (txt, md, csv, json and friends), a
 * size ceiling, and a character ceiling, so a 20MB CSV cannot stall the upload
 * dialog. A PDF or a .docx returns null, and the classifier then works from the
 * file name alone, which is the honest outcome rather than a fabricated one.
 *
 * Fails soft by design: any read error returns null, and an unclassified file
 * simply lands in Unfiled.
 */

/** Beyond this we do not even open the file: the name is signal enough. */
export const MAX_TEXT_SCAN_BYTES = 512 * 1024;

/** We read the head of the document; a filing signal is not hiding on page 40. */
export const MAX_TEXT_SCAN_CHARS = 4000;

const TEXT_MIME_PREFIXES = ['text/'];
const TEXT_MIME_EXACT = new Set([
  'application/json',
  'application/csv',
  'application/xml',
  'application/x-ndjson',
]);
const TEXT_EXTENSIONS = new Set(['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'log', 'rtf']);

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
}

/** Is this file one we can read as text without a parser? */
export function isCheaplyReadable(file: { name: string; type: string; size: number }): boolean {
  if (file.size > MAX_TEXT_SCAN_BYTES) return false;
  const mime = (file.type || '').toLowerCase();
  if (TEXT_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix))) return true;
  if (TEXT_MIME_EXACT.has(mime)) return true;
  return TEXT_EXTENSIONS.has(extensionOf(file.name));
}

/**
 * The head of a text-shaped file, or null when the file is not text-shaped, is
 * too large, or could not be read. Never throws.
 */
export async function readCheapText(file: File): Promise<string | null> {
  if (!isCheaplyReadable(file)) return null;
  try {
    const slice = typeof file.slice === 'function' ? file.slice(0, MAX_TEXT_SCAN_BYTES) : file;
    const text = await slice.text();
    return typeof text === 'string' ? text.slice(0, MAX_TEXT_SCAN_CHARS) : null;
  } catch {
    return null;
  }
}
