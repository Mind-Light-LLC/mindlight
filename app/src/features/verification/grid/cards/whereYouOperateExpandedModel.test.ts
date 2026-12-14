import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { CompliancePageDataValue } from '../data/compliancePageContext';
import { compliancePageFixture } from '../data/compliancePageFixture';
import { WHERE_YOU_OPERATE_CARD } from './postureCards';
import { useWhereYouOperateExpandedModel } from './whereYouOperateExpandedModel';

const ctx = (visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext => ({
  card: WHERE_YOU_OPERATE_CARD.card,
  visibility,
  readOnlyActor: false,
  collapse: vi.fn(),
  open: vi.fn(),
});

const wrap =
  (data = compliancePageFixture()) =>
  ({ children }: { children: ReactNode }) =>
    createElement(CompliancePageDataValue, { value: data, children });

describe('whereYouOperateExpandedModel', () => {
  it('returns state registration dossier items and hides write actions at summary visibility', () => {
    const { result } = renderHook(() => useWhereYouOperateExpandedModel(ctx('full')), {
      wrapper: wrap(),
    });
    expect(result.current.items.length).toBeGreaterThan(0);

    const summary = renderHook(() => useWhereYouOperateExpandedModel(ctx('summary')), {
      wrapper: wrap(),
    });
    expect(summary.result.current.headerActions ?? []).toEqual([]);
  });
});
