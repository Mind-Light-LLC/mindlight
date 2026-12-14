/**
 * Shared ops alert helper (Slack incoming webhook).
 *
 * REUSES the proven alert mechanism from phil-llm-health-alert: a plain
 * `fetch` POST of a Slack block payload to an incoming-webhook URL read from
 * env. This module only makes that mechanism shareable so money-path
 * functions (stripe-api webhook failures, payment-failure events) do not
 * invent a parallel alerting channel.
 *
 * Env resolution (by NAME only; the value is never logged or echoed):
 *   1. OPS_ALERT_SLACK_WEBHOOK_URL  (dedicated ops channel, preferred)
 *   2. PHIL_ALERT_SLACK_WEBHOOK_URL (existing Phil alert channel, fallback so
 *      money-path alerts flow before the dedicated secret is provisioned)
 *
 * Fail open: sendOpsAlert NEVER throws. Alerting must never break the request
 * path that triggered it (a webhook 500/retry decision does not depend on
 * Slack being up). Returns true only when Slack accepted the POST.
 *
 * PII SAFETY: callers must only include ids (event ids, payment intent ids,
 * nonprofit ids), amounts, and error codes/messages. Never donor names,
 * emails, or card data.
 *
 * No `any`. Strict Deno.
 */

export interface OpsAlertPayload {
  /** Plain-text fallback shown in notifications. */
  text: string;
  /** Optional Slack Block Kit blocks. */
  blocks?: ReadonlyArray<Record<string, unknown>>;
}

export type OpsAlertSender = (payload: OpsAlertPayload) => Promise<boolean>;

const WEBHOOK_ENV_NAMES = ['OPS_ALERT_SLACK_WEBHOOK_URL', 'PHIL_ALERT_SLACK_WEBHOOK_URL'] as const;

function resolveWebhookUrl(): { url: string; envName: string } | null {
  for (const envName of WEBHOOK_ENV_NAMES) {
    const url = Deno.env.get(envName)?.trim() ?? '';
    if (url) return { url, envName };
  }
  return null;
}

/**
 * POST an alert payload to the configured Slack incoming webhook.
 *
 * Behavior matches phil-llm-health-alert's postToSlack, with the throw
 * removed: no webhook configured, a non-2xx response, or a network fault all
 * log (env NAME only, never the URL) and return false.
 */
export async function sendOpsAlert(payload: OpsAlertPayload): Promise<boolean> {
  try {
    const resolved = resolveWebhookUrl();
    if (!resolved) {
      console.warn(
        '[ops-alert] no webhook configured (OPS_ALERT_SLACK_WEBHOOK_URL or PHIL_ALERT_SLACK_WEBHOOK_URL), skipping',
      );
      return false;
    }
    const res = await fetch(resolved.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.error(`[ops-alert] webhook (${resolved.envName}) returned ${res.status}`);
      return false;
    }
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    console.error(`[ops-alert] send failed: ${message}`);
    return false;
  }
}
