import React from 'react';

import DatePicker from '@components/ui/DatePicker';
import { CheckboxField, Field, SelectField, TextAreaField, TextField } from './recordIncomeFields';
import {
  IN_KIND_CATEGORIES,
  MONETIZATION_POLICIES,
  VALUATION_TECHNIQUES,
  type RecordIncomeInput,
  type RecordIncomeKind,
} from './recordIncomePayload';

/**
 * Every field the record-a-gift sheet asks for, and which kind asks for it.
 *
 * Split out of `RecordIncomeSheet` so the sheet is about submitting a gift and
 * this is about describing one. The non-cash branch is the reason the form is
 * long: `donations_noncash_requires_disclosure` is enforced by the live
 * database, so a stock or in-kind gift genuinely cannot be recorded without a
 * category and a valuation technique.
 */

export type RecordIncomeDraft = Omit<RecordIncomeInput, 'kind' | 'externalId'>;

export interface RecordIncomeFieldsetProps {
  kind: RecordIncomeKind;
  draft: RecordIncomeDraft;
  errors: Record<string, string>;
  amountLabel: string;
  kindOptions: ReadonlyArray<{ value: RecordIncomeKind; label: string }>;
  onKindChange: (kind: RecordIncomeKind) => void;
  set: <K extends keyof RecordIncomeDraft>(field: K, value: RecordIncomeDraft[K]) => void;
}

const RecordIncomeFieldset = ({
  kind,
  draft,
  errors,
  amountLabel,
  kindOptions,
  onKindChange,
  set,
}: RecordIncomeFieldsetProps) => {
  const isNonCash = kind === 'securities' || kind === 'in_kind';
  return (
    <>
      <SelectField
        id="record-income-kind"
        label="What kind of gift"
        value={kind}
        onChange={(value) => onKindChange(value as RecordIncomeKind)}
        options={kindOptions}
        placeholder="Check or cash"
      />

      <TextField
        id="record-income-amount"
        label={amountLabel}
        value={String(draft.amount ?? '')}
        onChange={(value) => set('amount', value)}
        error={errors.amount}
        inputMode="decimal"
        placeholder="0.00"
      />

      <Field id="record-income-date" label="Date received" error={errors.receivedDate}>
        <DatePicker
          id="record-income-date"
          aria-label="Date received"
          value={String(draft.receivedDate ?? '')}
          onChange={(value) => set('receivedDate', value)}
        />
      </Field>

      <TextField
        id="record-income-donor"
        label={kind === 'daf' ? 'Sponsor or fund name' : 'Who gave it'}
        value={draft.donorName ?? ''}
        onChange={(value) => set('donorName', value)}
        hint="Leave blank for an anonymous gift. Nothing is invented when this is empty."
        placeholder={kind === 'daf' ? 'Fidelity Charitable' : ''}
      />

      <CheckboxField
        id="record-income-org"
        label="This giver is an organization, not a person"
        checked={Boolean(draft.isOrganization)}
        onChange={(checked) => set('isOrganization', checked)}
      />

      {kind === 'mail' && (
        <TextField
          id="record-income-check"
          label="Check number"
          value={draft.checkNumber ?? ''}
          onChange={(value) => set('checkNumber', value)}
          hint="Optional, and worth keeping: it is what reconciles this against the deposit."
        />
      )}

      {kind === 'in_kind' && (
        <SelectField
          id="record-income-category"
          label="What was donated"
          value={draft.noncashCategory ?? ''}
          onChange={(value) => set('noncashCategory', value)}
          options={IN_KIND_CATEGORIES}
          error={errors.noncashCategory}
        />
      )}

      {isNonCash && (
        <>
          <SelectField
            id="record-income-technique"
            label="How you valued it"
            value={draft.valuationTechnique ?? ''}
            onChange={(value) => set('valuationTechnique', value)}
            options={VALUATION_TECHNIQUES[kind].map((technique) => ({
              value: technique,
              label: technique,
            }))}
            error={errors.valuationTechnique}
            hint="Required on non-cash gifts, and disclosed in your financial statements."
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.7rem' }}>
            <TextField
              id="record-income-quantity"
              label="How many"
              value={String(draft.quantity ?? '')}
              onChange={(value) => set('quantity', value)}
              inputMode="decimal"
            />
            <TextField
              id="record-income-unit"
              label="Unit"
              value={draft.unitOfMeasure ?? ''}
              onChange={(value) => set('unitOfMeasure', value)}
              placeholder={kind === 'securities' ? 'shares' : 'pounds, hours, meals'}
            />
          </div>
          <SelectField
            id="record-income-policy"
            label="What you did with it"
            value={draft.monetizationPolicy ?? ''}
            onChange={(value) => set('monetizationPolicy', value)}
            options={MONETIZATION_POLICIES}
            error={errors.monetizationPolicy}
            placeholder="Not stated"
          />
        </>
      )}

      <TextField
        id="record-income-fund"
        label="Fund"
        value={draft.fund ?? ''}
        onChange={(value) => set('fund', value)}
        hint="Optional. Naming a restricted fund here is what keeps the restriction split honest."
      />

      <TextAreaField
        id="record-income-note"
        label="Note"
        value={draft.note ?? ''}
        onChange={(value) => set('note', value)}
      />
    </>
  );
};

export default RecordIncomeFieldset;
