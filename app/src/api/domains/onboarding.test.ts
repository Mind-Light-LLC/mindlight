import { beforeEach, describe, expect, it, vi } from 'vitest';
import { onboardingApi, type DayOneBrief } from './onboarding';

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('../client', () => ({ api: { invoke: mocks.invoke } }));
vi.mock('./onboardingRecovery', () => ({ onboardingRecoveryApi: {} }));

const sourced = <T>(value: T, source: DayOneBrief['officer']['source'], detail: string | null) => ({
  value,
  source,
  detail,
});

const brief: DayOneBrief = {
  identity: {
    ein: sourced('47-1820934', 'registry', null),
    name: sourced('Rivertown Youth Collective', 'registry', null),
    location: sourced('Portland, OR', 'registry', null),
    is501c3: sourced(true, 'registry', null),
    nteeCode: sourced('O50', 'registry', null),
    mission: sourced('Youth programs.', 'website', 'https://rivertown.example/about'),
    websiteUrl: sourced('https://rivertown.example', 'registry', null),
  },
  programs: [],
  finances: sourced(null, 'none', null),
  officer: sourced(
    { name: 'Alex Fixture', title: 'Executive Director' },
    'form_990',
    'Form 990 FY2024, Part VII',
  ),
  contactEmail: sourced('hello@rivertown.example', 'website', 'https://rivertown.example/contact'),
  gaps: ['No Form 990 on the public record'],
};

describe('onboardingApi.dayOneBrief', () => {
  beforeEach(() => mocks.invoke.mockReset());

  it('posts the day-one-brief action with the identifiers it was given', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: brief, error: null });
    const result = await onboardingApi.dayOneBrief({
      ein: '47-1820934',
      websiteUrl: 'https://rivertown.example',
      nonprofitId: 'np-1',
    });
    expect(mocks.invoke).toHaveBeenCalledWith('onboarding-orchestrate', {
      action: 'day-one-brief',
      ein: '47-1820934',
      websiteUrl: 'https://rivertown.example',
      nonprofitId: 'np-1',
    });
    expect(result.data?.officer.value?.name).toBe('Alex Fixture');
    expect(result.error).toBeNull();
  });

  it('passes the error envelope through untouched instead of throwing', async () => {
    const error = new Error('ein or websiteUrl is required');
    mocks.invoke.mockResolvedValueOnce({ data: null, error });
    const result = await onboardingApi.dayOneBrief({ ein: null, websiteUrl: null });
    expect(result).toEqual({ data: null, error });
  });
});
