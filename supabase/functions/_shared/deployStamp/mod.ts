/**
 * The commit the running Edge code was deployed from.
 *
 * `.github/workflows/edge-deploy.yml` sets the Edge secret DEPLOY_GIT_SHA to
 * the pushed `main` sha after its deploy step succeeds, so every function in
 * the project reads the commit whose `supabase/functions/**` tree is live. The
 * workflow only runs on pushes that touch `supabase/functions/**`, so the value
 * is the latest such commit, not necessarily the tip of `main`; the Edge code
 * is identical across the commits in between.
 *
 * The partner eval ties a score to this value, so anything that is not a git
 * sha (unset, empty, a placeholder, a branch name) reads as null rather than as
 * a commit nobody can look up.
 */

/** A short (7) to full (40) hex git sha. Case-insensitive; returned lowercased. */
const GIT_SHA = /^[0-9a-f]{7,40}$/i;

/** Read one environment value; injected so the rule is testable without Deno.env. */
export type DeployStampEnvGetter = (key: string) => string | undefined;

const denoEnv: DeployStampEnvGetter = (key) => {
  try {
    return Deno.env.get(key);
  } catch {
    // No --allow-env permission: report no stamp rather than throw.
    return undefined;
  }
};

/** Validate a candidate sha. Pure; never throws. */
export function parseDeployGitSha(raw: string | undefined | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return GIT_SHA.test(trimmed) ? trimmed.toLowerCase() : null;
}

/** The deployed commit from DEPLOY_GIT_SHA, or null when absent or malformed. */
export function deployGitSha(env: DeployStampEnvGetter = denoEnv): string | null {
  return parseDeployGitSha(env('DEPLOY_GIT_SHA'));
}
