/**
 * Report standards: what prints on every report, letter and statement an
 * organization sends, set once in Settings > Organization > Report standards
 * (T398, 2026-09-15) and read by every exporter.
 *
 * Two sources feed one letterhead. The identity fields (name, logo, EIN,
 * mailing address, phone, website, theme colour) are columns the organization
 * already had on `nonprofits`; the report defaults (who prepares, reviews and
 * signs; which footer lines print; page size) are the `report_standards` jsonb
 * bag the T398 migration added. This module owns that bag's shape: the parser
 * keeps only the keys it knows, so a row can never carry a claim the client did
 * not write, and every reader gets a complete object with defaults filled in.
 *
 * Pure. No React, no network, no DOM, so a PDF builder, a Word builder and the
 * Settings preview all derive the same letterhead from the same record.
 */

export type PageSize = 'letter' | 'a4';

/**
 * The paper's own palette. A report is the organization's printed document,
 * not a workspace surface: it is white in both scenes, its ink is the same
 * ink `documentTheme` prints with, and the one hue on it is the
 * organization's accent. Declared here, once, so the Settings preview and
 * every exporter draw the same sheet, and so no workspace file carries a
 * colour literal the scene cannot follow (the design gate's rule).
 */
export const DOCUMENT_PAPER = Object.freeze({
  ground: '#ffffff',
  ink: '#14110b',
  caption: '#5c5b55',
  rule: '#d9d6cd',
  neutralRule: '#d9d6cd',
  edge: '#b8b5ae',
  ghost: '#ecebe4',
  /** The DRAFT mark and other warnings printed on the sheet. */
  warning: '#9b5f00',
  /** Mind Light's own gold, used only when an organization has no accent on legacy surfaces. */
  fallbackAccent: '#8b6c2f',
});

/** Mind Light platform gold accents that must never leak onto zero-fingerprint org exports. */
export const MINDLIGHT_PLATFORM_GOLD_HEXES: readonly string[] = Object.freeze([
  '#8b6c2f',
  '#9a7420',
]);

export interface ReportPerson {
  name: string;
  title: string;
}

export interface ReportFooter {
  /** "Unaudited management report" on board and internal reports. */
  unaudited: boolean;
  /** Derived figures print with the word "estimate" beside them. */
  estimatesLabeled: boolean;
  /**
   * The Section 501(c)(3) line on donor-facing documents. Chosen here, but it
   * only ever prints when an EIN is on file: see `letterheadFrom`. Same floor
   * the donation receipt has enforced since 2026-08-18.
   */
  taxExemptLine: boolean;
  /** Page numbers and the organization name on every page. */
  pageNumbers: boolean;
  /** "DRAFT" on every page until a reviewer marks the version reviewed. */
  draftWatermark: boolean;
}

export interface ReportStandards {
  /** Overrides the organization name on documents when the IRS letter names something longer. */
  legalName: string;
  preparer: ReportPerson;
  reviewer: ReportPerson;
  signer: ReportPerson;
  pageSize: PageSize;
  footer: ReportFooter;
}

const EMPTY_PERSON: ReportPerson = { name: '', title: '' };

export const DEFAULT_REPORT_STANDARDS: ReportStandards = {
  legalName: '',
  preparer: { ...EMPTY_PERSON },
  reviewer: { ...EMPTY_PERSON },
  signer: { ...EMPTY_PERSON },
  pageSize: 'letter',
  footer: {
    unaudited: true,
    estimatesLabeled: true,
    taxExemptLine: true,
    pageNumbers: true,
    draftWatermark: true,
  },
};

const PAGE_SIZES: readonly PageSize[] = ['letter', 'a4'];

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function person(value: unknown): ReportPerson {
  const row = record(value);
  return { name: text(row?.name), title: text(row?.title) };
}

/**
 * Read the `report_standards` bag. Unknown keys are dropped, missing keys take
 * the default, wrong types take the default. Never throws: a corrupt row reads
 * as the defaults rather than as a blank letterhead.
 */
export function parseReportStandards(value: unknown): ReportStandards {
  const row = record(value);
  if (!row) return { ...DEFAULT_REPORT_STANDARDS };
  const footer = record(row.footer);
  const pageSize = text(row.pageSize).toLowerCase();
  return {
    legalName: text(row.legalName),
    preparer: person(row.preparer),
    reviewer: person(row.reviewer),
    signer: person(row.signer),
    pageSize: PAGE_SIZES.includes(pageSize as PageSize)
      ? (pageSize as PageSize)
      : DEFAULT_REPORT_STANDARDS.pageSize,
    footer: {
      unaudited: flag(footer?.unaudited, DEFAULT_REPORT_STANDARDS.footer.unaudited),
      estimatesLabeled: flag(
        footer?.estimatesLabeled,
        DEFAULT_REPORT_STANDARDS.footer.estimatesLabeled,
      ),
      taxExemptLine: flag(footer?.taxExemptLine, DEFAULT_REPORT_STANDARDS.footer.taxExemptLine),
      pageNumbers: flag(footer?.pageNumbers, DEFAULT_REPORT_STANDARDS.footer.pageNumbers),
      draftWatermark: flag(footer?.draftWatermark, DEFAULT_REPORT_STANDARDS.footer.draftWatermark),
    },
  };
}

/** The organization columns a letterhead reads. All optional: a thin record still renders. */
export interface LetterheadSource {
  name?: unknown;
  ein?: unknown;
  mailing_address?: unknown;
  city?: unknown;
  state?: unknown;
  postal_code?: unknown;
  phone?: unknown;
  contact_phone?: unknown;
  website_url?: unknown;
  logo_url?: unknown;
  theme_color?: unknown;
  report_standards?: unknown;
}

export interface Letterhead {
  /** The name that prints: the legal name when set, else the organization name. */
  displayName: string;
  orgName: string;
  /** "412 River Road, Suite 2, Riverbend, CO 80401", or null when nothing is on file. */
  addressLine: string | null;
  ein: string | null;
  phone: string | null;
  website: string | null;
  logoUrl: string | null;
  /** The raw theme_color value; exporters resolve it through their own brand helpers. */
  themeColor: string | null;
  standards: ReportStandards;
  /**
   * The Section 501(c)(3) sentence, or null. Null whenever the EIN is missing,
   * whatever the toggle says: an EIN is the floor for speaking about tax status.
   */
  taxExemptLine: string | null;
  /** The footer sentences that print, in order, given the toggles and the EIN. */
  footerLines: string[];
}

function present(value: unknown): string | null {
  const s = text(value);
  return s ? s : null;
}

/** "line, city, ST zip" from whichever parts exist; null when none do. */
export function formatAddressLine(source: LetterheadSource): string | null {
  const street = present(source.mailing_address);
  const city = present(source.city);
  const state = present(source.state);
  const zip = present(source.postal_code);
  const stateZip = [state, zip].filter(Boolean).join(' ');
  const locality = [city, stateZip || null].filter(Boolean).join(', ');
  const line = [street, locality || null].filter(Boolean).join(', ');
  return line || null;
}

/**
 * Derive the letterhead for one organization. The one rule with teeth: the
 * tax-exempt sentence is null without an EIN, however the toggle is set.
 */
export function letterheadFrom(source: LetterheadSource | null | undefined): Letterhead {
  const src = source ?? {};
  const standards = parseReportStandards(src.report_standards);
  const orgName = text(src.name) || 'Organization';
  const displayName = standards.legalName || orgName;
  const ein = present(src.ein);
  const taxExemptLine =
    standards.footer.taxExemptLine && ein
      ? `${displayName} is recognized as a tax-exempt organization under Section 501(c)(3) of the Internal Revenue Code. EIN ${ein}.`
      : null;
  const footerLines: string[] = [];
  if (standards.footer.unaudited) footerLines.push('Unaudited management report.');
  if (standards.footer.estimatesLabeled)
    footerLines.push('Figures marked "estimate" are derived, not taken from a ledger.');
  if (taxExemptLine) footerLines.push(taxExemptLine);
  return {
    displayName,
    orgName,
    addressLine: formatAddressLine(src),
    ein,
    phone: present(src.phone) ?? present(src.contact_phone),
    website: present(src.website_url),
    logoUrl: present(src.logo_url),
    themeColor: present(src.theme_color),
    standards,
    taxExemptLine,
    footerLines,
  };
}

/** True for `#rgb` or `#rrggbb`, with or without the hash. */
export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
}

/** Normalize `#rgb` or `#rrggbb` (with or without `#`) to lowercase `#rrggbb`, or null. */
export function normalizeHexColor(value: unknown): string | null {
  if (!isHexColor(value)) return null;
  const raw = value.trim().replace(/^#/, '').toLowerCase();
  if (raw.length === 3) {
    return `#${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`;
  }
  return `#${raw}`;
}

/** True when a colour matches Mind Light's platform gold tokens. */
export function isMindLightPlatformGold(value: unknown): boolean {
  const normalized = normalizeHexColor(value);
  return normalized !== null && MINDLIGHT_PLATFORM_GOLD_HEXES.includes(normalized);
}

export interface ZeroFingerprintMetadataOptions {
  letterhead?: Pick<Letterhead, 'displayName' | 'orgName' | 'standards'> | null;
  orgName?: string | null;
  legalName?: string | null;
  /** Defaults to true so external funder submissions carry only the nonprofit's identity. */
  zeroFingerprint?: boolean;
  /** Explicit opt-in for audit packets and tax receipts that require a SHA-256 verification seal. */
  includeVerificationSeal?: boolean;
  revisionVersion?: number | null;
}

export interface DocumentExportMetadata {
  author: string;
  creator: string;
  producer: string;
  showRevisionLabel: boolean;
  revisionLabel: string | null;
  showVerificationSeal: boolean;
}

/**
 * Resolve PDF/DOCX document identity and footer flags. When `zeroFingerprint`
 * is true (the default), `Author` is the nonprofit's legal or display name,
 * `Creator` and `Producer` are empty strings, and `Revision N` / SHA-256 seal
 * footers are omitted unless `includeVerificationSeal` is explicitly requested.
 */
export function resolveZeroFingerprintMetadata(
  opts: ZeroFingerprintMetadataOptions = {},
): DocumentExportMetadata {
  const zeroFingerprint = opts.zeroFingerprint ?? true;
  const author =
    text(opts.legalName) ||
    text(opts.letterhead?.standards.legalName) ||
    text(opts.letterhead?.displayName) ||
    text(opts.orgName) ||
    text(opts.letterhead?.orgName) ||
    'Organization';
  const hasRevision =
    typeof opts.revisionVersion === 'number' && Number.isFinite(opts.revisionVersion);
  const showRevisionLabel = !zeroFingerprint && hasRevision;
  const showVerificationSeal = zeroFingerprint
    ? Boolean(opts.includeVerificationSeal)
    : (opts.includeVerificationSeal ?? true);

  return {
    author,
    creator: zeroFingerprint ? '' : 'Mind Light',
    producer: zeroFingerprint ? '' : 'Mind Light',
    showRevisionLabel,
    revisionLabel: showRevisionLabel ? `Revision ${opts.revisionVersion}` : null,
    showVerificationSeal,
  };
}

/** "Prepared by · A. Rivera, Finance Manager", or null when nobody is named. */
export function signatureLine(label: string, who: ReportPerson): string | null {
  const name = who.name.trim();
  if (!name) return null;
  const title = who.title.trim();
  return `${label} · ${title ? `${name}, ${title}` : name}`;
}
