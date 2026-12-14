import type { CSSProperties } from 'react';

export const FREQUENCY_OPTIONS = [
  { label: 'Daily', value: 'Daily' },
  { label: 'Weekly', value: 'Weekly' },
  { label: 'Bi-Weekly', value: 'Bi-Weekly' },
  { label: 'Monthly', value: 'Monthly' },
  { label: 'Quarterly', value: 'Quarterly' },
  { label: 'Year-Round', value: 'Year-Round' },
  { label: 'Seasonal', value: 'Seasonal' },
];

export const COLORS = [
  'linear-gradient(90deg, #D4AF37, #B8860B)',
  'linear-gradient(90deg, #10b981, #059669)',
  'linear-gradient(90deg, #3b82f6, #2563eb)',
  'linear-gradient(90deg, #8b5cf6, #7c3aed)',
  'linear-gradient(90deg, #ef4444, #dc2626)',
  'linear-gradient(90deg, #f59e0b, #d97706)',
  'linear-gradient(90deg, #ec4899, #db2777)',
  'linear-gradient(90deg, #06b6d4, #0891b2)',
];

export const INITIAL_FORM = {
  name: '',
  description: '',
  /** Narrative program spec (Purpose step + aligned fields). */
  problem_statement: '',
  population_served: '',
  eligibility: '',
  geography_service_area: '',
  status: 'active',
  category: '',
  location: '',
  frequency: '',
  budget: '',
  staff_count: '',
  beneficiaries_served: '',
  start_date: '',
  cover_image_url: '',
  color: COLORS[0],
  /** Wizard KPI rows → persisted as `kpis` JSON + optional workspace_config.kpis_preview. */
  kpi_rows: [] as Array<{
    metricLabel: string;
    targetValue: string;
    baselineDate: string;
    targetDate: string;
  }>,
  assigned_staff: [] as string[],
  /** Delivery — ordered phases as short labels. */
  delivery_phases: [] as string[],
  activities_summary: '',
  key_handoffs: '',
  recurring_cadence_notes: '',
  milestone_rows: [] as Array<{ title: string; targetDate: string; notes: string }>,
  campaign_id: '' as string,
  phil_workspace_hints: null as {
    suggestedTabIds: string[];
    milestones: Array<{ title: string; targetDate?: string | null; notes?: string | null }>;
    glossaryTerms: Array<{ term: string; definition: string }>;
    programSpecVersion?: number;
  } | null,
};

export const inputStyle: CSSProperties = {
  width: '100%',
  padding: '0.75rem 1rem',
  borderRadius: '12px',
  border: '1px solid rgba(0,0,0,0.1)',
  fontSize: '0.9rem',
  fontFamily: '"Manrope", sans-serif',
  outline: 'none',
  transition: 'border-color 0.2s',
  background: '#fafafa',
  boxSizing: 'border-box',
};

export const labelStyle: CSSProperties = {
  fontSize: '0.8rem',
  fontWeight: '700',
  color: '#333',
  marginBottom: '0.35rem',
  display: 'block',
  letterSpacing: '0.3px',
};

export const selectTriggerStyle: CSSProperties = {
  width: '100%',
  padding: '0.75rem 1rem',
  borderRadius: '12px',
  border: '1px solid rgba(0,0,0,0.1)',
  fontSize: '0.9rem',
  fontWeight: '600',
  color: '#374151',
  background: '#fafafa',
  boxShadow: 'none',
};
