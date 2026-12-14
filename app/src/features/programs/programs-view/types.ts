export interface ProgramRecord {
  id: string;
  name: string;
  description?: string | null;
  status?: string | null;
  budget?: number | null;
  color?: string | null;
  location?: string | null;
  staff_count?: number | null;
  beneficiaries_served?: number | null;
  frequency?: string | null;
  // Already returned at runtime by `manage-programs` (allow-listed in the edge
  // function); typed here so the directory cover render is type-safe. Read-only.
  cover_image_url?: string | null;
  category?: string | null;
  category_other?: string | null;
}

export interface CampaignRecord {
  id?: string | null;
  name?: string | null;
  status?: string | null;
  raised?: unknown;
  goal?: unknown;
  program_id?: string | null;
  linked_program_id?: string | null;
  program?: unknown;
}
