/**
 * Grounded Slack policy/governance answer builder and `phil_conversations`
 * (`channel: 'slack'`) thread recorder for `slackDoor.ts`.
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { buildSlackWorkItemApprovalBlocks } from './slackVerify.ts';

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export async function resolveOrgBySlackTeamId(
  client: SupabaseClient,
  teamId: string,
): Promise<{ nonprofitId: string; organizationName: string } | null> {
  const { data: connectors } = await client
    .from('integration_connectors')
    .select('nonprofit_id, account_metadata, status')
    .eq('provider', 'slack')
    .eq('status', 'connected')
    .limit(50);

  let matchedOrgId = '';
  for (const row of (connectors ?? []) as Array<Record<string, unknown>>) {
    const meta = (row.account_metadata as Record<string, unknown> | null) ?? {};
    if (str(meta.team_id) === teamId) {
      matchedOrgId = str(row.nonprofit_id);
      break;
    }
  }
  if (!matchedOrgId) return null;
  const { data: org } = await client
    .from('nonprofits')
    .select('id, name')
    .eq('id', matchedOrgId)
    .maybeSingle();
  return {
    nonprofitId: matchedOrgId,
    organizationName: str((org as Record<string, unknown> | null)?.name) || 'Mind Light Workspace',
  };
}

function scorePolicyChunk(queryTokens: string[], content: string, label: string): number {
  const hay = `${label} ${content}`.toLowerCase();
  let hits = 0;
  for (const tok of queryTokens) {
    if (hay.includes(tok)) hits += label.toLowerCase().includes(tok) ? 3 : 1;
  }
  return hits;
}

const STOP_TOKENS = new Set([
  'what',
  'where',
  'when',
  'does',
  'have',
  'our',
  'the',
  'for',
  'phil',
  'policy',
  'policies',
]);

export async function buildGroundedSlackAnswer(
  client: SupabaseClient,
  nonprofitId: string,
  organizationName: string,
  cleanPrompt: string,
): Promise<{ text: string; blocks?: Array<Record<string, unknown>> }> {
  if (/\b(?:pending|approvals?|needs\s+you|staged|queue)\b/i.test(cleanPrompt)) {
    const { data: items } = await client
      .from('phil_work_items')
      .select('id, title, description')
      .eq('nonprofit_id', nonprofitId)
      .eq('status', 'pending_approval')
      .order('created_at', { ascending: false })
      .limit(3);
    const rows = (items ?? []) as Array<Record<string, unknown>>;
    if (rows.length === 0) {
      return { text: `No staged items are waiting for approval in ${organizationName} right now.` };
    }
    const top = rows[0];
    const blocks = buildSlackWorkItemApprovalBlocks({
      workItemId: str(top.id),
      nonprofitId,
      organizationName,
      title: str(top.title) || 'Staged Action',
      description: str(top.description),
    });
    return {
      text: `${rows.length} staged ${rows.length === 1 ? 'item is' : 'items are'} waiting for approval in ${organizationName}. Showing the latest below:`,
      blocks,
    };
  }

  const tokens = cleanPrompt
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_TOKENS.has(w));

  const { data: chunks } = await client
    .from('phil_knowledge_chunks')
    .select('content_text, metadata, source_system')
    .eq('nonprofit_id', nonprofitId)
    .order('chunk_index', { ascending: true })
    .limit(60);

  const list = (chunks ?? []) as Array<Record<string, unknown>>;
  const ranked = list
    .map((row) => {
      const meta = (row.metadata as Record<string, unknown> | null) ?? {};
      const label = str(meta.label) || str(row.source_system) || 'Workspace Policy';
      const content = str(row.content_text);
      const score = tokens.length > 0 ? scorePolicyChunk(tokens, content, label) : 1;
      return { label, content, url: str(meta.source_url), score };
    })
    .filter((c) => c.content.length > 0 && c.score > 0)
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0) {
    return {
      text: `I checked ${organizationName}'s indexed policy library and did not find a matching policy chunk for that question yet. Sync your Slack policy channel, Google Docs, Notion, Confluence, or SharePoint handbook in Mind Light Settings -> Channels & Policy Sources.`,
    };
  }

  const top = ranked[0];
  const excerpt = top.content.replace(/\s+/g, ' ').slice(0, 420);
  const cite = top.url ? `<${top.url}|${top.label}>` : `*${top.label}*`;
  return { text: `From ${organizationName}'s policy record (${cite}):\n> ${excerpt}` };
}

export async function appendSlackConversationTurn(
  client: SupabaseClient,
  nonprofitId: string,
  slackChannel: string,
  prompt: string,
  answer: string,
): Promise<void> {
  const nowIso = new Date().toISOString();
  const title = `Slack (${slackChannel})`;
  const { data: existing } = await client
    .from('phil_conversations')
    .select('id, messages')
    .eq('nonprofit_id', nonprofitId)
    .eq('session_title', title)
    .limit(1);
  const cur = Array.isArray(existing)
    ? (existing[0] as Record<string, unknown> | undefined)
    : undefined;
  const prevMsgs = Array.isArray(cur?.messages) ? (cur.messages as unknown[]) : [];
  const nextMsgs = [
    ...prevMsgs.slice(-38),
    { role: 'user', content: prompt, channel: 'slack', created_at: nowIso },
    { role: 'assistant', content: answer, channel: 'slack', created_at: nowIso },
  ];
  if (cur && str(cur.id)) {
    await client
      .from('phil_conversations')
      .update({ messages: nextMsgs, updated_at: nowIso })
      .eq('id', str(cur.id));
  } else {
    await client.from('phil_conversations').insert({
      nonprofit_id: nonprofitId,
      session_title: title,
      assistant_key: 'phil',
      status: 'active',
      messages: nextMsgs,
    });
  }
}
