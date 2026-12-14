/**
 * Questionnaire session store over `public.sms_conversations` (`service_role`)
 * and `JOIN <codeOrId>` published-form lookup (Edge / Deno).
 * Strict TypeScript. Zero `any`. Zero em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  createQuestionnaireSession,
  deriveShortFormCode,
  isSessionActiveForTurn,
} from './engine.ts';
import { parseQuestionnaireFormRow } from './parser.ts';
import type { PhoneQuestionnaireSessionV1, PhoneQuestionnaireTransport } from './types.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JOIN_COMMAND_RE =
  /^(?:join|form|survey|questionnaire|cuestionario|问卷)\s+([a-zA-Z0-9-]{4,36})$/i;

export function normalizeE164Phone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .replace(/^whatsapp:/i, '')
    .trim();
  if (!cleaned) return null;
  const digits = cleaned.replace(/\D/g, '');
  if (cleaned.startsWith('+') && /^\+[1-9]\d{6,14}$/.test(`+${digits}`)) {
    return `+${digits}`;
  }
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return null;
}

function extractSessionFromMessages(rawMessages: unknown): PhoneQuestionnaireSessionV1 | null {
  const candidate = Array.isArray(rawMessages) ? rawMessages[0] : rawMessages;
  if (!candidate || typeof candidate !== 'object') return null;
  const rec = candidate as Record<string, unknown>;
  if (rec.kind !== 'phone_questionnaire_session_v1') return null;
  if (typeof rec.formId !== 'string' || typeof rec.nonprofitId !== 'string') return null;
  return rec as unknown as PhoneQuestionnaireSessionV1;
}

export interface StoredQuestionnaireRow {
  readonly rowId: string;
  readonly session: PhoneQuestionnaireSessionV1;
}

/** Load the most recent questionnaire session for `phone`, if any. */
export async function loadLatestQuestionnaireSession(
  client: SupabaseClient,
  rawPhone: string,
): Promise<StoredQuestionnaireRow | null> {
  const phone = normalizeE164Phone(rawPhone);
  if (!phone) return null;
  try {
    const { data, error } = await client
      .from('sms_conversations')
      .select(
        'id, nonprofit_id, phone, channel, messages, message_count, last_message_at, updated_at',
      )
      .eq('phone', phone)
      .order('updated_at', { ascending: false })
      .limit(5);
    if (error || !Array.isArray(data)) return null;
    for (const raw of data) {
      const row = raw as Record<string, unknown>;
      const session = extractSessionFromMessages(row.messages);
      if (session && typeof row.id === 'string') {
        return { rowId: row.id, session };
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** Persist a `PhoneQuestionnaireSessionV1` row in `public.sms_conversations`. */
export async function saveQuestionnaireSession(
  client: SupabaseClient,
  session: PhoneQuestionnaireSessionV1,
  existingRowId?: string | null,
): Promise<string | null> {
  const dbChannel: 'sms' | 'whatsapp' = session.transport === 'whatsapp' ? 'whatsapp' : 'sms';
  const payload = {
    nonprofit_id: session.nonprofitId,
    phone: session.phone,
    channel: dbChannel,
    messages: [session],
    message_count: Object.keys(session.draftAnswers).length + 1,
    last_message_at: session.updatedAt,
    updated_at: session.updatedAt,
  };

  if (existingRowId) {
    const { error } = await client
      .from('sms_conversations')
      .update(payload)
      .eq('id', existingRowId);
    return error ? null : existingRowId;
  }

  // Reuse an existing session row for `(nonprofit_id, phone)` when present
  const existing = await client
    .from('sms_conversations')
    .select('id, messages')
    .eq('nonprofit_id', session.nonprofitId)
    .eq('phone', session.phone)
    .limit(5);
  const reusableId = Array.isArray(existing.data)
    ? (existing.data as Array<Record<string, unknown>>).find(
        (r) => extractSessionFromMessages(r.messages) !== null,
      )?.id
    : undefined;

  if (typeof reusableId === 'string' && reusableId) {
    const { error } = await client.from('sms_conversations').update(payload).eq('id', reusableId);
    return error ? null : reusableId;
  }

  const { data, error } = await client
    .from('sms_conversations')
    .insert(payload)
    .select('id')
    .single();
  if (error || !data) return null;
  return String((data as Record<string, unknown>).id ?? '');
}

/** Cancel any open questionnaire session on `phone` (e.g. when respondent texts `STOP`). */
export async function cancelOpenQuestionnaireSessionsForPhone(
  client: SupabaseClient,
  rawPhone: string,
  nowIso = new Date().toISOString(),
): Promise<number> {
  const phone = normalizeE164Phone(rawPhone);
  if (!phone) return 0;
  const { data, error } = await client
    .from('sms_conversations')
    .select('id, messages')
    .eq('phone', phone)
    .limit(10);
  if (error || !Array.isArray(data)) return 0;
  let cancelledCount = 0;
  for (const raw of data) {
    const row = raw as Record<string, unknown>;
    const rowId = typeof row.id === 'string' ? row.id : '';
    const session = extractSessionFromMessages(row.messages);
    if (!rowId || !session) continue;
    if (session.status === 'collecting' || session.status === 'awaiting_confirm') {
      const updated: PhoneQuestionnaireSessionV1 = {
        ...session,
        status: 'cancelled',
        updatedAt: nowIso,
      };
      await saveQuestionnaireSession(client, updated, rowId);
      cancelledCount += 1;
    }
  }
  return cancelledCount;
}

export function extractJoinFormToken(text: string): string | null {
  const trimmed = text.trim();
  const cmd = trimmed.match(JOIN_COMMAND_RE);
  if (cmd) return cmd[1].toLowerCase();
  const urlMatch = trimmed.match(
    /\/f\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i,
  );
  if (urlMatch) return urlMatch[1].toLowerCase();
  return null;
}

/** Start a session from an inbound `JOIN <codeOrUuid>` command against published forms only. */
export async function startSessionFromJoinCommand(
  client: SupabaseClient,
  args: {
    phone: string;
    token: string;
    transport: PhoneQuestionnaireTransport;
    localeHint?: string | null;
    nowIso?: string;
  },
): Promise<{ session: PhoneQuestionnaireSessionV1; openingPrompt: string } | null> {
  const cleanPhone = normalizeE164Phone(args.phone);
  if (!cleanPhone) return null;
  const token = args.token.trim().toLowerCase();

  const cols =
    'id, nonprofit_id, program_id, title, description, questions, confirmation_message, is_active, allow_anonymous';
  let matchedRow: Record<string, unknown> | null = null;

  if (UUID_RE.test(token)) {
    const { data, error } = await client
      .from('nonprofit_forms')
      .select(cols)
      .eq('id', token)
      .eq('is_active', true)
      .eq('allow_anonymous', true)
      .maybeSingle();
    if (!error && data) matchedRow = data as Record<string, unknown>;
  } else {
    const { data, error } = await client
      .from('nonprofit_forms')
      .select(cols)
      .eq('is_active', true)
      .eq('allow_anonymous', true)
      .order('updated_at', { ascending: false })
      .limit(50);
    if (!error && Array.isArray(data)) {
      matchedRow =
        (data as Array<Record<string, unknown>>).find((r) => {
          const id = String(r.id ?? '').toLowerCase();
          return deriveShortFormCode(id) === token || id.startsWith(token);
        }) ?? null;
    }
  }

  if (!matchedRow) return null;
  const descriptor = parseQuestionnaireFormRow(matchedRow);
  if (!descriptor) return null;
  const nonprofitId = String(matchedRow.nonprofit_id ?? '');
  const formId = String(matchedRow.id ?? '');
  if (!nonprofitId || !formId) return null;

  const { data: orgData } = await client
    .from('nonprofits')
    .select('id, name')
    .eq('id', nonprofitId)
    .maybeSingle();
  const nonprofitName =
    typeof (orgData as Record<string, unknown> | null)?.name === 'string'
      ? String((orgData as Record<string, unknown>).name)
      : 'Nonprofit Team';

  // Enrich known non-restricted person / volunteer context when phone matches in this org
  const [{ data: volRows }, { data: personRows }] = await Promise.all([
    client
      .from('volunteer_people')
      .select('id, first_name, last_name, email, phone')
      .eq('nonprofit_id', nonprofitId)
      .eq('phone', cleanPhone)
      .limit(1),
    client
      .from('people')
      .select('id, display_name, email, phone, restricted, preferred_language')
      .eq('nonprofit_id', nonprofitId)
      .eq('phone', cleanPhone)
      .eq('restricted', false)
      .is('deleted_at', null)
      .limit(1),
  ]);
  const vol = Array.isArray(volRows) && volRows[0] ? (volRows[0] as Record<string, unknown>) : null;
  const person =
    Array.isArray(personRows) && personRows[0] ? (personRows[0] as Record<string, unknown>) : null;
  const respondentName =
    (typeof person?.display_name === 'string' && person.display_name.trim()) ||
    [vol?.first_name, vol?.last_name]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .join(' ') ||
    null;
  const respondentEmail =
    (typeof person?.email === 'string' && person.email.trim()) ||
    (typeof vol?.email === 'string' && vol.email.trim()) ||
    null;
  const locale =
    args.localeHint ??
    (typeof person?.preferred_language === 'string' ? person.preferred_language : 'en');

  const created = createQuestionnaireSession({
    sessionId: crypto.randomUUID(),
    nonprofitId,
    nonprofitName,
    formId,
    programId: typeof matchedRow.program_id === 'string' ? matchedRow.program_id : null,
    transport: args.transport,
    phone: cleanPhone,
    locale,
    descriptor,
    personId: typeof person?.id === 'string' ? person.id : null,
    volunteerId: typeof vol?.id === 'string' ? vol.id : null,
    respondentName,
    respondentEmail,
    nowIso: args.nowIso,
  });
  await saveQuestionnaireSession(client, created.session);
  return created;
}

export { isSessionActiveForTurn };
