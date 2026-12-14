import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import type {
  CreateDonorPledgeInput,
  PledgeWithInstallments,
  RecordPledgePaymentInput,
} from '@api';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import { DONORS_ACCENT_SOFT_BG, DONORS_ACCENT_SOFT_BORDER } from '../donorsAccent';
import { NewPledgeForm } from './NewPledgeForm';
import { PledgeRowItem } from './PledgeRowItem';

interface PledgesPanelProps {
  pledges: PledgeWithInstallments[];
  /**
   * The read failed. Load-bearing: without it an empty list is drawn as "no
   * pledges recorded yet", which tells a fundraiser this donor promised nothing
   * when the truth is the query threw. The parent renders the message; this
   * component needs the flag so it stops asserting the opposite underneath it.
   */
  error?: string | null;
  loading: boolean;
  saving: boolean;
  nonprofitId?: string;
  onCreate: (input: CreateDonorPledgeInput) => Promise<boolean>;
  onRecordPayment: (input: RecordPledgePaymentInput) => void;
  onCancel: (pledgeId: string) => void;
}

/**
 * The pledge list. One compact row per promise, the schedule behind an expand,
 * and the new-pledge form inline rather than in a modal so the list stays the
 * page. With nothing recorded it says exactly that and offers the one action.
 */
export function PledgesPanel({
  pledges,
  error,
  loading,
  saving,
  nonprofitId,
  onCreate,
  onRecordPayment,
  onCancel,
}: PledgesPanelProps) {
  const [composing, setComposing] = useState(false);

  const newPledgeButton = (
    <button
      type="button"
      onClick={() => setComposing(true)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.3rem',
        padding: '0.3rem 0.7rem',
        borderRadius: '999px',
        fontSize: '0.72rem',
        fontWeight: 800,
        color: T.accent,
        background: DONORS_ACCENT_SOFT_BG,
        border: `1px solid ${DONORS_ACCENT_SOFT_BORDER}`,
        cursor: 'pointer',
      }}
    >
      <Plus size={13} /> New pledge
    </button>
  );

  if (loading) {
    return (
      <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 600, color: T.faint }}>
        Loading pledges…
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
      {composing ? (
        <NewPledgeForm
          nonprofitId={nonprofitId}
          saving={saving}
          onCancel={() => setComposing(false)}
          onSave={async (input) => {
            const saved = await onCreate(input);
            if (saved) setComposing(false);
          }}
        />
      ) : (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>{newPledgeButton}</div>
      )}

      {pledges.length === 0 && !composing && !loading ? (
        <p style={{ margin: 0, fontSize: '0.82rem', fontWeight: 600, color: T.muted }}>
          {error
            ? 'Pledges could not be loaded, so this list may be incomplete.'
            : 'No pledges recorded yet.'}
        </p>
      ) : null}

      {pledges.map((pledge) => (
        <PledgeRowItem
          key={pledge.id}
          pledge={pledge}
          saving={saving}
          onRecordPayment={onRecordPayment}
          onCancel={onCancel}
        />
      ))}
    </div>
  );
}

export default PledgesPanel;
