import { useState } from 'react';
import { dashboardApi } from '@api';
import { useToast } from '@components/ui/Toast';
import {
  parseReportStandards,
  type PageSize,
  type ReportStandards,
} from '@lib/export/reportStandards';

/**
 * The Report standards form (T398): the letterhead columns this panel owns
 * plus the `report_standards` bag, edited as one flat draft and saved as one
 * patch on the organization record.
 *
 * Ownership, so two editors never drift over one field: this form writes
 * `ein`, `mailing_address`, `city`, `state`, `postal_code` and the bag. The
 * name, logo and phone stay with Organization profile; the website stays with
 * the Giving Map presence editor. The panel shows those read-only.
 *
 * Same re-seed discipline as `useOrganizationIdentityForm`: the draft is keyed
 * on the record's VALUES, never on the object's identity, because the parent
 * rebuilds `nonprofit` on most renders and an identity-keyed effect would
 * re-seed forever.
 */
export type ReportStandardsDraft = {
  ein: string;
  mailing_address: string;
  city: string;
  state: string;
  postal_code: string;
  legalName: string;
  preparerName: string;
  preparerTitle: string;
  reviewerName: string;
  reviewerTitle: string;
  signerName: string;
  signerTitle: string;
  pageSize: PageSize;
  unaudited: boolean;
  estimatesLabeled: boolean;
  taxExemptLine: boolean;
  pageNumbers: boolean;
  draftWatermark: boolean;
};

const COLUMN_FIELDS = ['ein', 'mailing_address', 'city', 'state', 'postal_code'] as const;

type ColumnField = (typeof COLUMN_FIELDS)[number];

function column(nonprofit: Record<string, unknown> | null | undefined, key: ColumnField) {
  const value = nonprofit?.[key];
  return typeof value === 'string' ? value : '';
}

export function draftFrom(nonprofit: Record<string, unknown> | null | undefined) {
  const standards = parseReportStandards(nonprofit?.report_standards);
  const draft: ReportStandardsDraft = {
    ein: column(nonprofit, 'ein'),
    mailing_address: column(nonprofit, 'mailing_address'),
    city: column(nonprofit, 'city'),
    state: column(nonprofit, 'state'),
    postal_code: column(nonprofit, 'postal_code'),
    legalName: standards.legalName,
    preparerName: standards.preparer.name,
    preparerTitle: standards.preparer.title,
    reviewerName: standards.reviewer.name,
    reviewerTitle: standards.reviewer.title,
    signerName: standards.signer.name,
    signerTitle: standards.signer.title,
    pageSize: standards.pageSize,
    unaudited: standards.footer.unaudited,
    estimatesLabeled: standards.footer.estimatesLabeled,
    taxExemptLine: standards.footer.taxExemptLine,
    pageNumbers: standards.footer.pageNumbers,
    draftWatermark: standards.footer.draftWatermark,
  };
  return draft;
}

/** The bag exactly as it is written, so the preview and the save agree. */
export function standardsFrom(draft: ReportStandardsDraft): ReportStandards {
  return {
    legalName: draft.legalName.trim(),
    preparer: { name: draft.preparerName.trim(), title: draft.preparerTitle.trim() },
    reviewer: { name: draft.reviewerName.trim(), title: draft.reviewerTitle.trim() },
    signer: { name: draft.signerName.trim(), title: draft.signerTitle.trim() },
    pageSize: draft.pageSize,
    footer: {
      unaudited: draft.unaudited,
      estimatesLabeled: draft.estimatesLabeled,
      taxExemptLine: draft.taxExemptLine,
      pageNumbers: draft.pageNumbers,
      draftWatermark: draft.draftWatermark,
    },
  };
}

/** The patch a save sends: the owned columns trimmed (blank becomes null) and the bag. */
export function patchFrom(draft: ReportStandardsDraft): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const key of COLUMN_FIELDS) patch[key] = draft[key].trim() || null;
  patch.report_standards = standardsFrom(draft);
  return patch;
}

const KEYS = Object.keys(draftFrom(null)) as Array<keyof ReportStandardsDraft>;

/** A stable identity for "which record, holding which values". */
function signatureOf(nonprofit: Record<string, unknown> | null | undefined): string {
  const draft = draftFrom(nonprofit);
  const id = typeof nonprofit?.id === 'string' ? nonprofit.id : '';
  return JSON.stringify([id, ...KEYS.map((key) => draft[key])]);
}

function recordIdOf(signature: string): string {
  try {
    const parsed: unknown = JSON.parse(signature);
    return Array.isArray(parsed) && typeof parsed[0] === 'string' ? parsed[0] : '';
  } catch {
    return '';
  }
}

export type UseReportStandardsForm = {
  draft: ReportStandardsDraft;
  setField: <K extends keyof ReportStandardsDraft>(key: K, value: ReportStandardsDraft[K]) => void;
  dirty: boolean;
  saving: boolean;
  saved: boolean;
  save: () => Promise<void>;
  reset: () => void;
};

export function useReportStandardsForm(
  nonprofit: Record<string, unknown> | null | undefined,
  options: { onRefresh?: (() => void) | null } = {},
): UseReportStandardsForm {
  const { onRefresh } = options;
  const toast = useToast();
  const initial = draftFrom(nonprofit);
  const signature = signatureOf(nonprofit);
  const [draft, setDraft] = useState<ReportStandardsDraft>(initial);
  const [seed, setSeed] = useState(signature);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  if (seed !== signature) {
    setSeed(signature);
    setDraft(initial);
    // A successful save re-seeds too (the parent refetches); only a move to a
    // DIFFERENT organization clears the "Saved" note the person just earned.
    if (recordIdOf(seed) !== recordIdOf(signature)) setSaved(false);
  }

  const dirty = KEYS.some((key) => draft[key] !== initial[key]);

  const setField: UseReportStandardsForm['setField'] = (key, value) => {
    setSaved(false);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    const id = typeof nonprofit?.id === 'string' ? nonprofit.id : '';
    if (!id) return;
    setSaving(true);
    try {
      const { error } = await dashboardApi.updateNonprofit(id, patchFrom(draft));
      if (error) throw error;
      setSaved(true);
      // Every exporter reads this record; the parent refetch is what makes the
      // new letterhead show up on the next report.
      onRefresh?.();
    } catch (err) {
      console.error('[ReportStandards] Save error:', err);
      toast.error('Could not save the report standards.');
    } finally {
      setSaving(false);
    }
  };

  return { draft, setField, dirty, saving, saved, save, reset: () => setDraft(initial) };
}
