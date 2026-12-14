import React from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import { GlassButton } from '@components/ui/glass';
import type { ProgramCaseServiceV1 } from '@lib/programCaseV1';
import type { ProgramInfo } from '../hooks/useBeneficiaries';

export const caseSectionStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.55rem',
  paddingTop: '0.85rem',
  borderTop: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
};
export const caseColStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
};
export const caseLabelStyle: React.CSSProperties = {
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ml-color-text-primary, #1c1913)',
};
export const caseInputStyle: React.CSSProperties = {
  padding: '0.48rem 0.65rem',
  borderRadius: '10px',
  border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.16))',
  background: 'var(--ml-color-surface-card, #fdfcf8)',
  color: 'var(--ml-color-text-primary, #1c1913)',
  fontSize: '0.84rem',
};

export function ProgramCaseActions({
  services,
  serviceId,
  setServiceId,
  quantity,
  setQuantity,
  occurredAt,
  setOccurredAt,
  onLogService,
  canRefer,
  otherPrograms,
  referralProgramId,
  setReferralProgramId,
  referralNote,
  setReferralNote,
  onRefer,
  busy,
}: {
  services: ProgramCaseServiceV1[];
  serviceId: string;
  setServiceId: (_v: string) => void;
  quantity: string;
  setQuantity: (_v: string) => void;
  occurredAt: string;
  setOccurredAt: (_v: string) => void;
  onLogService: (_e: React.FormEvent<HTMLFormElement>) => void;
  canRefer: boolean;
  otherPrograms: ProgramInfo[];
  referralProgramId: string;
  setReferralProgramId: (_v: string) => void;
  referralNote: string;
  setReferralNote: (_v: string) => void;
  onRefer: (_e: React.FormEvent<HTMLFormElement>) => void;
  busy: boolean;
}): JSX.Element {
  return (
    <>
      <form onSubmit={onLogService} style={caseSectionStyle}>
        <strong style={{ fontSize: '0.84rem' }}>Log service delivered</strong>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '0.5rem' }}>
          <div style={caseColStyle}>
            <label htmlFor="case-service-id" style={caseLabelStyle}>
              Service delivered
            </label>
            {services.length > 0 ? (
              <CustomSelect
                id="case-service-id"
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                style={{ width: '100%' }}
              >
                {services.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {`${svc.label} (${svc.unit})`}
                  </option>
                ))}
              </CustomSelect>
            ) : (
              <input
                id="case-service-id"
                type="text"
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                style={caseInputStyle}
              />
            )}
          </div>
          <div style={caseColStyle}>
            <label htmlFor="case-service-qty" style={caseLabelStyle}>
              Quantity
            </label>
            <input
              id="case-service-qty"
              type="number"
              min="0"
              step="any"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              style={caseInputStyle}
            />
          </div>
          <div style={caseColStyle}>
            <label htmlFor="case-service-date" style={caseLabelStyle}>
              Date
            </label>
            <DatePicker
              id="case-service-date"
              aria-label="Date"
              value={occurredAt}
              onChange={setOccurredAt}
            />
          </div>
        </div>
        <div>
          <GlassButton type="submit" size="sm" tone="clear" disabled={busy || !serviceId.trim()}>
            Log service
          </GlassButton>
        </div>
      </form>

      {canRefer && otherPrograms.length > 0 ? (
        <form onSubmit={onRefer} style={caseSectionStyle}>
          <strong style={{ fontSize: '0.84rem' }}>Refer to another program</strong>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            <div style={caseColStyle}>
              <label htmlFor="case-refer-program" style={caseLabelStyle}>
                Refer to program
              </label>
              <CustomSelect
                id="case-refer-program"
                value={referralProgramId}
                onChange={(e) => setReferralProgramId(e.target.value)}
                style={{ width: '100%' }}
              >
                {otherPrograms.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </CustomSelect>
            </div>
            <div style={caseColStyle}>
              <label htmlFor="case-refer-note" style={caseLabelStyle}>
                Referral note
              </label>
              <input
                id="case-refer-note"
                type="text"
                value={referralNote}
                onChange={(e) => setReferralNote(e.target.value)}
                style={caseInputStyle}
              />
            </div>
          </div>
          <div>
            <GlassButton type="submit" size="sm" tone="clear" disabled={busy}>
              Send referral
            </GlassButton>
          </div>
        </form>
      ) : null}
    </>
  );
}
