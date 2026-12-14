import type { OnboardingOrchestrateResult } from '@api';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import { normalizeSignupWebsiteUrl } from '../utils/normalizeSignupWebsiteUrl';

const PHIL_ONBOARDING_PROMPT_STORAGE_KEY = 'mindlight_phil_onboarding_prompt';
const ACTIVE_DASHBOARD_TAB_STORAGE_KEY = 'mindlight_active_dashboard_tab';

export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

export function stagePhilOnboardingPrompt(input: {
  fullName: string;
  nonprofitName: string;
  positionTitle: string;
  email: string;
}) {
  try {
    const prompt = [
      `I just joined Mind Light as ${input.fullName} for ${input.nonprofitName}.`,
      'Run a 2-minute onboarding interview with me:',
      '1) Confirm my actual position title and core responsibilities.',
      '2) Ask my department and decision scope (budget/program/fundraising/team).',
      '3) Capture my top 3 priorities for the next 30 days.',
      '4) Build a quick teammate-invite plan and draft invitation copy I can send.',
    ].join(' ');
    localStorage.setItem(
      PHIL_ONBOARDING_PROMPT_STORAGE_KEY,
      JSON.stringify({
        prompt,
        autoSend: false,
        sourceContext: { jobId: 'new_user_onboarding' },
        meta: {
          fullName: input.fullName,
          nonprofitName: input.nonprofitName,
          provisionalPositionTitle: input.positionTitle,
          email: input.email,
          createdAt: new Date().toISOString(),
        },
      }),
    );
    localStorage.setItem(ACTIVE_DASHBOARD_TAB_STORAGE_KEY, 'phil');
  } catch {
    /* ignore localStorage constraints */
  }
}

export function buildStagedNonprofit(
  registryMatch: FederatedNonprofit | null,
  nonprofitName: string,
  einRaw: string,
  enrichment: OnboardingOrchestrateResult['nonprofitEnrichment'] | null,
  nonprofitWebsiteUrlFromUser: string,
) {
  const userSite = normalizeSignupWebsiteUrl(nonprofitWebsiteUrlFromUser.trim());
  if (registryMatch) {
    return {
      id: registryMatch.id,
      owner_id: registryMatch.owner_id,
      name: registryMatch.name,
      ein: registryMatch.ein || '',
      website_url: userSite || registryMatch.website_url || '',
      category: registryMatch.category || '',
      city: registryMatch.city || '',
      state: registryMatch.state || '',
      description: registryMatch.description || '',
      address: registryMatch.address || '',
      logo_url: registryMatch.logo_url || '',
      contact_email: '',
    };
  }

  if (enrichment?.nonprofit_id || enrichment?.ein || enrichment?.name) {
    return {
      id: enrichment.nonprofit_id || null,
      owner_id: null,
      name: enrichment.name || nonprofitName,
      ein: enrichment.ein || einRaw,
      website_url: enrichment.website_url || '',
      category: '',
      city: enrichment.city || '',
      state: enrichment.state || '',
      description:
        enrichment.description ||
        (typeof enrichment.aiResearch === 'string' ? enrichment.aiResearch : ''),
      address: '',
      logo_url: enrichment.logo_url || '',
      contact_email: '',
    };
  }

  return {
    id: null,
    owner_id: null,
    name: nonprofitName,
    ein: einRaw,
    website_url: userSite || '',
    category: '',
    city: '',
    state: '',
    description: '',
    address: '',
    logo_url: '',
    contact_email: '',
  };
}
