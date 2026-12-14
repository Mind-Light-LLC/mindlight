import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { EligibilityGridProvider } from './eligibilityGridContext';
import {
  ELIGIBILITY_PASSES_CARD,
  EMERGENCY_EXCEPTIONS_CARD,
  EXPIRING_PROOFS_CARD,
  SOURCES_CARD,
  WHAT_WE_KEEP_CARD,
} from './passesAndPrivacyCards';
import {
  useEligibilityPassesExpandedModel,
  useEmergencyExceptionsExpandedModel,
  useExpiringProofsExpandedModel,
  useSourcesExpandedModel,
  useWhatWeKeepExpandedModel,
} from './passesAndPrivacyExpanded';

const ctx = (card: ExpandedStencilContext['card']): ExpandedStencilContext => ({
  card,
  visibility: 'full',
  readOnlyActor: false,
  collapse: vi.fn(),
  open: vi.fn(),
});

const wrap = ({ children }: { children: ReactNode }) =>
  createElement(EligibilityGridProvider, {
    value: {
      state: 'ready',
      error: null,
      overview: null,
      canAct: true,
      approvingReceiptId: null,
      actionError: null,
      actionNotice: null,
      openSendLink: vi.fn(),
      approveReceipt: vi.fn(),
      retry: vi.fn(),
    },
    children,
  });

describe('passesAndPrivacyExpanded', () => {
  it('returns zero-state models safely when overview is not loaded yet', () => {
    expect(
      renderHook(() => useEligibilityPassesExpandedModel(ctx(ELIGIBILITY_PASSES_CARD.card)), {
        wrapper: wrap,
      }).result.current.zeroLine,
    ).toBeTruthy();
    expect(
      renderHook(() => useExpiringProofsExpandedModel(ctx(EXPIRING_PROOFS_CARD.card)), {
        wrapper: wrap,
      }).result.current.zeroLine,
    ).toBeTruthy();
    expect(
      renderHook(() => useEmergencyExceptionsExpandedModel(ctx(EMERGENCY_EXCEPTIONS_CARD.card)), {
        wrapper: wrap,
      }).result.current.zeroLine,
    ).toBeTruthy();
    expect(
      renderHook(() => useSourcesExpandedModel(ctx(SOURCES_CARD.card)), {
        wrapper: wrap,
      }).result.current.zeroLine,
    ).toBeTruthy();
    expect(
      renderHook(() => useWhatWeKeepExpandedModel(ctx(WHAT_WE_KEEP_CARD.card)), {
        wrapper: wrap,
      }).result.current.zeroLine,
    ).toBeTruthy();
  });
});
