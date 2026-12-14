import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Beneficiary } from '../hooks/useBeneficiaries';
import {
  buildBeneficiaryRowProps,
  formatBeneficiaryName,
  formatEnrolledDate,
  StatusDot,
} from './BeneficiaryTableRow';

const person = (overrides: Partial<Beneficiary> = {}): Beneficiary =>
  ({ id: 'b1', first_name: 'Ada', last_name: 'Lovelace', ...overrides }) as Beneficiary;

describe('BeneficiaryTableRow helpers', () => {
  it('formats names and enrollment dates', () => {
    expect(formatBeneficiaryName(person())).toBe('Ada Lovelace');
    expect(formatBeneficiaryName(person({ last_name: undefined }))).toBe('Ada');
    expect(formatEnrolledDate(undefined)).toBe('-');
    expect(formatEnrolledDate('2024-03-15T12:00:00Z')).toContain('2024');
  });

  it('renders the status dot label', () => {
    render(<StatusDot status="active" />);
    expect(screen.getByText('active')).toBeTruthy();
  });

  it('builds a compact table row without metadata', () => {
    const select = vi.fn();
    const props = buildBeneficiaryRowProps(person(), 'table', true, vi.fn(), select);
    expect(props.title).toBe('Ada Lovelace');
    expect(props.metadata).toBeUndefined();
    expect(props['aria-label']).toBe('Open case for Ada Lovelace');
    props.onClick?.({} as never);
    expect(select).toHaveBeenCalledTimes(1);
  });

  it('builds a full row with status, metadata, and a remove action', () => {
    const remove = vi.fn();
    const props = buildBeneficiaryRowProps(
      person({ status: 'graduated', city: 'Oakland', state: 'CA', programs: ['Youth'] }),
      'rows',
      true,
      remove,
    );
    expect(props.status).toEqual({ variant: 'info', label: 'graduated' });
    expect(props.metadata?.find((m) => m.label === 'Location')?.value).toBe('Oakland, CA');
    render(<>{props.trailing}</>);
    screen.getByLabelText('Remove Ada Lovelace from roster').click();
    expect(remove).toHaveBeenCalledWith('b1');
  });

  it('maps statuses and hides the remove action without permission', () => {
    const variant = (status?: string) =>
      buildBeneficiaryRowProps(person({ status }), 'rows', false, vi.fn()).status?.variant;
    expect(variant('active')).toBe('success');
    expect(variant('waitlisted')).toBe('warning');
    expect(variant(undefined)).toBe('neutral');
    expect(buildBeneficiaryRowProps(person(), 'rows', false, vi.fn()).trailing).toBeUndefined();
  });
});
