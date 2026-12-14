import { useEffect, useState } from 'react';
import {
  grantApprovalsApi,
  grantPackageVersionsApi,
  type ApprovalEvent,
  type PackageVersion,
} from '@api';

export function useSubmissionGateReadiness(applicationId: string): {
  versions: PackageVersion[];
  events: ApprovalEvent[];
  gateLoadError: string | null;
} {
  const [versions, setVersions] = useState<PackageVersion[]>([]);
  const [events, setEvents] = useState<ApprovalEvent[]>([]);
  const [gateLoadError, setGateLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!applicationId) {
      setVersions((prev) => (prev.length === 0 ? prev : []));
      setEvents((prev) => (prev.length === 0 ? prev : []));
      return undefined;
    }

    const listVersionsFn = (
      grantPackageVersionsApi as {
        listForApplication?: (
          id: string,
        ) => Promise<{ data: PackageVersion[]; error: { message: string } | null }>;
      }
    )?.listForApplication;
    const listApprovalsFn = (
      grantApprovalsApi as {
        listForApplication?: (
          id: string,
        ) => Promise<{ data: ApprovalEvent[]; error: { message: string } | null }>;
      }
    )?.listForApplication;

    setGateLoadError((prev) => (prev === null ? prev : null));
    void Promise.all([
      typeof listVersionsFn === 'function'
        ? listVersionsFn(applicationId)
        : Promise.resolve({ data: [] as PackageVersion[], error: null }),
      typeof listApprovalsFn === 'function'
        ? listApprovalsFn(applicationId)
        : Promise.resolve({ data: [] as ApprovalEvent[], error: null }),
    ])
      .then(([versionsRes, approvalsRes]) => {
        if (!active) return;
        if (versionsRes.error) {
          setGateLoadError(versionsRes.error.message);
          setVersions((prev) => (prev.length === 0 ? prev : []));
        } else {
          const nextV = Array.isArray(versionsRes.data) ? versionsRes.data : [];
          setVersions((prev) => (prev.length === 0 && nextV.length === 0 ? prev : nextV));
        }
        if (approvalsRes.error) {
          setGateLoadError((prev) => prev ?? approvalsRes.error?.message ?? null);
          setEvents((prev) => (prev.length === 0 ? prev : []));
        } else {
          const nextE = Array.isArray(approvalsRes.data) ? approvalsRes.data : [];
          setEvents((prev) => (prev.length === 0 && nextE.length === 0 ? prev : nextE));
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setGateLoadError(
            err instanceof Error ? err.message : 'Could not verify package lock status.',
          );
        }
      });

    return () => {
      active = false;
    };
  }, [applicationId]);

  return { versions, events, gateLoadError };
}

export function buildGateReason(params: {
  nonprofitId: string | null;
  gateLoadError: string | null;
  events: ApprovalEvent[];
  readiness: 'approved' | 'changes_requested' | 'pending';
  hasVersion: boolean;
}): string | null {
  if (!params.nonprofitId) return 'Select an organization before marking this grant submitted.';
  if (params.gateLoadError) {
    return `Approval readiness could not be verified: ${params.gateLoadError}`;
  }
  if (params.events.length === 0) {
    return 'Named human sign-off in Review and Approval is required before submitting.';
  }
  if (params.readiness === 'changes_requested') {
    return 'A reviewer requested changes. Re-approve and lock a new package version in Review and Approval first.';
  }
  if (params.readiness !== 'approved') {
    return 'All required reviewer roles must approve and lock the package in Review and Approval before marking submitted.';
  }
  if (!params.hasVersion) {
    return 'Lock an approved package version in Review and Approval before marking this grant submitted.';
  }
  return null;
}
