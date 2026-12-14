import React, { useMemo, useState } from 'react';
import { getTierLimits } from '@lib/tierLimits';

import { coerceAiLimits } from './coerceAiLimits';
import { formatUsageDateHint } from './formatters';
import {
  getEffectivePlanType,
  getPlanRows,
  limitsTierBucket,
  pdfMonthlyCap,
  storageCapBytes,
} from './limitHelpers';
import { cardShell } from './palette';
import { AccountAdminsModal } from './AccountAdminsModal';
import { PendingBillingEntitlementsColumn } from './PendingBillingEntitlementsColumn';
import { PendingBillingHero } from './PendingBillingHero';
import { PendingBillingUsageColumn } from './PendingBillingUsageColumn';
import type { PendingMemberOrgBillingSummary } from './types';

export default function PendingMemberWorkspaceBillingView({
  summary,
}: {
  summary: PendingMemberOrgBillingSummary;
}) {
  const { org, roster, usage, personalUsage, aiLimits: aiLimitsRaw } = summary;
  const aiLimits = coerceAiLimits(aiLimitsRaw ?? null);
  const mail = org.contact_email?.trim() || null;
  const people = roster?.length ? roster : [];
  const effectivePlan = getEffectivePlanType(org.plan_type, org.trial_ends_at ?? null);
  const effectivePlanForLimits = aiLimits?.effective_tier || effectivePlan;
  const tier = getTierLimits(effectivePlanForLimits);
  const trialEnd = org.trial_ends_at ? new Date(org.trial_ends_at) : null;
  const trialActive = Boolean(
    trialEnd && trialEnd > new Date() && (org.plan_type || 'free') === 'free',
  );

  const u = usage || {
    daily_requests_count: 0,
    grant_writes_monthly: 0,
    grant_writes_reset_date: null,
    pdf_exports_monthly: 0,
    pdf_exports_reset_date: null,
    file_uploads_count: 0,
    storage_bytes: 0,
    total_requests_all_time: 0,
    last_request_date: null,
  };

  const philDailyUsed = Number(u.daily_requests_count) || 0;
  const philDailyCap =
    typeof aiLimits?.phil_daily_cap === 'number' && Number.isFinite(aiLimits.phil_daily_cap)
      ? aiLimits.phil_daily_cap
      : Number(tier.aiAgents?.rateLimit) || 0;
  const grantUsed = Number(u.grant_writes_monthly) || 0;
  const grantCap = tier.grants?.maxWrites ?? 0;
  const pdfUsed = Number(u.pdf_exports_monthly) || 0;
  const pdfCap = pdfMonthlyCap(effectivePlanForLimits);
  const storageUsed = Number(u.storage_bytes) || 0;
  const storageCap = storageCapBytes(effectivePlanForLimits);
  const personalPhil = personalUsage?.philAssistantRuns30d ?? 0;
  const lastPhilDay = formatUsageDateHint(u.last_request_date);
  const grantResetHint = formatUsageDateHint(u.grant_writes_reset_date);
  const pdfResetHint = formatUsageDateHint(u.pdf_exports_reset_date);

  const [openSection, setOpenSection] = useState<string | null>(null);
  const toggleSection = (id: string) => setOpenSection((prev) => (prev === id ? null : id));
  const [accountAdminsOpen, setAccountAdminsOpen] = useState(false);

  const planRows = useMemo(() => getPlanRows(effectivePlanForLimits), [effectivePlanForLimits]);
  const limitsDifferFromSubscription =
    limitsTierBucket(effectivePlanForLimits) !== limitsTierBucket(effectivePlan);

  return (
    <div
      style={{
        fontFamily: '"Manrope", system-ui, sans-serif',
        animation: 'pendingBillingEnter 0.55s cubic-bezier(0.22, 1, 0.36, 1) both',
      }}
    >
      <div
        style={{
          ...cardShell,
          background: 'linear-gradient(180deg, #ffffff 0%, #fcfaf6 100%)',
          padding: '1.5rem 1.65rem 1.65rem',
          marginBottom: '1.25rem',
          border: '1px solid rgba(212, 175, 55, 0.22)',
          boxShadow: '0 8px 40px rgba(18, 16, 12, 0.07), 0 1px 0 rgba(255,255,255,0.8) inset',
        }}
      >
        <PendingBillingHero
          org={org}
          effectivePlan={effectivePlan}
          effectivePlanForLimits={effectivePlanForLimits}
          trialActive={trialActive}
          trialEnd={trialEnd}
          limitsDifferFromSubscription={limitsDifferFromSubscription}
        />

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(272px, 1fr))',
            gap: '1.1rem',
            marginBottom: '1.2rem',
            alignItems: 'start',
          }}
        >
          <PendingBillingEntitlementsColumn
            planRows={planRows}
            openSection={openSection}
            onToggle={toggleSection}
          />
          <PendingBillingUsageColumn
            openSection={openSection}
            onToggle={toggleSection}
            aiLimits={aiLimits}
            philDailyUsed={philDailyUsed}
            philDailyCap={philDailyCap}
            grantUsed={grantUsed}
            grantCap={grantCap}
            pdfUsed={pdfUsed}
            pdfCap={pdfCap}
            storageUsed={storageUsed}
            storageCap={storageCap}
            personalPhil={personalPhil}
            lastPhilDay={lastPhilDay}
            grantResetHint={grantResetHint}
            pdfResetHint={pdfResetHint}
          />
        </div>

        <button
          type="button"
          onClick={() => setAccountAdminsOpen(true)}
          style={{
            marginTop: '0.35rem',
            padding: '0.35rem 0',
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            fontFamily: 'inherit',
            fontSize: '0.8rem',
            fontWeight: 700,
            color: '#a16207',
            textDecoration: 'underline',
            textUnderlineOffset: '3px',
          }}
        >
          Account admins
        </button>
        <AccountAdminsModal
          isOpen={accountAdminsOpen}
          onClose={() => setAccountAdminsOpen(false)}
          people={people}
          ownerAccountEmail={mail}
        />
      </div>

      <style>
        {`
          @keyframes pendingBillingEnter {
            from {
              opacity: 0;
              transform: translateY(10px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
        `}
      </style>
    </div>
  );
}
