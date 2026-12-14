import React from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import { OPERATOR_ROLE_COPY } from '@lib/operatorRole';
import type { Seat } from './routingModel';

/** The value a picker uses for "nobody", since a select cannot carry null. */
export const NO_SEAT = '__nobody__';
/** The approver picker's extra choice: the owner does it without a second signature. */
export const NO_APPROVAL = '__no_approval__';

export interface SeatPickerProps {
  id: string;
  label: string;
  value: string | null;
  seats: Seat[];
  /**
   * Approver pickers hold the floor: a seat whose person cannot decide routed
   * work is listed (so the org sees why) but cannot be chosen.
   */
  role: 'owner' | 'approver' | 'backup';
  /** Approver pickers only: true when the route currently needs no approval. */
  noApproval?: boolean;
  disabled?: boolean;
  onChange: (next: { seatId: string | null; noApproval: boolean }) => void;
}

const seatLabel = (seat: Seat, role: SeatPickerProps['role']): string => {
  const who = seat.personName
    ? `${seat.personName} · ${seat.title}`
    : `${seat.title} · seat vacant`;
  if (role !== 'approver' || !seat.personName) return who;
  const approvalRole = seat.approvalRole ? OPERATOR_ROLE_COPY[seat.approvalRole].label : null;
  return seat.canDecide ? `${who} (${approvalRole})` : `${who} (can't approve yet)`;
};

export function SeatPicker({
  id,
  label,
  value,
  seats,
  role,
  noApproval = false,
  disabled = false,
  onChange,
}: SeatPickerProps): JSX.Element {
  const options = [
    ...(role === 'approver' ? [{ value: NO_APPROVAL, label: 'No approval needed' }] : []),
    { value: NO_SEAT, label: role === 'owner' ? 'No one yet' : 'No one' },
    ...seats.map((seat) => ({
      value: seat.id,
      label: seatLabel(seat, role),
      disabled: role === 'approver' && !seat.canDecide,
    })),
  ];
  const current = role === 'approver' && noApproval ? NO_APPROVAL : (value ?? NO_SEAT);
  return (
    <CustomSelect
      id={id}
      aria-label={label}
      value={current}
      options={options}
      disabled={disabled}
      variant="inline"
      style={{ width: '100%', minWidth: 0 }}
      onChange={(e) => {
        const next = e.target.value;
        if (next === NO_APPROVAL) onChange({ seatId: null, noApproval: true });
        else if (next === NO_SEAT) onChange({ seatId: null, noApproval: false });
        else onChange({ seatId: next, noApproval: false });
      }}
    />
  );
}
