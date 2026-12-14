import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { CompliancePageDataValue } from '../data/compliancePageContext';
import { compliancePageFixture } from '../data/compliancePageFixture';
import { VERIFICATION_CARD } from './trustAndRecordCards';
import { useVerificationExpandedModel } from './verificationExpandedModel';

const ctx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: VERIFICATION_CARD.card,
  visibility,
  readOnlyActor: false,
  collapse: vi.fn(),
  open: vi.fn(),
});

const wrap =
  (data = compliancePageFixture()) =>
  ({ children }: { children: ReactNode }) =>
    createElement(CompliancePageDataValue, { value: data, children });

describe('verificationExpandedModel', () => {
  it('returns dossier-split verification steps and hides draft action at summary visibility', () => {
    const { result } = renderHook(() => useVerificationExpandedModel(ctx('full')), {
      wrapper: wrap(),
    });
    expect(result.current.items.length).toBeGreaterThan(0);

    const summary = renderHook(() => useVerificationExpandedModel(ctx('summary')), {
      wrapper: wrap(),
    });
    expect(summary.result.current.headerActions ?? []).toEqual([]);
  });
});
