import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  listCrmAffiliations,
  listCrmOrganizations,
  listCrmPledgesWithInstallments,
  recordCrmInstallmentPayment,
  type CrmAffiliationRow,
  type CrmOrganizationRow,
  type CrmPledgeInstallmentRow,
  type CrmPledgeWithInstallments,
} from '@api';
import { GlassButton } from '@components/ui/glass';
import { DONORS_ACCENT } from '../donorsAccent';
import { CrmOrganizationAccountsPanel } from './CrmOrganizationAccountsPanel';
import { PledgeScheduleCard } from './PledgeScheduleCard';
import styles from './crmUniversal.module.css';

export function ConnectedOrganizationAccountsPanel({
  nonprofitId,
}: {
  nonprofitId?: string;
}): JSX.Element {
  const [organizations, setOrganizations] = useState<CrmOrganizationRow[]>([]);
  const [affiliations, setAffiliations] = useState<CrmAffiliationRow[]>([]);
  const [loading, setLoading] = useState(Boolean(nonprofitId));
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!nonprofitId) {
      setOrganizations([]);
      setAffiliations([]);
      setLoading(false);
      setError(null);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void Promise.all([listCrmOrganizations(nonprofitId), listCrmAffiliations(nonprofitId)])
      .then(([orgRes, affRes]) => {
        if (cancelled) return;
        if (orgRes.error) {
          setError(orgRes.error.message || 'Could not load institutional accounts.');
          setOrganizations([]);
          setAffiliations([]);
        } else {
          setOrganizations(orgRes.data);
          setAffiliations(affRes.error ? [] : affRes.data);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not load institutional accounts.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, attempt]);

  return (
    <CrmOrganizationAccountsPanel
      organizations={organizations}
      affiliations={affiliations}
      loading={loading}
      error={error}
      onRetry={() => setAttempt((n) => n + 1)}
    />
  );
}

export function ConnectedPledgeScheduleSection({
  nonprofitId,
}: {
  nonprofitId?: string;
}): JSX.Element {
  const [pledges, setPledges] = useState<CrmPledgeWithInstallments[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(nonprofitId));
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!nonprofitId) {
      setPledges([]);
      setSelectedId(null);
      setLoading(false);
      setError(null);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void listCrmPledgesWithInstallments(nonprofitId)
      .then((res) => {
        if (cancelled) return;
        if (res.error) {
          setError(res.error.message || 'Could not load pledge schedules.');
          setPledges([]);
        } else {
          setPledges(res.data);
          setSelectedId((prev) =>
            prev && res.data.some((p) => p.id === prev) ? prev : (res.data[0]?.id ?? null),
          );
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not load pledge schedules.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, attempt]);

  const activePledge = useMemo(
    () => pledges.find((p) => p.id === selectedId) ?? pledges[0] ?? null,
    [pledges, selectedId],
  );

  const handleRecordPayment = useCallback(
    async (installment: CrmPledgeInstallmentRow) => {
      if (!activePledge) return;
      const res = await recordCrmInstallmentPayment({
        pledgeId: activePledge.id,
        installmentId: installment.id,
        paidAmount: installment.scheduled_amount,
        paidAt: new Date().toISOString(),
      });
      if (res.error) {
        throw new Error(res.error.message || 'Could not record installment payment.');
      }
      setAttempt((n) => n + 1);
    },
    [activePledge],
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {pledges.length > 1 && (
        <div className={styles.filterGroup} role="group" aria-label="Select pledge schedule">
          {pledges.map((pledge) => (
            <GlassButton
              key={pledge.id}
              size="sm"
              tone={activePledge?.id === pledge.id ? 'accent' : 'clear'}
              accentHex={DONORS_ACCENT}
              aria-pressed={activePledge?.id === pledge.id}
              onClick={() => setSelectedId(pledge.id)}
            >
              {pledge.pledge_title || 'Pledge schedule'}
            </GlassButton>
          ))}
        </div>
      )}
      <PledgeScheduleCard
        pledge={activePledge}
        loading={loading}
        error={error}
        onRetry={() => setAttempt((n) => n + 1)}
        onRecordPayment={activePledge ? handleRecordPayment : undefined}
      />
    </div>
  );
}
