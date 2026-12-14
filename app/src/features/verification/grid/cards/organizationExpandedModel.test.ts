import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { CompliancePageDataValue } from '../data/compliancePageContext';
import { compliancePageFixture } from '../data/compliancePageFixture';
import { ORGANIZATION_CARD } from './trustAndRecordCards';
import { useOrganizationExpandedModel } from './organizationExpandedModel';

const ctx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: ORGANIZATION_CARD.card,
  visibility,
  readOnlyActor: false,
  collapse: vi.fn(),
  open: vi.fn(),
});

const wrap =
  (data = compliancePageFixture()) =>
  ({ children }: { children: ReactNode }) =>
    createElement(CompliancePageDataValue, { value: data, children });

describe('organizationExpandedModel', () => {
  it('returns dossier-split organization assertions and hides actions at summary visibility', () => {
    const { result } = renderHook(() => useOrganizationExpandedModel(ctx('full')), {
      wrapper: wrap(),
    });
    expect(result.current.items.length).toBeGreaterThan(0);

    const summary = renderHook(() => useOrganizationExpandedModel(ctx('summary')), {
      wrapper: wrap(),
    });
    expect(summary.result.current.detail?.actions ?? []).toEqual([]);
  });
});
