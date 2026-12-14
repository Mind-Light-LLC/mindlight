/**
 * Which Sentry environment and host an event belongs to, decided at runtime.
 *
 * Since 2026-10-08 one build serves two hosts: staging-from-release uploads a
 * build of every `release` tip, aws.mindlight.studio serves it, and "land it"
 * makes that same build live on mindlight.studio. `import.meta.env.MODE` is
 * "production" in both, so every staging error used to read as a production
 * one. The hostname is the only thing that differs, so it decides.
 */

export type MonitoringEnvironment = 'production' | 'staging' | 'preview' | 'development';

const PRODUCTION_HOSTS = new Set(['mindlight.studio', 'www.mindlight.studio']);
const STAGING_HOSTS = new Set(['aws.mindlight.studio']);

/** The Sentry environment for a page served from `hostname`. */
export function monitoringEnvironment(hostname: string, mode: string): MonitoringEnvironment {
  const host = hostname.toLowerCase();
  if (PRODUCTION_HOSTS.has(host)) return 'production';
  if (STAGING_HOSTS.has(host) || host.endsWith('.cloudfront.net')) return 'staging';
  return mode === 'production' ? 'preview' : 'development';
}

/** Where the build was made: `aws` (the release build) or `local`. */
export function monitoringBuiltOn(value: string | undefined): 'aws' | 'local' {
  return value === 'aws' ? value : 'local';
}
