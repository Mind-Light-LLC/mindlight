import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import { GlassSheet } from '@components/ui/glass';
import {
  createDonorHousehold,
  deleteDonorHousehold,
  updateDonorHousehold,
  type DonationSoftCredit,
  type DonorHousehold,
  type DonorHouseholdMember,
} from '@api';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import { householdCreditNotes, householdTotalLabel, money } from './householdCopy';
import { rollUpHousehold, type RollupInput } from './householdModel';
import HouseholdMemberEditor from './HouseholdMemberEditor';
import SoftCreditSection, { type SoftCreditGift } from './SoftCreditSection';

/**
 * The household editor: name it, say who is in it, say who is primary, and
 * record soft credits. One sheet, three stacked sections, no tabs.
 *
 * The giving figure at the top is the same derived number the Directory row
 * shows, carrying the same label, so the sheet can never quietly disagree with
 * the list it was opened from.
 */

export interface HouseholdEditorSheetProps {
  open: boolean;
  onClose: () => void;
  nonprofitId: string;
  /** Null opens the sheet in create mode. */
  householdId: string | null;
  households: DonorHousehold[];
  members: DonorHouseholdMember[];
  softCredits: DonationSoftCredit[];
  rollupInput: RollupInput;
  gifts: SoftCreditGift[];
  onChanged: () => Promise<void>;
  onCreated: (id: string) => void;
}

export function HouseholdEditorSheet({
  open,
  onClose,
  nonprofitId,
  householdId,
  households,
  members,
  softCredits,
  rollupInput,
  gifts,
  onChanged,
  onCreated,
}: HouseholdEditorSheetProps): JSX.Element {
  const household = useMemo(
    () => households.find((h) => h.id === householdId) ?? null,
    [households, householdId],
  );
  const [name, setName] = useState(household?.name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    setName(household?.name ?? '');
    setError(null);
    setConfirmingDelete(false);
  }, [household?.id, household?.name, open]);

  const householdMembers = useMemo(
    () => members.filter((m) => m.household_id === householdId),
    [members, householdId],
  );

  const householdCredits = useMemo(() => {
    const keys = new Set(householdMembers.map((m) => m.donor_key));
    return softCredits.filter((c) => keys.has(c.donor_key));
  }, [softCredits, householdMembers]);

  const rollup = useMemo(
    () =>
      household
        ? rollUpHousehold(
            {
              id: household.id,
              name: household.name,
              primary_donor_key: household.primary_donor_key,
            },
            householdMembers,
            rollupInput,
          )
        : null,
    [household, householdMembers, rollupInput],
  );

  const save = async () => {
    setBusy(true);
    setError(null);
    if (household) {
      const { error: updateError } = await updateDonorHousehold(household.id, { name });
      if (updateError) setError(updateError.message);
      else await onChanged();
    } else {
      const { data, error: createError } = await createDonorHousehold({
        nonprofit_id: nonprofitId,
        name,
      });
      if (createError) setError(createError.message);
      else {
        await onChanged();
        if (data) onCreated(data.id);
      }
    }
    setBusy(false);
  };

  const remove = async () => {
    setBusy(true);
    const { error: deleteError } = await deleteDonorHousehold(household?.id ?? '');
    if (deleteError) setError(deleteError.message);
    else {
      await onChanged();
      onClose();
    }
    setBusy(false);
  };

  const fieldStyle: React.CSSProperties = {
    padding: '0.5rem 0.65rem',
    border: `1px solid ${T.borderSubtle}`,
    borderRadius: radius.md,
    background: T.bgSurface,
    color: T.ink,
    fontFamily: 'inherit',
    fontSize: '0.85rem',
    fontWeight: typography.semibold,
    width: '100%',
  };

  const pill = (tone: string): React.CSSProperties => ({
    padding: '0.35rem 0.8rem',
    background: 'transparent',
    border: `1px solid ${T.borderStrong}`,
    borderRadius: radius.pill,
    color: tone,
    fontFamily: 'inherit',
    fontSize: '0.76rem',
    fontWeight: typography.bold,
    cursor: busy ? 'not-allowed' : 'pointer',
  });

  return (
    <GlassSheet
      open={open}
      onClose={onClose}
      aria-label={household ? `Household: ${household.name}` : 'New household'}
      data-testid="household-editor-sheet"
      style={{ width: 'min(560px, 100%)' }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
          padding: '1.1rem',
        }}
      >
        <div>
          <h3
            style={{
              margin: 0,
              fontSize: typography.xl,
              fontWeight: typography.bold,
              color: T.ink,
            }}
          >
            {household ? household.name : 'New household'}
          </h3>
          {rollup && (
            <p
              style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', fontWeight: 600, color: T.muted }}
            >
              {`${money(rollup.recordedTotal)} · ${householdTotalLabel(rollup).toLowerCase()} · ${rollup.recordedGiftCount} gift${rollup.recordedGiftCount === 1 ? '' : 's'} counted once across ${rollup.memberCount} ${rollup.memberCount === 1 ? 'person' : 'people'}`}
            </p>
          )}
        </div>

        {error && (
          <div
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.5rem 0.7rem',
              borderRadius: radius.md,
              border: `1px solid ${T.borderStrong}`,
              fontSize: '0.78rem',
              fontWeight: typography.semibold,
              color: T.danger,
            }}
          >
            <AlertTriangle size={14} aria-hidden />
            <span>{error}</span>
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end' }}>
          <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <span
              style={{
                fontSize: typography.xs,
                fontWeight: typography.bold,
                textTransform: 'uppercase',
                letterSpacing: typography.wide,
                color: T.muted,
              }}
            >
              Household name
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="The Alvarez Family"
              style={fieldStyle}
            />
          </label>
          <button
            type="button"
            disabled={busy || !name.trim()}
            onClick={save}
            style={pill(T.accent)}
          >
            {household ? 'Save name' : 'Create household'}
          </button>
        </div>

        {household && rollup && (
          <>
            {householdCreditNotes(rollup).map((note) => (
              <p
                key={note.slice(0, 24)}
                style={{
                  margin: 0,
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  color: T.muted,
                  lineHeight: 1.45,
                }}
              >
                {note}
              </p>
            ))}

            <HouseholdMemberEditor
              nonprofitId={nonprofitId}
              householdId={household.id}
              primaryDonorKey={household.primary_donor_key}
              members={householdMembers}
              donorsByKey={rollupInput.donorsByKey}
              allDonors={[...rollupInput.donorsByKey.values()]}
              onChanged={onChanged}
              onError={setError}
            />

            <SoftCreditSection
              nonprofitId={nonprofitId}
              members={householdMembers}
              donorsByKey={rollupInput.donorsByKey}
              credits={householdCredits}
              gifts={gifts}
              onChanged={onChanged}
              onError={setError}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              {confirmingDelete ? (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    style={pill(T.muted)}
                  >
                    Keep it
                  </button>
                  <button type="button" disabled={busy} onClick={remove} style={pill(T.danger)}>
                    Delete this household
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  style={pill(T.muted)}
                >
                  Delete household
                </button>
              )}
            </div>
            {confirmingDelete && (
              <p style={{ margin: 0, fontSize: '0.74rem', fontWeight: 600, color: T.muted }}>
                This removes the grouping only. Every gift, contact, and soft credit stays exactly
                as it is.
              </p>
            )}
          </>
        )}
      </div>
    </GlassSheet>
  );
}

export default HouseholdEditorSheet;
