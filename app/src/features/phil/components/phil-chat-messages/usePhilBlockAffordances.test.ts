import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { PhilCard } from '@/types/philEnvelope';
import type { PhilMessage } from '../../types';

const saveDiscoveredGrantOpportunity = vi.fn(async () => ({
  status: 'saved' as const,
  id: 'g1',
  program: 'Family Housing Fund',
}));

vi.mock('@api', () => ({
  saveDiscoveredGrantOpportunity: (...args: unknown[]) =>
    (saveDiscoveredGrantOpportunity as (...a: unknown[]) => unknown)(...args),
}));
vi.mock('../../hooks/useSetupStepAction', () => ({ useSetupStepAction: () => vi.fn() }));

import { usePhilBlockAffordances } from './usePhilBlockAffordances';

const card: PhilCard = {
  id: 'grant-opportunity-a.example/apply',
  kind: 'grant_opportunity',
  title: 'Funder A',
  data: { program: 'Family Housing Fund', sourceUrl: 'https://a.example/apply', awardsCount: 12 },
};

const msg = { id: 'm1', role: 'assistant', content: '' } as unknown as PhilMessage;

describe('usePhilBlockAffordances save', () => {
  it('persists the whole card through the api instead of seeding a chat message', async () => {
    const onExecuteUiAction = vi.fn();
    const { result } = renderHook(() =>
      usePhilBlockAffordances({ msg, nonprofitId: 'np-1', onExecuteUiAction }),
    );
    const outcome = await (result.current.onSaveGrantOpportunity(
      card,
    ) as unknown as Promise<unknown>);
    expect(saveDiscoveredGrantOpportunity).toHaveBeenCalledWith('np-1', card);
    expect(outcome).toEqual({ status: 'saved', id: 'g1', program: 'Family Housing Fund' });
    expect(onExecuteUiAction).not.toHaveBeenCalled();
  });

  it('refuses to save without a workspace and says why', async () => {
    saveDiscoveredGrantOpportunity.mockClear();
    const { result } = renderHook(() =>
      usePhilBlockAffordances({ msg, nonprofitId: null, onExecuteUiAction: vi.fn() }),
    );
    const outcome = await (result.current.onSaveGrantOpportunity(
      card,
    ) as unknown as Promise<unknown>);
    expect(saveDiscoveredGrantOpportunity).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({ status: 'error' });
  });
});
