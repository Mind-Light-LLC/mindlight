/**
 * The HMIS CSV export manifest: which files a conforming export contains.
 *
 * Source: HUD, "HMIS CSV Format Specifications", Version 1.0, released October
 * 2025, aligned to the FY 2026 HMIS Data Standards, effective for reporting
 * beginning 2026-10-01.
 *
 * ── Why this is worth building before any vendor connector ───────────────────
 *
 * Every HMIS in the country must be able to emit this. It is not one vendor's
 * API, it is a federal requirement, so one reader reaches Clarity, ClientTrack,
 * Eccovia, AWARDS and everything else that has to pass HUD certification. Of the
 * six case-management systems a food bank or human services agency actually
 * runs on, this is the only one where building once unlocks a category rather
 * than a logo.
 *
 * ── The XML correction ───────────────────────────────────────────────────────
 *
 * Earlier planning in this program described the target as "HMIS CSV/XML". The
 * FY2026 spec's own revision table records that references to the XML
 * specification were REMOVED because XML was deprecated as of the FY2024 Data
 * Standards. There is no XML path to build. CSV is the whole surface.
 */

/** The four groups the specification organizes its files into. */
export type HmisFileGroup = 'export' | 'project_descriptor' | 'client' | 'enrollment';

export interface HmisFileDef {
  /** Exact filename. Case matters: headers and names are case-sensitive. */
  name: string;
  group: HmisFileGroup;
  /** The specification's unique identifier for a row in this file. */
  primaryKey: string;
  /** Whether an export is malformed without it. Only Export.csv is absolute. */
  required: boolean;
  /**
   * Whether rows in this file describe an identified human being.
   *
   * This is the field the envelope reader keys its refusal on. It is recorded
   * per file rather than inferred, because "does this carry PII" is a judgment
   * that should be reviewable in one place rather than rediscovered per import.
   */
  clientLevel: boolean;
}

/**
 * Every file the FY2026 specification defines, in document order.
 *
 * `required` is true only for Export.csv, which the spec states is "always
 * required" with "one and only one record". The rest are conditionally present:
 * an export scoped to project descriptors legitimately carries no Client.csv,
 * and treating an absent file as an error would reject a valid export.
 */
export const HMIS_FILES: readonly HmisFileDef[] = Object.freeze([
  {
    name: 'Export.csv',
    group: 'export',
    primaryKey: 'ExportID',
    required: true,
    clientLevel: false,
  },

  {
    name: 'Organization.csv',
    group: 'project_descriptor',
    primaryKey: 'OrganizationID',
    required: false,
    clientLevel: false,
  },
  {
    name: 'User.csv',
    group: 'project_descriptor',
    primaryKey: 'UserID',
    required: false,
    clientLevel: false,
  },
  {
    name: 'Project.csv',
    group: 'project_descriptor',
    primaryKey: 'ProjectID',
    required: false,
    clientLevel: false,
  },
  {
    name: 'Funder.csv',
    group: 'project_descriptor',
    primaryKey: 'FunderID',
    required: false,
    clientLevel: false,
  },
  {
    name: 'ProjectCoC.csv',
    group: 'project_descriptor',
    primaryKey: 'ProjectCoCID',
    required: false,
    clientLevel: false,
  },
  {
    name: 'Affiliation.csv',
    group: 'project_descriptor',
    primaryKey: 'AffiliationID',
    required: false,
    clientLevel: false,
  },
  {
    name: 'HMISParticipation.csv',
    group: 'project_descriptor',
    primaryKey: 'HMISParticipationID',
    required: false,
    clientLevel: false,
  },
  {
    name: 'CEParticipation.csv',
    group: 'project_descriptor',
    primaryKey: 'CEParticipationID',
    required: false,
    clientLevel: false,
  },
  {
    name: 'Inventory.csv',
    group: 'project_descriptor',
    primaryKey: 'InventoryID',
    required: false,
    clientLevel: false,
  },

  {
    name: 'Client.csv',
    group: 'client',
    primaryKey: 'PersonalID',
    required: false,
    clientLevel: true,
  },

  {
    name: 'Enrollment.csv',
    group: 'enrollment',
    primaryKey: 'EnrollmentID',
    required: false,
    clientLevel: true,
  },
  {
    name: 'Exit.csv',
    group: 'enrollment',
    primaryKey: 'ExitID',
    required: false,
    clientLevel: true,
  },
  {
    name: 'IncomeBenefits.csv',
    group: 'enrollment',
    primaryKey: 'IncomeBenefitsID',
    required: false,
    clientLevel: true,
  },
  {
    name: 'HealthAndDV.csv',
    group: 'enrollment',
    primaryKey: 'HealthAndDVID',
    required: false,
    clientLevel: true,
  },
  {
    name: 'EmploymentEducation.csv',
    group: 'enrollment',
    primaryKey: 'EmploymentEducationID',
    required: false,
    clientLevel: true,
  },
  {
    name: 'Disabilities.csv',
    group: 'enrollment',
    primaryKey: 'DisabilitiesID',
    required: false,
    clientLevel: true,
  },
  {
    name: 'Services.csv',
    group: 'enrollment',
    primaryKey: 'ServicesID',
    required: false,
    clientLevel: true,
  },
  {
    name: 'CurrentLivingSituation.csv',
    group: 'enrollment',
    primaryKey: 'CurrentLivingSitID',
    required: false,
    clientLevel: true,
  },
  {
    name: 'Assessment.csv',
    group: 'enrollment',
    primaryKey: 'AssessmentID',
    required: false,
    clientLevel: true,
  },
  {
    name: 'AssessmentQuestions.csv',
    group: 'enrollment',
    primaryKey: 'AssessmentQuestionID',
    required: false,
    clientLevel: true,
  },
  {
    name: 'AssessmentResults.csv',
    group: 'enrollment',
    primaryKey: 'AssessmentResultID',
    required: false,
    clientLevel: true,
  },
  {
    name: 'Event.csv',
    group: 'enrollment',
    primaryKey: 'EventID',
    required: false,
    clientLevel: true,
  },
  {
    name: 'YouthEducationStatus.csv',
    group: 'enrollment',
    primaryKey: 'YouthEducationStatusID',
    required: false,
    clientLevel: true,
  },
]);

const BY_NAME = new Map(HMIS_FILES.map((f) => [f.name, f]));

export function hmisFile(name: string): HmisFileDef | null {
  return BY_NAME.get(name) ?? null;
}

/** File names that carry identified people. Used by the envelope's refusal. */
export const CLIENT_LEVEL_FILES: readonly string[] = Object.freeze(
  HMIS_FILES.filter((f) => f.clientLevel).map((f) => f.name),
);

/**
 * Every file carries a `DateDeleted`, which the spec adds outside the Data
 * Dictionary specifically so a receiver doing delta refresh can retire rows
 * rather than only add them. A reader that ignores it turns every delta into an
 * append-only log that never forgets a deleted client, which for this data is a
 * retention problem and not merely a correctness one.
 */
export const SOFT_DELETE_COLUMN = 'DateDeleted';
