import {
  DEFAULT_CANONICAL_DOCX_STYLE_PROFILE,
  type CanonicalDocxDocument,
  type CanonicalDocxStyleOverrides,
  type CanonicalDocxStyleProfile,
} from './types';

export function resolveCanonicalDocxStyleProfile(
  doc: CanonicalDocxDocument,
  override?: Partial<CanonicalDocxStyleProfile> | CanonicalDocxStyleOverrides,
): CanonicalDocxStyleProfile {
  const base = DEFAULT_CANONICAL_DOCX_STYLE_PROFILE;
  const zeroFingerprint = override?.zeroFingerprint ?? doc.meta.zeroFingerprint;
  const resolvedAccent =
    override?.palette && 'accentHex' in override.palette
      ? (override.palette.accentHex ?? null)
      : (doc.issuer.accentHex ?? base.palette.accentHex);

  return {
    pageSize: override?.pageSize ?? base.pageSize,
    marginsPt: {
      top: override?.marginsPt?.top ?? base.marginsPt.top,
      right: override?.marginsPt?.right ?? base.marginsPt.right,
      bottom: override?.marginsPt?.bottom ?? base.marginsPt.bottom,
      left: override?.marginsPt?.left ?? base.marginsPt.left,
    },
    typography: {
      headingFamily: override?.typography?.headingFamily ?? base.typography.headingFamily,
      bodyFamily: override?.typography?.bodyFamily ?? base.typography.bodyFamily,
      monoFamily: override?.typography?.monoFamily ?? base.typography.monoFamily,
      baseSizePt: override?.typography?.baseSizePt ?? base.typography.baseSizePt,
      lineHeight: override?.typography?.lineHeight ?? base.typography.lineHeight,
      paragraphSpacingPt:
        override?.typography?.paragraphSpacingPt ?? base.typography.paragraphSpacingPt,
      headingScale: override?.typography?.headingScale
        ? [
            override.typography.headingScale[0],
            override.typography.headingScale[1],
            override.typography.headingScale[2],
          ]
        : [...base.typography.headingScale],
    },
    letterheadLayout: {
      logoAlignment:
        override?.letterheadLayout?.logoAlignment ?? base.letterheadLayout.logoAlignment,
      logoMaxWidthPt:
        override?.letterheadLayout?.logoMaxWidthPt ?? base.letterheadLayout.logoMaxWidthPt,
      logoMaxHeightPt:
        override?.letterheadLayout?.logoMaxHeightPt ?? base.letterheadLayout.logoMaxHeightPt,
      showFirstPageRule:
        override?.letterheadLayout?.showFirstPageRule ?? base.letterheadLayout.showFirstPageRule,
      runningHeaderOnSubsequentPages:
        override?.letterheadLayout?.runningHeaderOnSubsequentPages ??
        base.letterheadLayout.runningHeaderOnSubsequentPages,
      pageNumberStyle:
        override?.letterheadLayout?.pageNumberStyle ?? base.letterheadLayout.pageNumberStyle,
    },
    palette: {
      paperHex: override?.palette?.paperHex ?? base.palette.paperHex,
      inkHex: override?.palette?.inkHex ?? base.palette.inkHex,
      mutedInkHex: override?.palette?.mutedInkHex ?? base.palette.mutedInkHex,
      ruleHex: override?.palette?.ruleHex ?? base.palette.ruleHex,
      accentHex: resolvedAccent,
    },
    tableStyle: override?.tableStyle ?? base.tableStyle,
    zeroFingerprint,
  };
}
