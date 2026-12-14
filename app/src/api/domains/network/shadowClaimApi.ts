import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import type {
  ClaimShadowMagicPacketInput,
  ClaimShadowMagicPacketResult,
  DbError,
  MagicPacketClarificationReply,
  MagicPacketDbClient,
  MagicPacketViewPayload,
  ReplyToMagicPacketInput,
} from './magicPacketTypes';

export const MAGIC_PACKET_EDGE_FN = 'network-magic-packet';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const dbClient = (): MagicPacketDbClient => api.supabase as unknown as MagicPacketDbClient;
const fail = <T>(message: string): ApiResponse<T> => ({ data: null, error: new Error(message) });
const toError = (err: DbError | null, fallback: string): Error =>
  new Error(err?.message?.trim() || fallback);

export async function readMagicPacketByToken(
  rawToken: string,
): Promise<ApiResponse<MagicPacketViewPayload>> {
  const token = rawToken.trim();
  if (!token) return fail('A valid magic packet token is required.');

  const res = await dbClient().functions.invoke<MagicPacketViewPayload>(MAGIC_PACKET_EDGE_FN, {
    body: { action: 'read', token },
  });
  if (res.error || !res.data) {
    return {
      data: null,
      error: toError(res.error, 'This sealed packet link is invalid, expired, or revoked.'),
    };
  }
  return { data: res.data, error: null };
}

export async function replyToMagicPacket(
  input: ReplyToMagicPacketInput,
): Promise<ApiResponse<MagicPacketClarificationReply>> {
  const token = input.rawToken.trim();
  const authorName = input.authorName.trim();
  const body = input.body.trim();
  if (!token) return fail('A valid magic packet token is required.');
  if (!authorName) return fail('Enter your name before sending a clarification.');
  if (authorName.length > 120) return fail('Author name must be 120 characters or fewer.');
  if (!body) return fail('Enter a clarification question before sending.');
  if (body.length > 2000) return fail('Clarification reply must be 2000 characters or fewer.');

  const res = await dbClient().functions.invoke<MagicPacketClarificationReply>(
    MAGIC_PACKET_EDGE_FN,
    {
      body: {
        action: 'reply',
        token,
        authorName,
        body,
        citationId: input.citationId?.trim() || null,
      },
    },
  );
  if (res.error || !res.data) {
    return {
      data: null,
      error: toError(res.error, 'Could not deliver clarification reply. Try again.'),
    };
  }
  return { data: res.data, error: null };
}

export async function claimShadowMagicPacket(
  input: ClaimShadowMagicPacketInput,
): Promise<ApiResponse<ClaimShadowMagicPacketResult>> {
  const token = input.rawToken.trim();
  const principalId = input.principalId.trim();
  if (!token) return fail('A valid magic packet token is required.');
  if (!principalId || !UUID_PATTERN.test(principalId)) {
    return fail('Select a valid claimed workspace principal before claiming.');
  }

  const res = await dbClient().functions.invoke<ClaimShadowMagicPacketResult>(
    MAGIC_PACKET_EDGE_FN,
    {
      body: {
        action: 'claim_shadow',
        token,
        principalId,
      },
    },
  );
  if (res.error || !res.data) {
    return {
      data: null,
      error: toError(res.error, 'Could not claim this sealed packet into your workspace.'),
    };
  }
  return { data: res.data, error: null };
}
