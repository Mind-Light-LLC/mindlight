import type { ReportFontSet, ReportFontStyle, UnsupportedTextReason } from './types';

export class UnsupportedReportTextError extends Error {
  constructor(
    readonly position: number,
    readonly codePoint: number,
    readonly style: ReportFontStyle,
    readonly reason: UnsupportedTextReason,
  ) {
    super(
      `Report text contains unsupported ${reason} content at character ${position + 1} (U+${codePoint.toString(16).toUpperCase()}). Edit this text before exporting.`,
    );
    this.name = 'UnsupportedReportTextError';
  }
}
function reasonFor(character: string, code: number): UnsupportedTextReason | null {
  if (code > 0xffff) return 'supplementary';
  if (/\p{Mark}/u.test(character)) return 'combining';
  if (
    /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(character) ||
    /\p{Script=Hebrew}|\p{Script=Arabic}|\p{Script=Syriac}/u.test(character)
  )
    return 'rtl';
  if (/\p{Default_Ignorable_Code_Point}/u.test(character)) return 'shaping';
  if (code >= 0xe000 && code <= 0xf8ff) return 'unmapped';
  if (!/\p{Script=Latin}|\p{Script=Greek}|\p{Script=Cyrillic}|\p{Script=Common}/u.test(character))
    return 'shaping';
  if (code < 32 || (code >= 0x7f && code <= 0x9f)) return 'unmapped';
  return null;
}
export function assertReportTextSupported(
  text: string,
  fonts: ReportFontSet,
  style: ReportFontStyle,
): void {
  let position = 0;
  for (const character of text) {
    const codePoint = character.codePointAt(0)!;
    if (character !== '\n' && character !== '\r' && character !== '\t') {
      const reason =
        reasonFor(character, codePoint) ?? (fonts.faces[style].cmap[codePoint] ? null : 'unmapped');
      if (reason) throw new UnsupportedReportTextError(position, codePoint, style, reason);
    }
    position += character.length;
  }
}
