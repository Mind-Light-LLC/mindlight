/**
 * Volunteer import asks for `spreadsheets` (plural). The Drive query only
 * treated the singular `spreadsheet` as a sheets-only list, so the plural
 * request fell through to "sheets or forms".
 */

export type GoogleListFileType = 'spreadsheet' | 'form' | 'document' | '';

export function normalizeGoogleListFileType(raw: unknown): GoogleListFileType {
  if (raw === 'spreadsheet' || raw === 'spreadsheets') return 'spreadsheet';
  if (raw === 'form' || raw === 'forms') return 'form';
  if (raw === 'document' || raw === 'documents' || raw === 'doc' || raw === 'docs') {
    return 'document';
  }
  return '';
}
