/**
 * Accessible modal obeying DR-008 (`dialog:gate`) for staging a SHA-256 hashed
 * resident verification link via `stageVerificationLinkRequest`.
 */
import { useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Send } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { Modal } from '@components/ui/Modal';
import { stageVerificationLinkRequest } from '@api/domains/eligibilityVerification';
import type { Household } from '@api/domains/cases';
import { VERIFICATION_ERROR, VERIFICATION_HAIRLINE, VERIFICATION_INK } from '../theme';
import type { SendLinkPrefill } from './eligibilityGridContext';
import {
  NO_WALLET_CONFIDENTIAL_COPY,
  sanitizeVerificationText,
  sha256HexDigest,
} from './eligibilityGridModel';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SendVerificationLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  nonprofitId: string | null;
  households: readonly Household[];
  prefill?: SendLinkPrefill | null;
  onStaged?: (hashHex: string) => void;
}

const DOCUMENT_KIND_OPTIONS = [
  { value: 'income_verification', label: 'Income band and household size' },
  { value: 'payroll_deposits', label: 'Bank and payroll deposit check' },
  { value: 'residency_documents', label: 'Supporting residency documents' },
];

const EXPIRY_OPTIONS = [
  { value: '7', label: '7 days' },
  { value: '14', label: '14 days' },
  { value: '30', label: '30 days' },
];

function createNonceToken(): string {
  if (globalThis.crypto?.getRandomValues) {
    const bytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2).padEnd(32, '0')}`;
}

const fieldStyle = {
  width: '100%',
  padding: '0.55rem 0.85rem',
  borderRadius: '10px',
  border: `1px solid ${VERIFICATION_HAIRLINE}`,
  background: 'var(--ml-color-surface-card, transparent)',
  color: VERIFICATION_INK.strong,
  fontSize: '0.875rem',
} as const;

const secondaryBtnStyle = {
  padding: '0.45rem 0.9rem',
  borderRadius: '999px',
  border: `1px solid ${VERIFICATION_HAIRLINE}`,
  background: 'transparent',
  color: VERIFICATION_INK.strong,
  cursor: 'pointer',
} as const;

const primaryBtnStyle = {
  padding: '0.45rem 1rem',
  borderRadius: '999px',
  border: 'none',
  background: VERIFICATION_INK.accent,
  color: VERIFICATION_INK.onAccent,
  fontWeight: 600,
} as const;

function FieldBlock({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} style={{ display: 'block', fontSize: '0.8rem', marginBottom: '0.3rem' }}>
        {label}
      </label>
      {children}
    </div>
  );
}

export function SendVerificationLinkModal(props: SendVerificationLinkModalProps) {
  const { isOpen, onClose, nonprofitId, households, prefill, onStaged } = props;
  const baseId = useId();
  const eligibleHouseholds = useMemo(
    () => households.filter((h) => Boolean(h.headPersonId) || Boolean(h.id)),
    [households],
  );

  const [householdId, setHouseholdId] = useState('');
  const [personId, setPersonId] = useState('');
  const [documentKind, setDocumentKind] = useState('income_verification');
  const [label, setLabel] = useState('Income and household size verification');
  const [validDays, setValidDays] = useState(7);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const defaultHh =
      prefill?.householdId ??
      eligibleHouseholds.find((h) => Boolean(h.headPersonId))?.id ??
      eligibleHouseholds[0]?.id ??
      '';
    const matched = eligibleHouseholds.find((h) => h.id === defaultHh);
    setHouseholdId(defaultHh);
    setPersonId(prefill?.personId ?? matched?.headPersonId ?? '');
    setLabel(prefill?.label ?? 'Income and household size verification');
    setDocumentKind('income_verification');
    setValidDays(7);
    setFormError(null);
  }, [eligibleHouseholds, isOpen, prefill]);

  const selectedHousehold = eligibleHouseholds.find((h) => h.id === householdId) ?? null;
  const handleHouseholdChange = (nextId: string) => {
    setHouseholdId(nextId);
    const matched = eligibleHouseholds.find((h) => h.id === nextId);
    if (matched?.headPersonId) setPersonId(matched.headPersonId);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (!nonprofitId) {
      setFormError('An active organization is required before sending a verification link.');
      return;
    }
    if (!personId.trim() || !label.trim()) {
      setFormError('Choose a resident and request label before staging a verification link.');
      return;
    }
    setSubmitting(true);
    try {
      const linkTokenSha256 = await sha256HexDigest(createNonceToken());
      const linkExpiresAt = new Date(Date.now() + validDays * DAY_MS).toISOString();
      const res = await stageVerificationLinkRequest({
        nonprofitId,
        personId: personId.trim(),
        householdId: householdId.trim() || null,
        documentKind,
        label: label.trim(),
        linkTokenSha256,
        linkExpiresAt,
      });
      if (!res.data) {
        setFormError(res.error?.message ?? 'Could not stage the verification link.');
        return;
      }
      onStaged?.(linkTokenSha256);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md">
      <Modal.Header title="Send verification link" icon={Send} onClose={onClose} />
      <form onSubmit={(event) => void handleSubmit(event)}>
        <Modal.Body>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <p style={{ margin: 0, fontSize: '0.85rem', color: VERIFICATION_INK.body }}>
              Texts a consent-first link with no resident account required. Only the SHA-256 token
              digest and income band are stored on the record.
            </p>
            {eligibleHouseholds.length > 0 ? (
              <FieldBlock id={`${baseId}-household`} label="Household">
                <CustomSelect
                  id={`${baseId}-household`}
                  value={householdId}
                  onChange={(e) => handleHouseholdChange(e.target.value)}
                  style={{ width: '100%' }}
                >
                  <option value="">Select household</option>
                  {eligibleHouseholds.map((hh) => (
                    <option key={hh.id} value={hh.id}>
                      {sanitizeVerificationText(hh.displayName, 'Household')}
                    </option>
                  ))}
                </CustomSelect>
              </FieldBlock>
            ) : null}
            <FieldBlock id={`${baseId}-person`} label="Resident person ID">
              <input
                id={`${baseId}-person`}
                type="text"
                value={personId}
                onChange={(e) => setPersonId(e.target.value)}
                placeholder="person-id"
                style={fieldStyle}
              />
            </FieldBlock>
            <FieldBlock id={`${baseId}-kind`} label="Verification check">
              <CustomSelect
                id={`${baseId}-kind`}
                value={documentKind}
                options={DOCUMENT_KIND_OPTIONS}
                onChange={(e) => setDocumentKind(e.target.value)}
                style={{ width: '100%' }}
              />
            </FieldBlock>
            <FieldBlock id={`${baseId}-label`} label="Request label">
              <input
                id={`${baseId}-label`}
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                style={fieldStyle}
              />
            </FieldBlock>
            <FieldBlock id={`${baseId}-expiry`} label="Link expires in">
              <CustomSelect
                id={`${baseId}-expiry`}
                value={String(validDays)}
                options={EXPIRY_OPTIONS}
                onChange={(e) => setValidDays(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </FieldBlock>
            {selectedHousehold?.restricted ? (
              <p
                role="note"
                style={{ margin: 0, fontSize: '0.8rem', color: VERIFICATION_INK.body }}
              >
                {`Confidential case: neutral sender used. ${NO_WALLET_CONFIDENTIAL_COPY}.`}
              </p>
            ) : null}
            {formError ? (
              <p role="alert" style={{ margin: 0, fontSize: '0.82rem', color: VERIFICATION_ERROR }}>
                {formError}
              </p>
            ) : null}
          </div>
        </Modal.Body>
        <Modal.Footer align="end">
          <button type="button" onClick={onClose} style={secondaryBtnStyle}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            style={{ ...primaryBtnStyle, cursor: submitting ? 'wait' : 'pointer' }}
          >
            {submitting ? 'Staging link...' : 'Stage verification link'}
          </button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
