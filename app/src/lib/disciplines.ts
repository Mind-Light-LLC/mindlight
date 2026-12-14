/**
 * The disciplines a nonprofit organizes its work around: development (grants and
 * institutional fundraising), donors (the individual giving relationship), events,
 * finances (money in and out), and programs (delivery and impact).
 *
 * The three Trail swim-lanes (`@features/trail` `TrailLaneId`) are a SUBSET of
 * these, not a mirror of them. The Trail draws three lanes because three lanes
 * fit on a canvas; a filing cabinet can carry more drawers than a diagram can
 * carry lanes. A co-located test asserts the subset relation holds, so a lane can
 * never name a discipline that does not exist. This module is the layer-neutral
 * home that both the data layer (`src/api`) and UI features import, so neither
 * has to depend on the Trail feature for the taxonomy.
 *
 * `classifyDiscipline` is the deterministic auto-filing rule: given the signals an
 * artifact or uploaded file already carries (its program-artifact type, the Phil
 * assistant that produced it, its soft domain tags, or an explicit user choice),
 * it returns the discipline to file the item under, or null when nothing is
 * conclusive (the caller then leaves it "unfiled" and can prompt for a pick or ask
 * Phil to label it). It reads no tier, payment, or partnership signal.
 */

export const DISCIPLINES = ['development', 'donors', 'events', 'finances', 'programs'] as const;

export type Discipline = (typeof DISCIPLINES)[number];

export const DISCIPLINE_LABEL: Record<Discipline, string> = {
  development: 'Development',
  donors: 'Donors',
  events: 'Events',
  finances: 'Finances',
  programs: 'Programs',
};

/** Accent color per discipline, for section headers and chips in the Library and beyond. */
export const DISCIPLINE_ACCENT: Record<Discipline, string> = {
  development: '#9b59b6',
  donors: '#d97706',
  events: '#0891b2',
  finances: '#059669',
  programs: '#2563eb',
};

/** Type guard: is an arbitrary string one of the disciplines? */
export function isDiscipline(value: string | null | undefined): value is Discipline {
  return typeof value === 'string' && (DISCIPLINES as readonly string[]).includes(value);
}

/**
 * Signals an item carries that can place it in a discipline. All optional; the
 * classifier uses the most authoritative present signal, in precedence order.
 */
export interface DisciplineSignals {
  /** An explicit, user- or Phil-chosen discipline. Wins over every inference. */
  explicit?: string | null;
  /** `program_artifacts.artifact_type` when the item is a program artifact. */
  artifactType?: string | null;
  /** The Phil assistant that produced or attached the item, e.g. 'grants'. */
  assistantKey?: string | null;
  /** Soft domain tags carried by Phil context assets, e.g. ['grants']. */
  domainTags?: readonly string[] | null;
}

/** `program_artifacts.artifact_type` to discipline. Cross-cutting types are omitted (null). */
const ARTIFACT_TYPE_DISCIPLINE: Record<string, Discipline> = {
  grant_proposal: 'development',
  grant_report: 'development',
  // A donor update is the donor relationship talking, not the grants desk.
  donor_update: 'donors',
  campaign_copy: 'development',
  partner_mou: 'development',
  marketing_material: 'development',
  budget: 'finances',
  program_page: 'programs',
  theory_of_change: 'programs',
  beneficiary_roster: 'programs',
  delivery_plan: 'programs',
  outcomes_scorecard: 'programs',
  me_plan: 'programs',
  impact_report: 'programs',
};

/** Phil `assistant_key` to discipline. Cross-cutting assistants (team) are omitted. */
const ASSISTANT_KEY_DISCIPLINE: Record<string, Discipline> = {
  grants: 'development',
  donors: 'donors',
  campaigns: 'development',
  events: 'events',
  financial: 'finances',
  programs: 'programs',
  volunteers: 'programs',
};

/** Soft domain tag to discipline. Only conclusive tags map; ambiguous ones are ignored. */
const TAG_DISCIPLINE: Record<string, Discipline> = {
  grants: 'development',
  campaigns: 'development',
  donors: 'donors',
  events: 'events',
  financial: 'finances',
  programs: 'programs',
};

/**
 * Deterministically file an item under a discipline from the signals it already
 * carries. Returns null when nothing is conclusive (leave it unfiled). Precedence:
 * explicit choice, then artifact type, then producing assistant, then domain tags.
 */
export function classifyDiscipline(signals: DisciplineSignals): Discipline | null {
  if (isDiscipline(signals.explicit)) return signals.explicit;

  const byArtifact = signals.artifactType
    ? ARTIFACT_TYPE_DISCIPLINE[signals.artifactType]
    : undefined;
  if (byArtifact) return byArtifact;

  const byAssistant = signals.assistantKey
    ? ASSISTANT_KEY_DISCIPLINE[signals.assistantKey]
    : undefined;
  if (byAssistant) return byAssistant;

  if (signals.domainTags) {
    for (const tag of signals.domainTags) {
      if (TAG_DISCIPLINE[tag]) return TAG_DISCIPLINE[tag];
    }
  }

  return null;
}

/**
 * The folder structure inside each discipline. An item lands directly in a
 * specific folder via `classifyFolder`; every discipline carries a `general`
 * catch-all for items that resolve to the discipline but not to a specific folder
 * (e.g. a raw upload). Folder ids are stable and unique within their discipline.
 */
export interface DisciplineFolderDef {
  id: string;
  label: string;
}

/** Catch-all folder id present in every discipline. */
export const DEFAULT_FOLDER_ID = 'general';

export const DISCIPLINE_FOLDERS: Record<Discipline, readonly DisciplineFolderDef[]> = {
  development: [
    { id: 'grant-proposals', label: 'Grant proposals' },
    { id: 'grant-reports', label: 'Grant reports' },
    { id: 'marketing-materials', label: 'Marketing materials' },
    { id: 'campaigns', label: 'Campaigns' },
    { id: 'partnerships', label: 'Partnerships' },
    { id: DEFAULT_FOLDER_ID, label: 'General' },
  ],
  // Donor relations moved here from development when Donors became its own
  // discipline. The folder id is unchanged, so a file already filed under
  // development/donor-relations resolves to development/general rather than
  // vanishing; nothing is lost, it just reads as unsorted until it is moved.
  donors: [
    { id: 'donor-relations', label: 'Donor relations' },
    { id: 'acknowledgements', label: 'Thank-yous and receipts' },
    { id: 'donor-reports', label: 'Donor reports' },
    { id: 'major-gifts', label: 'Major gifts' },
    { id: DEFAULT_FOLDER_ID, label: 'General' },
  ],
  events: [
    { id: 'run-of-show', label: 'Run of show' },
    { id: 'invitations', label: 'Invitations and promotion' },
    { id: 'ticketing', label: 'Ticketing and registration' },
    { id: 'vendors', label: 'Vendors and contracts' },
    { id: 'event-recaps', label: 'Recaps' },
    { id: DEFAULT_FOLDER_ID, label: 'General' },
  ],
  finances: [
    { id: 'budgets', label: 'Budgets' },
    { id: 'reports', label: 'Financial reports' },
    { id: DEFAULT_FOLDER_ID, label: 'General' },
  ],
  programs: [
    { id: 'program-pages', label: 'Program pages' },
    { id: 'strategy', label: 'Strategy' },
    { id: 'delivery', label: 'Delivery' },
    { id: 'beneficiaries', label: 'Beneficiaries' },
    { id: 'outcomes', label: 'Outcomes and M&E' },
    { id: 'impact', label: 'Impact reports' },
    { id: DEFAULT_FOLDER_ID, label: 'General' },
  ],
};

/** A resolved location: which discipline, and which folder within it. */
export interface DisciplineFolderPath {
  discipline: Discipline;
  folder: string;
  folderLabel: string;
}

/** Folder-level signals: the discipline signals plus an explicit folder pick. */
export interface DisciplineFolderSignals extends DisciplineSignals {
  /** A folder id the user chose explicitly; honored only if it exists in the discipline. */
  explicitFolder?: string | null;
}

/** `program_artifacts.artifact_type` to its specific discipline and folder. */
const ARTIFACT_TYPE_FOLDER: Record<string, { discipline: Discipline; folder: string }> = {
  grant_proposal: { discipline: 'development', folder: 'grant-proposals' },
  grant_report: { discipline: 'development', folder: 'grant-reports' },
  donor_update: { discipline: 'donors', folder: 'donor-relations' },
  campaign_copy: { discipline: 'development', folder: 'campaigns' },
  partner_mou: { discipline: 'development', folder: 'partnerships' },
  marketing_material: { discipline: 'development', folder: 'marketing-materials' },
  budget: { discipline: 'finances', folder: 'budgets' },
  program_page: { discipline: 'programs', folder: 'program-pages' },
  theory_of_change: { discipline: 'programs', folder: 'strategy' },
  delivery_plan: { discipline: 'programs', folder: 'delivery' },
  beneficiary_roster: { discipline: 'programs', folder: 'beneficiaries' },
  outcomes_scorecard: { discipline: 'programs', folder: 'outcomes' },
  me_plan: { discipline: 'programs', folder: 'outcomes' },
  impact_report: { discipline: 'programs', folder: 'impact' },
};

function findFolder(discipline: Discipline, folderId: string): DisciplineFolderDef | undefined {
  return DISCIPLINE_FOLDERS[discipline].find((f) => f.id === folderId);
}

/**
 * File an item directly into its specific folder within a discipline. Resolves the
 * discipline first (explicit choice, then artifact type, then the lighter assistant
 * and tag signals), then the folder: an explicit folder pick valid for that
 * discipline, else the artifact type's own folder, else the discipline's `general`
 * catch-all. Returns null only when no discipline can be determined (leave it
 * unfiled). Reads no tier, payment, or partnership signal.
 */
export function classifyFolder(signals: DisciplineFolderSignals): DisciplineFolderPath | null {
  let discipline: Discipline | null = isDiscipline(signals.explicit) ? signals.explicit : null;

  const mapped = signals.artifactType ? ARTIFACT_TYPE_FOLDER[signals.artifactType] : undefined;
  if (!discipline && mapped) discipline = mapped.discipline;
  if (!discipline) {
    discipline = classifyDiscipline({
      assistantKey: signals.assistantKey,
      domainTags: signals.domainTags,
    });
  }
  if (!discipline) return null;

  let folderId = DEFAULT_FOLDER_ID;
  if (signals.explicitFolder && findFolder(discipline, signals.explicitFolder)) {
    folderId = signals.explicitFolder;
  } else if (mapped && mapped.discipline === discipline) {
    folderId = mapped.folder;
  }

  const def = findFolder(discipline, folderId) ?? findFolder(discipline, DEFAULT_FOLDER_ID);
  if (!def) return null;
  return { discipline, folder: def.id, folderLabel: def.label };
}

/** "Development / Grant proposals" style label for display. */
export function formatFolderPath(path: DisciplineFolderPath): string {
  return `${DISCIPLINE_LABEL[path.discipline]} / ${path.folderLabel}`;
}
