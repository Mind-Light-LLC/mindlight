/**
 * Live Slack Gateway Door (`https://mindlight.studio/api/v1/slack/*`):
 *   - `GET  /api/v1/slack/oauth/callback`: Slack OAuth v2 code exchange -> encrypted Vault
 *   - `POST /api/v1/slack/events`: HMAC-verified Slack Events API (`url_verification`,
 *     `@Phil` `app_mention`, and DM `message`), grounded in `phil_knowledge_chunks`
 *   - `POST /api/v1/slack/interactions`: HMAC-verified Slack Block Kit `Approve` / `Reject`
 *     actions enforcing `profiles.email` -> `nonprofit_team` approver authority.
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { loadConnectorTokens, saveConnectorTokens } from '../../_shared/connectorCredentials.ts';
import { fetchNoRedirect } from '../../_shared/ssrfGuard.ts';
import {
  appendSlackConversationTurn,
  buildGroundedSlackAnswer,
  resolveOrgBySlackTeamId,
} from './slackKnowledgeAnswer.ts';
import { verifySignedSlackOAuthState, verifySlackRequestSignature } from './slackVerify.ts';

const APPROVER_ROLES = new Set(['approver', 'admin', 'owner', 'executive_director']);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export interface SlackDoorDeps {
  readonly createServiceClient: () => SupabaseClient;
  readonly signingSecret: () => string;
  readonly oauthStateSecret?: () => string;
  readonly slackClientId?: () => string;
  readonly slackClientSecret?: () => string;
  readonly fetchImpl?: typeof fetchNoRedirect;
  readonly loadTokens?: typeof loadConnectorTokens;
  readonly saveTokens?: typeof saveConnectorTokens;
  readonly nowEpochSec?: () => number;
}

function jsonResp(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export async function handleSlackDoorRequest(
  req: Request,
  v1Path: string,
  url: URL,
  deps: SlackDoorDeps,
): Promise<Response | null> {
  if (!v1Path.startsWith('/slack/')) return null;
  const fetcher = deps.fetchImpl ?? fetchNoRedirect;
  const loadTokens = deps.loadTokens ?? loadConnectorTokens;
  const saveTokens = deps.saveTokens ?? saveConnectorTokens;

  if (v1Path === '/slack/oauth/callback' && req.method === 'GET') {
    const code = str(url.searchParams.get('code'));
    const state = str(url.searchParams.get('state'));
    const stateSecret = (deps.oauthStateSecret ?? deps.signingSecret)();
    const verified = await verifySignedSlackOAuthState(state, stateSecret, deps.nowEpochSec?.());
    if (!code || !verified) {
      return jsonResp(400, { ok: false, error: 'invalid_oauth_state_or_code' });
    }
    const clientId = deps.slackClientId?.() ?? Deno.env.get('SLACK_CLIENT_ID') ?? '';
    const clientSecret = deps.slackClientSecret?.() ?? Deno.env.get('SLACK_CLIENT_SECRET') ?? '';
    if (!clientId || !clientSecret) {
      return jsonResp(503, { ok: false, error: 'slack_oauth_not_configured' });
    }
    const tokenResp = await fetcher('https://slack.com/api/oauth.v2.access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: 'https://mindlight.studio/api/v1/slack/oauth/callback',
      }),
    });
    const tokenJson = (await tokenResp.json().catch(() => ({}))) as Record<string, unknown>;
    const accessToken = str(tokenJson.access_token);
    const teamObj = (tokenJson.team as Record<string, unknown> | null) ?? {};
    const teamId = str(teamObj.id);
    const teamName = str(teamObj.name) || 'Slack Workspace';
    if (tokenJson.ok !== true || !accessToken || !teamId) {
      return jsonResp(400, { ok: false, error: str(tokenJson.error) || 'slack_oauth_failed' });
    }

    const client = deps.createServiceClient();
    await saveTokens(client, {
      nonprofitId: verified.nonprofitId,
      provider: 'slack',
      accessToken,
      extra: { teamId, teamName },
    });
    await client.from('integration_connectors').upsert(
      {
        nonprofit_id: verified.nonprofitId,
        provider: 'slack',
        category: 'operations',
        auth_type: 'oauth',
        status: 'connected',
        certification_status: 'pilot_verified',
        is_primary: true,
        is_enabled: true,
        capabilities: { events: true, approvals: true, policy_sync: true },
        cursor: {},
        settings: {},
        account_metadata: { team_id: teamId, team_name: teamName },
        latest_reconciliation: {},
        latest_drift_signals: [],
        latest_warning_count: 0,
        latest_error_count: 0,
        created_by: verified.userId,
      },
      { onConflict: 'nonprofit_id,provider' },
    );
    return Response.redirect(
      'https://mindlight.studio/dashboard?tab=settings&slack=connected',
      302,
    );
  }

  if (req.method !== 'POST') return jsonResp(405, { ok: false, error: 'method_not_allowed' });
  const rawBody = await req.text();
  const sigValid = await verifySlackRequestSignature({
    signingSecret: deps.signingSecret(),
    timestampHeader: req.headers.get('x-slack-request-timestamp'),
    signatureHeader: req.headers.get('x-slack-signature'),
    rawBody,
    nowEpochSec: deps.nowEpochSec?.(),
  });
  if (!sigValid) {
    return jsonResp(401, { ok: false, error: 'invalid_slack_signature' });
  }

  if (v1Path === '/slack/events') {
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return jsonResp(400, { ok: false, error: 'invalid_json' });
    }
    if (payload.type === 'url_verification') {
      return jsonResp(200, { challenge: str(payload.challenge) });
    }
    if (payload.type !== 'event_callback') return jsonResp(200, { ok: true, ignored: true });

    const teamId = str(payload.team_id);
    const event = (payload.event as Record<string, unknown> | null) ?? {};
    const eventType = str(event.type);
    if (str(event.bot_id) || str(event.subtype)) return jsonResp(200, { ok: true, ignored: true });
    if (
      eventType !== 'app_mention' &&
      !(eventType === 'message' && str(event.channel_type) === 'im')
    ) {
      return jsonResp(200, { ok: true, ignored: true });
    }

    const client = deps.createServiceClient();
    const org = await resolveOrgBySlackTeamId(client, teamId);
    if (!org) return jsonResp(200, { ok: true, unlinkedTeam: true });

    const cleanPrompt = str(event.text)
      .replace(/<@[A-Z0-9]+>/g, '')
      .trim();
    const channelId = str(event.channel);
    const threadTs = str(event.thread_ts) || str(event.ts);
    const answer = await buildGroundedSlackAnswer(
      client,
      org.nonprofitId,
      org.organizationName,
      cleanPrompt,
    );
    await appendSlackConversationTurn(client, org.nonprofitId, channelId, cleanPrompt, answer.text);

    const tokens = await loadTokens(client, org.nonprofitId, 'slack');
    if (tokens?.accessToken && channelId) {
      await fetcher('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          channel: channelId,
          thread_ts: threadTs || undefined,
          text: answer.text,
          ...(answer.blocks ? { blocks: answer.blocks } : {}),
        }),
      });
    }
    return jsonResp(200, { ok: true, answered: true, text: answer.text });
  }

  if (v1Path === '/slack/interactions') {
    const params = new URLSearchParams(rawBody);
    let interaction: Record<string, unknown>;
    try {
      interaction = JSON.parse(params.get('payload') ?? '') as Record<string, unknown>;
    } catch {
      return jsonResp(400, { ok: false, error: 'invalid_interaction_payload' });
    }
    const actions = Array.isArray(interaction.actions)
      ? (interaction.actions as Array<Record<string, unknown>>)
      : [];
    const firstAction = actions[0] ?? {};
    const actionId = str(firstAction.action_id);
    if (actionId !== 'phil_slack_approve' && actionId !== 'phil_slack_reject') {
      return jsonResp(200, { ok: true, ignored: true });
    }
    let parsedVal: { nonprofitId?: string; workItemId?: string } = {};
    try {
      parsedVal = JSON.parse(str(firstAction.value)) as {
        nonprofitId?: string;
        workItemId?: string;
      };
    } catch {
      return jsonResp(400, { ok: false, error: 'invalid_action_value' });
    }
    const nonprofitId = str(parsedVal.nonprofitId);
    const workItemId = str(parsedVal.workItemId);
    const slackUser = (interaction.user as Record<string, unknown> | null) ?? {};
    const slackUserId = str(slackUser.id);
    if (!nonprofitId || !workItemId || !slackUserId) {
      return jsonResp(400, { ok: false, error: 'missing_action_identifiers' });
    }

    const client = deps.createServiceClient();
    const tokens = await loadTokens(client, nonprofitId, 'slack');
    let slackEmail = '';
    if (tokens?.accessToken) {
      const uResp = await fetcher(
        `https://slack.com/api/users.info?user=${encodeURIComponent(slackUserId)}`,
        { headers: { Authorization: `Bearer ${tokens.accessToken}` } },
      );
      const uJson = (await uResp.json().catch(() => ({}))) as Record<string, unknown>;
      const profileObj =
        ((uJson.user as Record<string, unknown> | null)?.profile as Record<
          string,
          unknown
        > | null) ?? {};
      slackEmail = str(profileObj.email).toLowerCase();
    }

    if (!slackEmail) {
      return jsonResp(200, {
        response_type: 'ephemeral',
        text: 'Could not verify your Mind Light email from Slack. Approve this item directly in Mind Light.',
      });
    }

    const { data: profileRow } = await client
      .from('profiles')
      .select('id')
      .eq('email', slackEmail)
      .maybeSingle();
    const approverUserId = str((profileRow as Record<string, unknown> | null)?.id);
    if (!approverUserId) {
      return jsonResp(200, {
        response_type: 'ephemeral',
        text: `No Mind Light account matched ${slackEmail}. Only workspace approvers can sign off.`,
      });
    }

    const [{ data: teamRow }, { data: orgRow }] = await Promise.all([
      client
        .from('nonprofit_team')
        .select('role, operator_role, status')
        .eq('nonprofit_id', nonprofitId)
        .eq('profile_id', approverUserId)
        .maybeSingle(),
      client.from('nonprofits').select('owner_id').eq('id', nonprofitId).maybeSingle(),
    ]);
    const isOwner = str((orgRow as Record<string, unknown> | null)?.owner_id) === approverUserId;
    const tRec = (teamRow as Record<string, unknown> | null) ?? {};
    const isApprover =
      isOwner ||
      (str(tRec.status || 'active').toLowerCase() === 'active' &&
        (APPROVER_ROLES.has(str(tRec.operator_role).toLowerCase()) ||
          APPROVER_ROLES.has(str(tRec.role).toLowerCase())));

    if (!isApprover) {
      return jsonResp(200, {
        response_type: 'ephemeral',
        text: 'Only workspace approvers, admins, or owners can approve or reject staged items.',
      });
    }

    const decision = actionId === 'phil_slack_approve' ? 'approved' : 'rejected';
    const nowIso = new Date().toISOString();
    await client
      .from('phil_work_items')
      .update({
        status: decision,
        approved_by: approverUserId,
        approved_at: nowIso,
        resolution_note: `${decision === 'approved' ? 'Approved' : 'Rejected'} in Slack by ${slackEmail}.`,
      })
      .eq('id', workItemId)
      .eq('nonprofit_id', nonprofitId);

    return jsonResp(200, {
      replace_original: true,
      text: `Staged item *${decision}* by ${slackEmail} via Mind Light Governance.`,
    });
  }

  return null;
}
