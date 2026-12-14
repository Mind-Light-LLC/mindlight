import type { GrantReportLoadResult } from '@api';
import type { ReportMetadata, ReportSnapshot, ReportTemplateSnapshot } from '@features/artifacts';

export interface GrantReportSnapshotSetup {
  nonprofitId: string;
  grantId: string;
  organizationName: string;
  periodStart: string;
  periodEnd: string;
  recipient: string;
  dueOn: string | null;
  preparer: string;
  reviewer: string;
  actorId: string;
  confirmedAt: string;
  currency: string;
  singleCurrencyConfirmed: boolean;
  recipientRequirementsConfirmed: boolean;
  knownSourceCurrencies?: readonly string[];
  narrative: { activities: string; challenges: string };
  template: ReportTemplateSnapshot;
}
export interface GrantReportSnapshotRequest {
  artifactId: string;
  loaded: GrantReportLoadResult;
  setup: GrantReportSnapshotSetup;
  brand: ReportMetadata['brand'];
}
export interface GrantReportSnapshotResult {
  doc: ReportSnapshot | null;
  issues: string[];
}
