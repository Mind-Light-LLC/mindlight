/**
 * The evidence table the upload classifier reads.
 *
 * Deliberately a WEIGHTED LIST, not a tree. One term may score several
 * disciplines at once, which is the whole point: the org told us on the call
 * that donors reads as a subcategory of development while donation data also
 * has to reach finance. A tree forces one parent and makes that impossible to
 * express later; a weighted list makes it a number change. So "donation" scores
 * donors highest AND finances meaningfully, and the ranked score map is part of
 * the classifier's public result rather than being thrown away after the winner
 * is picked.
 *
 * Weights are evidence strength in 0..1, combined by probabilistic OR in
 * `classifyUpload`, so two soft hits are stronger than one and nothing can ever
 * exceed 1. A term that names a specific folder carries that folder; a term
 * that only narrows the discipline leaves it null.
 *
 * Pure data. No I/O, no React, no `any`.
 */

import type { Discipline } from '@lib/disciplines';

export interface LexiconHit {
  discipline: Discipline;
  /** The folder this term implies within that discipline, when it implies one. */
  folder: string | null;
  /** Evidence strength, 0..1. */
  weight: number;
}

export interface LexiconTerm {
  /** Matched as whole words against the normalized text (lowercase, spaced). */
  term: string;
  hits: readonly LexiconHit[];
}

/**
 * Terms are matched longest-first, and a longer phrase suppresses the shorter
 * terms it contains, so "grant proposal" does not also count "grant" twice.
 */
export const UPLOAD_LEXICON: readonly LexiconTerm[] = [
  // ── Development: grants and institutional fundraising ────────────────
  {
    term: 'grant proposal',
    hits: [{ discipline: 'development', folder: 'grant-proposals', weight: 0.85 }],
  },
  {
    term: 'grant application',
    hits: [{ discipline: 'development', folder: 'grant-proposals', weight: 0.85 }],
  },
  {
    term: 'grant report',
    hits: [{ discipline: 'development', folder: 'grant-reports', weight: 0.85 }],
  },
  { term: 'loi', hits: [{ discipline: 'development', folder: 'grant-proposals', weight: 0.5 }] },
  {
    term: 'letter of inquiry',
    hits: [{ discipline: 'development', folder: 'grant-proposals', weight: 0.8 }],
  },
  { term: 'nofo', hits: [{ discipline: 'development', folder: 'grant-proposals', weight: 0.8 }] },
  { term: 'rfp', hits: [{ discipline: 'development', folder: 'grant-proposals', weight: 0.7 }] },
  { term: 'foundation', hits: [{ discipline: 'development', folder: null, weight: 0.4 }] },
  { term: 'funder', hits: [{ discipline: 'development', folder: null, weight: 0.5 }] },
  { term: 'grant', hits: [{ discipline: 'development', folder: null, weight: 0.45 }] },
  { term: 'proposal', hits: [{ discipline: 'development', folder: null, weight: 0.35 }] },
  {
    term: 'mou',
    hits: [{ discipline: 'development', folder: 'partnerships', weight: 0.6 }],
  },
  {
    term: 'partnership',
    hits: [{ discipline: 'development', folder: 'partnerships', weight: 0.55 }],
  },
  {
    term: 'newsletter',
    hits: [{ discipline: 'development', folder: 'marketing-materials', weight: 0.65 }],
  },
  {
    term: 'one pager',
    hits: [{ discipline: 'development', folder: 'marketing-materials', weight: 0.6 }],
  },
  {
    term: 'brochure',
    hits: [{ discipline: 'development', folder: 'marketing-materials', weight: 0.7 }],
  },
  {
    term: 'press release',
    hits: [{ discipline: 'development', folder: 'marketing-materials', weight: 0.7 }],
  },
  {
    term: 'campaign',
    hits: [{ discipline: 'development', folder: 'campaigns', weight: 0.5 }],
  },
  {
    term: 'appeal',
    hits: [
      { discipline: 'development', folder: 'campaigns', weight: 0.4 },
      { discipline: 'donors', folder: null, weight: 0.3 },
    ],
  },

  // ── Donors: the individual giving relationship ───────────────────────
  // These are the cross-cutting ones. Donation records are donor records
  // first and money second, but they are money, so finances scores too.
  {
    // A tax receipt for a gift is the donor relationship's document, filed
    // under acknowledgements, while still scoring finances. This one entry is
    // the whole argument for a weighted list over a tree.
    term: 'donation receipt',
    hits: [
      { discipline: 'donors', folder: 'acknowledgements', weight: 0.85 },
      { discipline: 'finances', folder: 'reports', weight: 0.3 },
    ],
  },
  {
    term: 'donation',
    hits: [
      { discipline: 'donors', folder: null, weight: 0.65 },
      { discipline: 'finances', folder: 'reports', weight: 0.3 },
    ],
  },
  {
    // Names the drawer, not the shelf: a bare "donor" says donors, it does not
    // say which folder, so a more specific term in the same name gets to.
    term: 'donor',
    hits: [
      { discipline: 'donors', folder: null, weight: 0.7 },
      { discipline: 'finances', folder: 'reports', weight: 0.15 },
    ],
  },
  {
    term: 'donor relation',
    hits: [{ discipline: 'donors', folder: 'donor-relations', weight: 0.8 }],
  },
  {
    term: 'thank you',
    hits: [{ discipline: 'donors', folder: 'acknowledgements', weight: 0.55 }],
  },
  {
    term: 'acknowledgement',
    hits: [{ discipline: 'donors', folder: 'acknowledgements', weight: 0.65 }],
  },
  {
    term: 'major gift',
    hits: [{ discipline: 'donors', folder: 'major-gifts', weight: 0.85 }],
  },
  { term: 'pledge', hits: [{ discipline: 'donors', folder: null, weight: 0.5 }] },
  { term: 'bequest', hits: [{ discipline: 'donors', folder: 'major-gifts', weight: 0.7 }] },
  { term: 'stewardship', hits: [{ discipline: 'donors', folder: 'donor-relations', weight: 0.6 }] },

  // ── Events ───────────────────────────────────────────────────────────
  { term: 'run of show', hits: [{ discipline: 'events', folder: 'run-of-show', weight: 0.9 }] },
  { term: 'gala', hits: [{ discipline: 'events', folder: null, weight: 0.75 }] },
  { term: 'invitation', hits: [{ discipline: 'events', folder: 'invitations', weight: 0.6 }] },
  { term: 'rsvp', hits: [{ discipline: 'events', folder: 'ticketing', weight: 0.7 }] },
  { term: 'ticketing', hits: [{ discipline: 'events', folder: 'ticketing', weight: 0.8 }] },
  { term: 'guest list', hits: [{ discipline: 'events', folder: 'ticketing', weight: 0.75 }] },
  { term: 'seating chart', hits: [{ discipline: 'events', folder: 'run-of-show', weight: 0.8 }] },
  { term: 'venue', hits: [{ discipline: 'events', folder: 'vendors', weight: 0.6 }] },
  { term: 'caterer', hits: [{ discipline: 'events', folder: 'vendors', weight: 0.7 }] },
  { term: 'auction', hits: [{ discipline: 'events', folder: null, weight: 0.6 }] },
  { term: 'fundraiser', hits: [{ discipline: 'events', folder: null, weight: 0.5 }] },
  { term: 'ticket', hits: [{ discipline: 'events', folder: 'ticketing', weight: 0.6 }] },
  { term: 'event', hits: [{ discipline: 'events', folder: null, weight: 0.5 }] },

  // ── Finances ─────────────────────────────────────────────────────────
  { term: 'budget', hits: [{ discipline: 'finances', folder: 'budgets', weight: 0.8 }] },
  { term: 'invoice', hits: [{ discipline: 'finances', folder: 'reports', weight: 0.75 }] },
  { term: 'receipt', hits: [{ discipline: 'finances', folder: 'reports', weight: 0.5 }] },
  { term: 'payroll', hits: [{ discipline: 'finances', folder: 'reports', weight: 0.8 }] },
  { term: 'audit', hits: [{ discipline: 'finances', folder: 'reports', weight: 0.7 }] },
  { term: '990', hits: [{ discipline: 'finances', folder: 'reports', weight: 0.85 }] },
  { term: 'w9', hits: [{ discipline: 'finances', folder: 'reports', weight: 0.8 }] },
  { term: 'w 9', hits: [{ discipline: 'finances', folder: 'reports', weight: 0.8 }] },
  { term: 'irs', hits: [{ discipline: 'finances', folder: 'reports', weight: 0.6 }] },
  { term: 'profit and loss', hits: [{ discipline: 'finances', folder: 'reports', weight: 0.9 }] },
  { term: 'balance sheet', hits: [{ discipline: 'finances', folder: 'reports', weight: 0.9 }] },
  { term: 'expense', hits: [{ discipline: 'finances', folder: 'reports', weight: 0.6 }] },
  { term: 'bank statement', hits: [{ discipline: 'finances', folder: 'reports', weight: 0.85 }] },
  { term: 'reimbursement', hits: [{ discipline: 'finances', folder: 'reports', weight: 0.7 }] },

  // ── Programs: delivery and impact ────────────────────────────────────
  { term: 'theory of change', hits: [{ discipline: 'programs', folder: 'strategy', weight: 0.9 }] },
  { term: 'logic model', hits: [{ discipline: 'programs', folder: 'strategy', weight: 0.8 }] },
  { term: 'impact report', hits: [{ discipline: 'programs', folder: 'impact', weight: 0.85 }] },
  { term: 'curriculum', hits: [{ discipline: 'programs', folder: 'delivery', weight: 0.7 }] },
  { term: 'syllabus', hits: [{ discipline: 'programs', folder: 'delivery', weight: 0.7 }] },
  {
    term: 'beneficiary',
    hits: [{ discipline: 'programs', folder: 'beneficiaries', weight: 0.75 }],
  },
  { term: 'participant', hits: [{ discipline: 'programs', folder: 'beneficiaries', weight: 0.6 }] },
  { term: 'volunteer', hits: [{ discipline: 'programs', folder: null, weight: 0.5 }] },
  { term: 'program', hits: [{ discipline: 'programs', folder: null, weight: 0.5 }] },
  { term: 'roster', hits: [{ discipline: 'programs', folder: 'beneficiaries', weight: 0.35 }] },
  { term: 'intake form', hits: [{ discipline: 'programs', folder: 'beneficiaries', weight: 0.7 }] },
  { term: 'outcome', hits: [{ discipline: 'programs', folder: 'outcomes', weight: 0.6 }] },
  { term: 'evaluation', hits: [{ discipline: 'programs', folder: 'outcomes', weight: 0.55 }] },

  // ── Deliberately weak, because they are genuinely ambiguous ──────────
  // A bare "report" could be a grant report, a financial report, or an impact
  // report. Every reading is plausible, which is exactly why none of them may
  // win on its own. Scored equally so the margin rule sends it to Unfiled.
  {
    term: 'report',
    hits: [
      { discipline: 'development', folder: 'grant-reports', weight: 0.25 },
      { discipline: 'finances', folder: 'reports', weight: 0.25 },
      { discipline: 'programs', folder: 'impact', weight: 0.25 },
    ],
  },
  {
    term: 'annual report',
    hits: [
      { discipline: 'development', folder: 'grant-reports', weight: 0.3 },
      { discipline: 'finances', folder: 'reports', weight: 0.3 },
      { discipline: 'programs', folder: 'impact', weight: 0.3 },
    ],
  },
  {
    term: 'letter',
    hits: [
      { discipline: 'development', folder: null, weight: 0.15 },
      { discipline: 'donors', folder: null, weight: 0.15 },
    ],
  },
];
