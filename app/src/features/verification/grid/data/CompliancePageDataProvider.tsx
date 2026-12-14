/**
 * One read for every card on the Compliance card page. The provider calls today's hooks
 * once (the workspace's organization row, the session and profile, the verification read
 * and the obligation engine), as the Compliance tabs call them, and reads the organization's
 * record once through `orgAssertionsApi`, only while the record model's dark gate is on.
 * Cards read the result through `useCompliancePageData`. The provider itself writes nothing.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { orgAssertionsApi, type OrgAssertionRow } from '@api';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { useAwardReportObligations } from '../../compliance/useAwardReportObligations';
import { useCompliancePosture } from '../../compliance/useCompliancePosture';
import { useVerificationSurfaceData } from '../../hooks/useVerificationSurfaceData';
import { CompliancePageDataValue } from './compliancePageContext';
import {
  identityOf,
  isOrgVerified,
  obligationsRead,
  readOf,
  type CompliancePageData,
  type ComplianceRead,
} from './compliancePageData';

export { useCompliancePageData } from './compliancePageContext';

type Loose = Record<string, unknown> | null;

interface OrgRecordRead {
  rows: OrgAssertionRow[];
  read: ComplianceRead;
  reload: () => void;
}

const NO_ROWS: OrgAssertionRow[] = [];
const RECORD_FAILED = 'Could not load the organization record.';

/**
 * The record's facts, as Settings reads them (`listOrgRecordFacts`), and only while the
 * dark gate is on: off, nothing is read and the read stands ready and empty.
 */
function useOrgRecordFacts(nonprofitId: string | null, enabled: boolean): OrgRecordRead {
  const [rows, setRows] = useState<OrgAssertionRow[]>(NO_ROWS);
  const [loading, setLoading] = useState(Boolean(enabled && nonprofitId));
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!enabled || !nonprofitId) {
      setRows(NO_ROWS);
      setLoading(false);
      setError(null);
      return undefined;
    }
    let live = true;
    setLoading(true);
    setError(null);
    orgAssertionsApi
      .listOrgRecordFacts(nonprofitId)
      .then(({ data, error: failure }) => {
        if (!live) return;
        if (failure) setError(failure.message || RECORD_FAILED);
        else setRows(data ?? NO_ROWS);
        setLoading(false);
      })
      .catch((failure: unknown) => {
        if (!live) return;
        setError(failure instanceof Error ? failure.message : RECORD_FAILED);
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [enabled, nonprofitId, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { rows, read: readOf(loading, error), reload };
}

const named = (row: Loose, key: string): string | null => {
  const value = row?.[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
};

export function CompliancePageDataProvider({ children }: { children: ReactNode }) {
  const { nonprofit, canManageOrganizationSettings } = useWorkspaceData();
  const workspace = useWorkspace() as {
    isDemoMode?: boolean;
    isWorkspaceReadOnly?: boolean;
    orgRecordModelV2Enabled?: boolean;
  } | null;
  const { user } = useAuth() as { user?: Loose };
  const { profile } = useProfile();

  const org = (nonprofit as Loose) ?? null;
  const nonprofitId = named(org, 'id');
  const identity = identityOf(user, profile);
  const surface = useVerificationSurfaceData(org);
  // The name stored beside an approval, as the tabs choose it. The hook falls back itself.
  const posture = useCompliancePosture(org, {
    userId: named(user ?? null, 'id'),
    displayName: named(profile, 'full_name') ?? named(profile, 'name') ?? identity.email,
  });
  const orgRecordVisible = workspace?.orgRecordModelV2Enabled === true;
  const record = useOrgRecordFacts(nonprofitId, orgRecordVisible);
  const awardReports = useAwardReportObligations(nonprofitId);

  const value: CompliancePageData = {
    nonprofitId,
    nonprofit: org,
    identity,
    orgVerified: isOrgVerified(surface.model.status),
    model: surface.model,
    mapPresence: surface.mapPresence,
    posture: posture.posture,
    unreadableSources: posture.unreadableSources,
    orgRecordVisible,
    orgFacts: record.rows,
    awardReports: awardReports.slice,
    reads: {
      obligations: obligationsRead(posture.loading, posture.posture),
      listing: readOf(
        surface.loading,
        surface.presenceFailed ? 'Could not check the public listing.' : null,
      ),
      orgRecord: record.read,
    },
    canAct:
      canManageOrganizationSettings && !workspace?.isDemoMode && !workspace?.isWorkspaceReadOnly,
    bodies: { posture, surface },
    retry: () => {
      posture.refresh();
      record.reload();
      awardReports.reload();
    },
  };
  return <CompliancePageDataValue value={value}>{children}</CompliancePageDataValue>;
}
