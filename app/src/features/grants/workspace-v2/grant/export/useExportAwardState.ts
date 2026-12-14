import { useCallback, useEffect, useState } from 'react';
import { grantsApi, type RecordGrantAwardReceipt } from '@api';
import type { GrantRecordLike } from '@features/funder-report';

export function toAwardedGrantRecord(value: unknown): GrantRecordLike | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const status = typeof row.status === 'string' ? row.status.trim() : '';
  if (status !== 'awarded' && status !== 'reporting') return null;
  return {
    id: typeof row.id === 'string' ? row.id : undefined,
    nonprofit_id: typeof row.nonprofit_id === 'string' ? row.nonprofit_id : undefined,
    funder_name: typeof row.funder_name === 'string' ? row.funder_name : null,
    title: typeof row.title === 'string' ? row.title : null,
    grant_name: typeof row.grant_name === 'string' ? row.grant_name : null,
    project_period_start:
      typeof row.project_period_start === 'string' ? row.project_period_start : null,
    project_period_end: typeof row.project_period_end === 'string' ? row.project_period_end : null,
    amount_requested: typeof row.amount_requested === 'number' ? row.amount_requested : null,
  };
}

export function useExportAwardState(params: {
  applicationId: string;
  nonprofitId: string | null;
  title: string;
  grantId?: string | null;
  grant?: GrantRecordLike | null;
}): {
  effectiveGrantId: string | null;
  effectiveGrant: GrantRecordLike | null;
  handleAwardRecorded: (receipt: RecordGrantAwardReceipt) => void;
} {
  const { applicationId, nonprofitId, title, grantId, grant = null } = params;
  const [resolvedGrantId, setResolvedGrantId] = useState<string | null>(null);
  const [resolvedGrant, setResolvedGrant] = useState<GrantRecordLike | null>(null);

  useEffect(() => {
    let active = true;
    const explicit = typeof grantId === 'string' && grantId.trim().length > 0;
    const apiShape = grantsApi as {
      list?: (id: string) => Promise<{ data: unknown; error: unknown }>;
      getById?: (id: string) => Promise<{ data: unknown; error: unknown }>;
      get?: (id: string) => Promise<{ data: unknown; error: unknown }>;
    };
    const getSingleFn = apiShape?.getById ?? apiShape?.get;

    if (!grant && applicationId.trim() && typeof getSingleFn === 'function') {
      void getSingleFn(applicationId.trim())
        .then((res) => {
          if (!active || !res || res.error) return;
          const awarded = toAwardedGrantRecord(res.data);
          if (awarded) {
            setResolvedGrant(awarded);
            if (!explicit && awarded.id) setResolvedGrantId(awarded.id);
          }
        })
        .catch(() => {});
    }

    if (explicit || !nonprofitId || typeof apiShape?.list !== 'function') {
      if (explicit) setResolvedGrantId(null);
      return () => {
        active = false;
      };
    }

    void apiShape
      .list(nonprofitId)
      .then((res) => {
        if (!active || !res || res.error || !Array.isArray(res.data)) return;
        const cleanTitle = title.trim().toLowerCase();
        const match = (res.data as Array<Record<string, unknown>>).find((row) => {
          const rowId = typeof row.id === 'string' ? row.id.trim() : '';
          if (!rowId) return false;
          if (rowId === applicationId || row.application_id === applicationId) return true;
          const rowFunder =
            typeof row.funder_name === 'string' ? row.funder_name.trim().toLowerCase() : '';
          return cleanTitle.length > 0 && rowFunder === cleanTitle;
        });
        if (match && typeof match.id === 'string') {
          setResolvedGrantId(match.id.trim());
          const awarded = toAwardedGrantRecord(match);
          if (!grant && awarded) setResolvedGrant(awarded);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [applicationId, grant, grantId, nonprofitId, title]);

  const effectiveGrantId =
    (typeof grantId === 'string' && grantId.trim().length > 0 ? grantId.trim() : null) ??
    resolvedGrantId ??
    (applicationId.trim() || null);

  const handleAwardRecorded = useCallback((receipt: RecordGrantAwardReceipt) => {
    setResolvedGrantId(receipt.application.id);
    setResolvedGrant(toAwardedGrantRecord(receipt.application));
  }, []);

  return {
    effectiveGrantId,
    effectiveGrant: grant ?? resolvedGrant,
    handleAwardRecorded,
  };
}
