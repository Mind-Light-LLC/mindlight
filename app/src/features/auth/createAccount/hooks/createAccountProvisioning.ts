import { isDashboardEligibleIdentityType } from '@lib/dashboardAccess';
import { dashboardPathFor } from '@lib/dashboardPathFor';

type LinkExistingResponse = {
  success?: boolean;
  nonprofitId?: string;
  nonprofitName?: string | null;
  dashboardPath?: string | null;
  code?: string;
  message?: string;
  currentOwner?: {
    id: string;
    email: string | null;
    firstName: string | null;
    fullName: string | null;
    role: string | null;
  } | null;
};

export type ClaimBlockedContext = {
  kind: 'already_claimed';
  nonprofitId: string;
  nonprofitName: string | null;
  currentOwner: LinkExistingResponse['currentOwner'];
};

/**
 * A provisioning failure the server refused ON PURPOSE, with a stable code
 * (`no_public_website`, `email_domain_mismatch`, ...). These are terminal for
 * the attempt and surface AFTER the email OTP has been verified, so the UI must
 * render them as their own panel with real options, never as a bounce back to
 * an emptied email form. Unstructured failures (thrown errors, readiness
 * timeouts) carry no code and stay plain `ok: false` results.
 */
export type ProvisionRefusal = {
  code: string;
  message: string;
};

type DashboardCheckpoint = {
  status?: string;
  detail?: string;
};

type DashboardReadinessResponse = {
  ready?: boolean;
  readyForDashboard?: boolean;
  dashboardPath?: string | null;
  blockingReason?: string | null;
  checkpoints?: Record<string, DashboardCheckpoint>;
};

type ApiError = { message?: string } | Error | null;

type ApiResult<T> = {
  data: T | null;
  error: ApiError;
};

type FetchProfile = (
  uid?: string | null,
  options?: { silent?: boolean },
) => Promise<Record<string, unknown> | null>;

type Sleep = (ms: number) => Promise<void>;

const defaultSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForProfileNonprofitMatch(input: {
  fetchProfile: FetchProfile;
  claimantId: string;
  nonprofitId: string;
  sleep?: Sleep;
  maxAttempts?: number;
}): Promise<boolean> {
  const { fetchProfile, claimantId, nonprofitId, sleep = defaultSleep, maxAttempts = 25 } = input;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const profile = await fetchProfile(claimantId, { silent: true });
    const nid = profile && typeof profile.nonprofit_id === 'string' ? profile.nonprofit_id : '';
    // nonprofit_id alone is not proof the link finished: the backend writes the
    // workspace link before it flips profiles.user_type, and dashboardAccess
    // resolves an unset user_type as 'donor', which dead-ends a brand-new admin
    // at /no-workspace. Only short-circuit the server readiness check once the
    // routing gate would classify this profile as an operator.
    const userType = profile && typeof profile.user_type === 'string' ? profile.user_type : '';
    if (nid === nonprofitId && isDashboardEligibleIdentityType(userType)) return true;

    if (attempt < maxAttempts - 1) {
      await sleep(400);
    }
  }
  return false;
}

function getErrorMessage(error: ApiError, fallback: string) {
  if (!error) return fallback;
  if (error instanceof Error) return error.message || fallback;
  if (typeof error.message === 'string' && error.message.trim()) return error.message;
  return fallback;
}

function getCheckpointDetail(readiness: DashboardReadinessResponse | null) {
  if (!readiness?.checkpoints) return null;

  const checkpoint = Object.values(readiness.checkpoints).find(
    (entry) => entry?.status === 'failed' || entry?.status === 'pending',
  );

  return checkpoint?.detail?.trim() || null;
}

function buildReadinessError(readiness: DashboardReadinessResponse | null, nonprofitId: string) {
  return (
    getCheckpointDetail(readiness) ||
    readiness?.blockingReason ||
    `Mind Light has not finished connecting this account to nonprofit ${nonprofitId}.`
  );
}

export async function waitForCreateAccountDashboardReadiness(input: {
  claimantEmail: string;
  claimantId: string;
  fetchProfile: FetchProfile;
  nonprofitId: string;
  positionTitle: string;
  sleep?: Sleep;
  accessToken?: string | null;
  verifyDashboardReadiness: (
    params: {
      claimantEmail: string;
      claimantId: string;
      correlationId: string;
      flowMode: string;
      nonprofitId: string;
      positionTitle: string;
      createAccountFoundingProvision: boolean;
    },
    options?: { accessToken?: string | null; timeoutMs?: number },
  ) => Promise<ApiResult<DashboardReadinessResponse>>;
}) {
  const {
    claimantEmail,
    claimantId,
    fetchProfile,
    nonprofitId,
    positionTitle,
    verifyDashboardReadiness,
    sleep = defaultSleep,
    accessToken,
  } = input;

  const correlationId = crypto.randomUUID();
  let latestReadiness: DashboardReadinessResponse | null = null;

  for (let attempt = 1; attempt <= 8; attempt += 1) {
    const { data, error } = await verifyDashboardReadiness(
      {
        claimantEmail,
        claimantId,
        correlationId,
        flowMode: 'claim',
        nonprofitId,
        positionTitle: positionTitle.trim(),
        createAccountFoundingProvision: true,
      },
      // The 8-attempt loop bounds the SLEEPS but each round-trip used to be
      // open-ended, so one stalled request held the "Setting up your
      // workspace" spinner forever. 10s per attempt keeps the worst case
      // near the copy's promise ("usually under a minute") and a timed-out
      // attempt reads as a failed one, which the loop already handles.
      { accessToken: accessToken ?? null, timeoutMs: 10_000 },
    );

    latestReadiness = error
      ? {
          ready: false,
          blockingReason: 'readiness_check_failed',
          checkpoints: {
            readiness_service: {
              status: 'failed',
              detail: getErrorMessage(error, 'Mind Light could not verify dashboard readiness.'),
            },
          },
        }
      : data;

    if (latestReadiness?.ready || latestReadiness?.readyForDashboard) {
      for (let profileAttempt = 1; profileAttempt <= 3; profileAttempt += 1) {
        const profile = await fetchProfile(claimantId, { silent: true });
        const profileNonprofitId =
          typeof profile?.nonprofit_id === 'string' ? profile.nonprofit_id : null;

        if (profileNonprofitId === nonprofitId) {
          return {
            dashboardPath: latestReadiness.dashboardPath || dashboardPathFor(nonprofitId),
            ready: true,
          };
        }

        if (profileAttempt < 3) {
          await sleep(profileAttempt * 350);
        }
      }

      return {
        dashboardPath: latestReadiness.dashboardPath || dashboardPathFor(nonprofitId),
        ready: true,
      };
    }

    if (attempt < 8) {
      await sleep(attempt < 4 ? 800 : 1400);
    }
  }

  return {
    dashboardPath: latestReadiness?.dashboardPath || dashboardPathFor(nonprofitId),
    message: buildReadinessError(latestReadiness, nonprofitId),
    ready: false,
  };
}

export async function finishCreateAccountProvisioning(input: {
  claimantEmail: string;
  claimantId: string;
  fetchProfile: FetchProfile;
  fullName: string;
  positionTitle: string;
  nonprofitId?: string | null;
  /**
   * Access token captured from the `signUp`/`signIn` response. Passed
   * explicitly to every edge-function call so we don't depend on
   * `supabase.auth.getSession()` — which returns null in the moments
   * immediately after sign-up, causing "Auth session missing!" on the
   * workspace-linking call.
   */
  accessToken?: string | null;
  linkExistingNonprofit?: (
    params: {
      adminIntent: boolean;
      fullName: string;
      nonprofitId: string;
      positionTitle: string;
    },
    options?: { accessToken?: string | null },
  ) => Promise<ApiResult<LinkExistingResponse>>;
  provisionFromEin?: {
    ein: string;
    workEmail: string;
    organizationName: string;
    /** Normalized public site URL from signup — merged onto `nonprofits.website_url` when missing. */
    websiteUrl?: string;
    /** ISO 3166-1 alpha-2 chosen at signup. Absent means the United States. */
    country?: string;
  } | null;
  createAccountProvisionFromEin?: (
    params: {
      ein: string;
      workEmail: string;
      organizationName: string;
      fullName: string;
      positionTitle: string;
      websiteUrl?: string;
    },
    options?: { accessToken?: string | null },
  ) => Promise<ApiResult<LinkExistingResponse>>;
  verifyDashboardReadiness: (
    params: {
      claimantEmail: string;
      claimantId: string;
      correlationId: string;
      flowMode: string;
      nonprofitId: string;
      positionTitle: string;
      createAccountFoundingProvision: boolean;
    },
    options?: { accessToken?: string | null },
  ) => Promise<ApiResult<DashboardReadinessResponse>>;
  /** Optional for tests — production uses bounded default polling (~10s max). */
  sleep?: Sleep;
  profileMatchMaxAttempts?: number;
}) {
  const {
    claimantEmail,
    claimantId,
    fetchProfile,
    fullName,
    nonprofitId,
    positionTitle,
    linkExistingNonprofit,
    provisionFromEin,
    createAccountProvisionFromEin,
    verifyDashboardReadiness,
    accessToken,
    sleep: pollSleepInput,
    profileMatchMaxAttempts,
  } = input;
  const tokenOpts = { accessToken: accessToken ?? null };

  let linkResult: ApiResult<LinkExistingResponse>;

  if (provisionFromEin && createAccountProvisionFromEin) {
    linkResult = await createAccountProvisionFromEin(
      {
        ein: provisionFromEin.ein,
        workEmail: provisionFromEin.workEmail,
        organizationName: provisionFromEin.organizationName,
        fullName,
        positionTitle,
        ...(provisionFromEin.websiteUrl ? { websiteUrl: provisionFromEin.websiteUrl } : {}),
        ...(provisionFromEin.country ? { country: provisionFromEin.country } : {}),
      },
      tokenOpts,
    );
  } else if (linkExistingNonprofit && nonprofitId) {
    linkResult = await linkExistingNonprofit(
      {
        adminIntent: true,
        fullName,
        nonprofitId,
        positionTitle,
      },
      tokenOpts,
    );
  } else {
    return {
      message: 'Mind Light could not start workspace linking (missing configuration).',
      ok: false as const,
    };
  }

  const { data, error } = linkResult;

  if (error) {
    return {
      message: getErrorMessage(error, 'Mind Light could not link this account to the nonprofit.'),
      ok: false as const,
    };
  }

  if (!data?.success || !data.nonprofitId) {
    if (data?.code === 'already_claimed' && data.nonprofitId) {
      return {
        message: data.message || 'This organization already has an administrator on Mind Light.',
        ok: false as const,
        claimBlocked: {
          kind: 'already_claimed' as const,
          nonprofitId: data.nonprofitId,
          nonprofitName: data.nonprofitName ?? null,
          currentOwner: data.currentOwner ?? null,
        },
      };
    }
    const message =
      data?.message || 'Mind Light could not find a workspace that can be claimed by this user.';
    // A code means the server wrote this refusal on purpose; keep it structured
    // so the chain can render a terminal panel instead of a bare form error.
    if (typeof data?.code === 'string' && data.code.trim()) {
      return {
        message,
        ok: false as const,
        refusal: { code: data.code, message },
      };
    }
    return {
      message,
      ok: false as const,
    };
  }

  const profileLinkedSoon = await waitForProfileNonprofitMatch({
    fetchProfile,
    claimantId,
    nonprofitId: data.nonprofitId,
    sleep: pollSleepInput,
    maxAttempts: profileMatchMaxAttempts ?? 25,
  });

  const readiness = profileLinkedSoon
    ? {
        ready: true as const,
        dashboardPath: data.dashboardPath || dashboardPathFor(data.nonprofitId),
      }
    : await waitForCreateAccountDashboardReadiness({
        claimantEmail,
        claimantId,
        fetchProfile,
        nonprofitId: data.nonprofitId,
        positionTitle,
        verifyDashboardReadiness,
        accessToken,
      });

  if (!readiness.ready) {
    return {
      message:
        readiness.message || 'Mind Light is still provisioning the nonprofit dashboard identity.',
      ok: false as const,
    };
  }

  return {
    dashboardPath:
      readiness.dashboardPath || data.dashboardPath || dashboardPathFor(data.nonprofitId),
    nonprofitId: data.nonprofitId,
    ok: true as const,
  };
}
