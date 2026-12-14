import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import type { ApprovalEvent, PackageVersion } from '@api';
import { buildGateReason, useSubmissionGateReadiness } from './useSubmissionGateReadiness';

const { mockListVersions, mockListApprovals } = vi.hoisted(() => ({
  mockListVersions: vi.fn(),
  mockListApprovals: vi.fn(),
}));

vi.mock('@api', () => ({
  grantPackageVersionsApi: {
    listForApplication: (id: string) => mockListVersions(id),
  },
  grantApprovalsApi: {
    listForApplication: (id: string) => mockListApprovals(id),
  },
}));

function makeEvent(
  role: ApprovalEvent['reviewerRole'],
  decision: ApprovalEvent['decision'],
): ApprovalEvent {
  return {
    id: `${role}-${decision}`,
    applicationId: 'app-1',
    reviewerRole: role,
    decision,
    note: '',
    actorId: 'u-1',
    orderIndex: 0,
    createdAt: '2026-10-01T00:00:00Z',
  };
}

const sampleVersion: PackageVersion = {
  id: 'ver-1',
  applicationId: 'app-1',
  version: 1,
  packageHash: 'abcd1234',
  lockedBy: 'u-1',
  lockedAt: '2026-10-01T00:00:00Z',
  answersSnapshot: null,
  approvalSummary: { readiness: 'approved' },
  orderIndex: 0,
  createdAt: '2026-10-01T00:00:00Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  mockListVersions.mockResolvedValue({ data: [], error: null });
  mockListApprovals.mockResolvedValue({ data: [], error: null });
});

describe('useSubmissionGateReadiness', () => {
  it('skips API reads and returns empty arrays when applicationId is empty', () => {
    const { result } = renderHook(() => useSubmissionGateReadiness(''));
    expect(result.current.versions).toEqual([]);
    expect(result.current.events).toEqual([]);
    expect(result.current.gateLoadError).toBeNull();
    expect(mockListVersions).not.toHaveBeenCalled();
    expect(mockListApprovals).not.toHaveBeenCalled();
  });

  it('loads locked package versions and approval events for an application', async () => {
    mockListVersions.mockResolvedValue({ data: [sampleVersion], error: null });
    mockListApprovals.mockResolvedValue({
      data: [makeEvent('grants_lead', 'approved')],
      error: null,
    });

    const { result } = renderHook(() => useSubmissionGateReadiness('app-1'));

    await waitFor(() => expect(result.current.versions).toHaveLength(1));
    expect(result.current.versions[0]?.id).toBe('ver-1');
    expect(result.current.events).toHaveLength(1);
    expect(result.current.gateLoadError).toBeNull();
  });

  it('surfaces API read errors on versions or approvals without crashing', async () => {
    mockListVersions.mockResolvedValue({
      data: [],
      error: { message: 'Versions read blocked by RLS' },
    });
    mockListApprovals.mockResolvedValue({
      data: [],
      error: { message: 'Approvals read failed' },
    });

    const { result } = renderHook(() => useSubmissionGateReadiness('app-2'));

    await waitFor(() => expect(result.current.gateLoadError).toBe('Versions read blocked by RLS'));
    expect(result.current.versions).toEqual([]);
    expect(result.current.events).toEqual([]);
  });

  it('captures rejected promises in gateLoadError', async () => {
    mockListVersions.mockRejectedValue(new Error('Network offline'));

    const { result } = renderHook(() => useSubmissionGateReadiness('app-3'));

    await waitFor(() => expect(result.current.gateLoadError).toBe('Network offline'));
  });
});

describe('buildGateReason', () => {
  it('returns crisp gate explanations across org, error, zero-events, approval, and lock states', () => {
    expect(
      buildGateReason({
        nonprofitId: null,
        gateLoadError: null,
        events: [],
        readiness: 'approved',
        hasVersion: true,
      }),
    ).toMatch(/Select an organization/);

    expect(
      buildGateReason({
        nonprofitId: 'org-1',
        gateLoadError: 'Timeout',
        events: [],
        readiness: 'approved',
        hasVersion: true,
      }),
    ).toBe('Approval readiness could not be verified: Timeout');

    expect(
      buildGateReason({
        nonprofitId: 'org-1',
        gateLoadError: null,
        events: [],
        readiness: 'pending',
        hasVersion: true,
      }),
    ).toMatch(/Named human sign-off in Review and Approval is required/);

    expect(
      buildGateReason({
        nonprofitId: 'org-1',
        gateLoadError: null,
        events: [makeEvent('finance', 'changes_requested')],
        readiness: 'changes_requested',
        hasVersion: true,
      }),
    ).toMatch(/A reviewer requested changes/);

    expect(
      buildGateReason({
        nonprofitId: 'org-1',
        gateLoadError: null,
        events: [makeEvent('grants_lead', 'approved')],
        readiness: 'pending',
        hasVersion: true,
      }),
    ).toMatch(/All required reviewer roles must approve/);

    expect(
      buildGateReason({
        nonprofitId: 'org-1',
        gateLoadError: null,
        events: [makeEvent('executive', 'approved')],
        readiness: 'approved',
        hasVersion: false,
      }),
    ).toMatch(/Lock an approved package version/);

    expect(
      buildGateReason({
        nonprofitId: 'org-1',
        gateLoadError: null,
        events: [makeEvent('executive', 'approved')],
        readiness: 'approved',
        hasVersion: true,
      }),
    ).toBeNull();
  });
});
