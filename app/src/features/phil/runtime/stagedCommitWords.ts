/** `program_id` -> `program`. Used only for approval copy a person reads. */
export const plainWords = (value: string): string =>
  value
    .replace(/[_-]+/g, ' ')
    .replace(/\bid\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase() || 'detail';
