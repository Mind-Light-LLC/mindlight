import { financialsApi } from '@api';
import type { ComplianceDraft } from './complianceDraftModel';
import type { build990Data } from '../utils/form990Utils';

export async function persistComplianceDraft(
  nonprofitId: string,
  fiscalYear: number,
  data990: ReturnType<typeof build990Data>,
  draft: ComplianceDraft,
): Promise<{ id: string }> {
  const { data, error } = await financialsApi.upsertComplianceReport({
    nonprofit_id: nonprofitId,
    fiscal_year: fiscalYear,
    part_iii_narrative: draft.partIIINarrative,
    part_iii_drafts: draft.partIIIDrafts,
    raw_data_snapshot: data990,
  });
  if (error || typeof data?.id !== 'string' || !data.id) {
    throw error || new Error('Draft save returned no record');
  }
  return { id: data.id };
}

export async function loadComplianceDraft(nonprofitId: string, fiscalYear: number) {
  const { data, error } = await financialsApi.getComplianceReport(nonprofitId, fiscalYear);
  if (error) {
    if (error.code === 'PGRST116' && /\b0 rows\b/.test(String(error.details))) return null;
    throw error;
  }
  return data;
}
