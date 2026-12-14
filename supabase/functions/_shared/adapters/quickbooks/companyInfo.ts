/**
 * The connected company file's display name, read once at connect so the
 * Integrations UI can say WHICH company file is connected. Moved out of
 * `QuickBooksAdapter.completeProviderAuth`; it needs no adapter state.
 */
import { fetchNoRedirect } from '../../ssrfGuard.ts';

/** The CompanyInfo response, as far as this read goes. */
interface CompanyInfoResponse {
  CompanyInfo?: { CompanyName?: string };
}

/** Best effort: null on any failure, because connect must not fail over a display name. */
export async function readQuickBooksCompanyName(input: {
  baseUrl: string;
  realmId: string;
  accessToken: string;
}): Promise<string | null> {
  const { baseUrl, realmId, accessToken } = input;
  let companyName: string | null = null;
  try {
    const infoResp = await fetchNoRedirect(
      `${baseUrl}/v3/company/${realmId}/companyinfo/${realmId}`,
      { headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' } },
    );
    if (infoResp.ok) {
      const info: CompanyInfoResponse | null = await infoResp.json();
      companyName = info?.CompanyInfo?.CompanyName ?? null;
    }
  } catch (_err) {
    // Connect must not fail because a display name could not be fetched.
  }
  return companyName;
}
