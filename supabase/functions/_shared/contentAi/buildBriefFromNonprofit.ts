import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

export type AiBriefJson = {
  identity: {
    name: string;
    mission_one_line: string;
    tone_keywords: string[];
  };
  brand: {
    primary: string;
    secondary: string;
  };
  recent_metrics: Record<string, unknown>;
  programs: string[];
};

export async function buildAiBriefFromDb(
  admin: SupabaseClient,
  nonprofitId: string,
): Promise<{ brief: AiBriefJson; brief_tokens_estimate: number }> {
  const { data: np, error } = await admin
    .from('nonprofits')
    .select(
      'id,name,tagline,mission_statement,description,theme_color,plan_type,average_donation,contact_email',
    )
    .eq('id', nonprofitId)
    .maybeSingle();

  if (error) throw error;
  if (!np) throw new Error('Nonprofit not found');

  const { count: donationCount } = await admin
    .from('donations')
    .select('id', { count: 'exact', head: true })
    .eq('nonprofit_id', nonprofitId);

  const { data: programs } = await admin
    .from('nonprofit_programs')
    .select('name')
    .eq('nonprofit_id', nonprofitId)
    .limit(12);

  const programNames = (programs || [])
    .map((p: { name?: string }) => p.name)
    .filter(Boolean) as string[];

  const missionLine =
    (np.tagline && String(np.tagline).trim()) ||
    (np.mission_statement && String(np.mission_statement).slice(0, 200)) ||
    (np.description && String(np.description).slice(0, 200)) ||
    'Mission-driven organization.';

  const brief: AiBriefJson = {
    identity: {
      name: np.name || 'Organization',
      mission_one_line: missionLine,
      tone_keywords: ['warm', 'clear', 'mission-first'],
    },
    brand: {
      primary: '#D4AF37',
      secondary: '#1a1a1a',
    },
    recent_metrics: {
      as_of: new Date().toISOString().slice(0, 10),
      donation_rows_recorded: donationCount ?? 0,
      plan_type: np.plan_type ?? 'free',
    },
    programs: programNames,
  };

  const json = JSON.stringify(brief);
  return { brief, brief_tokens_estimate: Math.ceil(json.length / 4) };
}
