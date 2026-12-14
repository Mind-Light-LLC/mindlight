/** Resolve which program a campaign row belongs to (canonical + legacy + embed). */
export function getCampaignLinkedProgramId(campaign: Record<string, unknown>): string | null {
  const linked =
    typeof campaign.linked_program_id === 'string' ? campaign.linked_program_id.trim() : '';
  if (linked) return linked;
  const legacy = typeof campaign.program_id === 'string' ? campaign.program_id.trim() : '';
  if (legacy) return legacy;
  const embed = campaign.program;
  if (embed && typeof embed === 'object' && !Array.isArray(embed)) {
    const id = (embed as { id?: unknown }).id;
    if (typeof id === 'string' && id.trim()) return id.trim();
  }
  return null;
}
