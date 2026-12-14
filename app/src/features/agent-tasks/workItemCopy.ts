/**
 * Last-mile copy for a work-item sheet. Stored descriptions can still carry
 * `key=uuid` from older rows. The sheet drops those lines and id-shaped fields
 * before anything is painted.
 */

const NOT_SPECIFIED = /not specified by the staged action/i;
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const SNAKE_ID = /\b[A-Za-z][A-Za-z0-9]*_id\b/g;
const CAMEL_ID = /\b[a-z]+(?:[A-Z][A-Za-z0-9]*)*Id\b/g;
const PROGRAM_ID_LABEL = /\bProgram id\b/gi;

function hasIdLeak(line: string): boolean {
  return (
    /_id\b/.test(line) ||
    /\b[a-z]+(?:[A-Z][A-Za-z0-9]*)*Id\b/.test(line) ||
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(line)
  );
}

function scrubLine(line: string): string {
  return line
    .replace(UUID_RE, '')
    .replace(SNAKE_ID, '')
    .replace(CAMEL_ID, '')
    .replace(PROGRAM_ID_LABEL, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[:\s,.-]+|[:\s,.-]+$/g, '')
    .trim();
}

/** Description text safe to show on the approval sheet. */
export function visibleWorkItemDescription(description: string): string {
  return description
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !NOT_SPECIFIED.test(line))
    .filter((line) => !(/^Record:/i.test(line) && (line.includes('=') || hasIdLeak(line))))
    .map(scrubLine)
    .filter((line) => line.length > 0 && !/^Record:?$/i.test(line))
    .join('\n');
}
