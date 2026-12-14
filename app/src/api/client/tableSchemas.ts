/**
 * Write-validation schemas, registered on the shared client when it is built.
 *
 * These calls used to run at import time in the domain modules that own the
 * tables (campaigns.ts, grants/grantsApi.ts). That only held while the `@api`
 * barrel loaded every domain on every page. The app build now resolves each
 * `@api` import to the one domain that exports it (scripts/lib/apiBarrelSplit.mjs),
 * so a page that writes `campaigns` through a generic path (teamApi.createRecord,
 * toolkitApi.save) without loading campaigns.ts would skip validation. Keeping
 * the schemas with the client keeps them registered whatever a page loads.
 */

interface FieldRule {
  type?: 'string' | 'number' | 'boolean' | 'object';
  required?: boolean;
  min?: number;
}

export const TABLE_SCHEMAS: Readonly<Record<string, Readonly<Record<string, FieldRule>>>> = {
  campaigns: {
    name: { type: 'string', required: true },
    description: { type: 'string' },
    goal: { type: 'number', required: true, min: 0 },
    start_date: { type: 'string' },
    end_date: { type: 'string', required: false },
    status: { type: 'string', required: true },
    campaign_type: { type: 'string' },
    impact_statement: { type: 'string' },
    target_audience: { type: 'string' },
    donation_tiers: { type: 'object' }, // JSONB
    program_id: { type: 'string' }, // UUID FK → nonprofit_programs
    show_on_map: { type: 'boolean' },
    map_description: { type: 'string' },
    public_summary: { type: 'string' }, // org-controlled Discovery Map summary
    campaign_manager_id: { type: 'string' }, // UUID
    team_assignments: { type: 'object' }, // JSONB
    checklist: { type: 'object' }, // JSONB
    reporting_frequency: { type: 'string' },
    reporting_recipients: { type: 'object' }, // JSONB
    milestone_reports: { type: 'object' }, // JSONB
    ready_to_launch: { type: 'boolean' },
    checklist_progress: { type: 'number' },
  },
  campaign_entities: {
    campaign_id: { type: 'string', required: true },
    entity_type: { type: 'string', required: true },
    entity_id: { type: 'string', required: true },
  },
  nonprofit_grants: {
    amount_requested: { type: 'number', min: 0, required: true },
    funder_name: { required: true },
  },
};
