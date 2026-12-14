import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { EligibilityGridProvider } from './eligibilityGridContext';
import {
  ASSURANCE_TIERS_CARD,
  PROGRAM_RULE_PACKS_CARD,
  VERIFICATION_QUEUE_CARD,
  WAITING_FOR_APPROVAL_CARD,
} from './queueAndAssuranceCards';
import {
  useAssuranceTiersExpandedModel,
  useProgramRulePacksExpandedModel,
  useVerificationQueueExpandedModel,
  useWaitingForApprovalExpandedModel,
} from './queueAndAssuranceExpanded';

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

describe('queueAndAssuranceExpanded', () => {
  it('returns zero-state models safely when overview is not loaded yet', () => {
    expect(
      renderHook(() => useVerificationQueueExpandedModel(ctx(VERIFICATION_QUEUE_CARD.card)), {
        wrapper: wrap,
      }).result.current.zeroLine,
    ).toBeTruthy();
    expect(
      renderHook(() => useWaitingForApprovalExpandedModel(ctx(WAITING_FOR_APPROVAL_CARD.card)), {
        wrapper: wrap,
      }).result.current.zeroLine,
    ).toBeTruthy();
    expect(
      renderHook(() => useAssuranceTiersExpandedModel(ctx(ASSURANCE_TIERS_CARD.card)), {
        wrapper: wrap,
      }).result.current.zeroLine,
    ).toBeTruthy();
    expect(
      renderHook(() => useProgramRulePacksExpandedModel(ctx(PROGRAM_RULE_PACKS_CARD.card)), {
        wrapper: wrap,
      }).result.current.zeroLine,
    ).toBeTruthy();
  });
});
