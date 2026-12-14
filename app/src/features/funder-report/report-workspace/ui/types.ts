import type { DocumentTheme, ReportSnapshot, SavedReportRevision } from '@features/artifacts';

export interface ReportWorkspaceProps {
  nonprofitId: string;
  organizationName: string;
  actorId: string;
  initialReportId?: string | null;
  onDirtyChange?(dirty: boolean): void;
}
export interface SetupFields {
  grantId: string;
  periodStart: string;
  periodEnd: string;
  recipient: string;
  dueOn: string;
  preparer: string;
  reviewer: string;
  currency: string;
  currencyConfirmed: boolean;
  awardConfirmed: boolean;
  recipientRequirementsConfirmed: boolean;
  activities: string;
  challenges: string;
  omitLogo: boolean;
  useConfiguredLogo: boolean;
  fallbackBrandConfirmed: boolean;
}
export const initialSetup: SetupFields = {
  grantId: '',
  periodStart: '',
  periodEnd: '',
  recipient: '',
  dueOn: '',
  preparer: '',
  reviewer: '',
  currency: '',
  currencyConfirmed: false,
  awardConfirmed: false,
  recipientRequirementsConfirmed: false,
  activities: '',
  challenges: '',
  omitLogo: false,
  useConfiguredLogo: false,
  fallbackBrandConfirmed: false,
};
export interface GrantChoice {
  id: string;
  title: string;
  funder: string;
}
export interface NewReportProps extends ReportWorkspaceProps {
  theme: DocumentTheme;
  brandError: boolean;
  awardedGrantIds: readonly string[];
  onSaved(revision: SavedReportRevision): void;
}
export interface PreparedDraft {
  doc: ReportSnapshot;
  issues: string[];
}
