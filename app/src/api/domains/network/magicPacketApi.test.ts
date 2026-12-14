import { beforeEach, describe, expect, it, vi } from 'vitest';

interface MockResponse {
  data: unknown;
  error: { message: string } | null;
}

const tableResponses = new Map<string, MockResponse[]>();
const insertedPayloads = new Map<string, Record<string, unknown>[]>();
const updatedPayloads = new Map<string, Record<string, unknown>[]>();
const invokeMock = vi.fn();

function queueResponse(table: string, data: unknown, error: { message: string } | null = null) {
  const list = tableResponses.get(table) ?? [];
  list.push({ data, error });
  tableResponses.set(table, list);
}

function nextResponse(table: string): MockResponse {
  return tableResponses.get(table)?.shift() ?? { data: null, error: null };
}

function makeChain(table: string) {
  const chain: Record<string, unknown> = {};
  Object.assign(chain, {
    select: () => chain,
    insert: (payload: Record<string, unknown>) => {
      const list = insertedPayloads.get(table) ?? [];
      list.push(payload);
      insertedPayloads.set(table, list);
      return chain;
    },
    update: (payload: Record<string, unknown>) => {
      const list = updatedPayloads.get(table) ?? [];
      list.push(payload);
      updatedPayloads.set(table, list);
      return chain;
    },
    eq: () => chain,
    in: () => chain,
    is: () => chain,
    order: () => chain,
    limit: () => Promise.resolve(nextResponse(table)),
    single: () => Promise.resolve(nextResponse(table)),
    maybeSingle: () => Promise.resolve(nextResponse(table)),
    then: (onFulfilled: (v: MockResponse) => unknown) =>
      Promise.resolve(nextResponse(table)).then(onFulfilled),
  });
  return chain;
}

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      from: (table: string) => makeChain(table),
      auth: {
        getUser: () => Promise.resolve({ data: { user: { id: 'user-ed-1' } }, error: null }),
      },
      functions: {
        invoke: (...args: unknown[]) => invokeMock(...args),
      },
    },
  },
}));

const {
  deriveReceiptStage,
  getSealedPacketStatusTrail,
  listSealedPacketContext,
  readMagicPacketByToken,
  replyToMagicPacket,
  revokeSealedPacketAccess,
  sendSealedPacket,
  sha256Hex,
} = await import('./magicPacketApi');

beforeEach(() => {
  tableResponses.clear();
  insertedPayloads.clear();
  updatedPayloads.clear();
  invokeMock.mockReset();
});

describe('magicPacketApi', () => {
  it('hashes magic tokens to 64-char SHA-256 hex and derives receipt stages', async () => {
    const hash = await sha256Hex('sample-magic-token');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);

    const future = new Date(Date.now() + 86_400_000).toISOString();
    const past = new Date(Date.now() - 86_400_000).toISOString();

    expect(deriveReceiptStage('sent', 'approved', future)).toBe('sent');
    expect(deriveReceiptStage('opened', 'approved', future)).toBe('opened');
    expect(deriveReceiptStage('replied', 'approved', future)).toBe('replied');
    expect(deriveReceiptStage('opened', 'revoked', future)).toBe('revoked');
    expect(deriveReceiptStage('sent', null, past)).toBe('expired');
  });

  it('sends a live time-bounded room packet with hashed token and creates access grant', async () => {
    const future = new Date(Date.now() + 14 * 86_400_000).toISOString();
    queueResponse('warm_intro_threads', {
      id: 'thread-1',
      sender_org_id: 'mind-light-test-nonprofit',
      target_org_name: 'Sierra Valley Foundation',
      target_email: 'grants@sierravalley.org',
      status: 'sent',
      subject: '2026 Youth Literacy Sealed Packet',
      expires_at: future,
      created_at: '2026-12-07T12:00:00Z',
      updated_at: '2026-12-07T12:00:00Z',
    });
    queueResponse('data_room_access_grants', {
      id: 'grant-access-1',
      nonprofit_id: 'mind-light-test-nonprofit',
      requester_org_id: 'principal-1',
      requester_org_name: 'Sierra Valley Foundation',
      access_tier: 'standard',
      status: 'approved',
      approved_at: '2026-12-07T12:00:00Z',
      revoked_at: null,
      created_at: '2026-12-07T12:00:00Z',
    });
    queueResponse('bilateral_workspace_grants', { id: 'bilateral-1' });

    const res = await sendSealedPacket({
      senderOrgId: 'mind-light-test-nonprofit',
      recipientKind: 'partner_room',
      partnerGrantId: 'bilateral-1',
      granteePrincipalId: 'principal-1',
      recipientName: 'Sierra Valley Foundation',
      recipientEmail: 'grants@sierravalley.org',
      deliveryMode: 'live_time_bounded_room',
      subject: '2026 Youth Literacy Sealed Packet',
      messageBody: 'Sharing our verified Form 990 and program outcomes.',
      expiresInDays: 14,
    });

    expect(res.error).toBeNull();
    expect(res.data?.receipt.stage).toBe('sent');
    expect(res.data?.receipt.accessGrantId).toBe('grant-access-1');
    expect(res.data?.magicUrlPath).toMatch(/^\/p\/[0-9a-f]{48}$/);

    const threadInsert = insertedPayloads.get('warm_intro_threads')?.[0];
    expect(String(threadInsert?.magic_token_hash)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects invalid external email and out-of-bounds expiry before touching DB', async () => {
    const badEmail = await sendSealedPacket({
      senderOrgId: 'mind-light-test-nonprofit',
      recipientKind: 'external_email',
      recipientName: 'External Funder',
      recipientEmail: 'not-an-email',
      deliveryMode: 'frozen_pdf_snapshot',
      subject: 'Packet',
      messageBody: 'Cover note',
    });
    expect(badEmail.error?.message).toMatch(/valid external recipient email/i);
    expect(insertedPayloads.size).toBe(0);

    const badExpiry = await sendSealedPacket({
      senderOrgId: 'mind-light-test-nonprofit',
      recipientKind: 'external_email',
      recipientName: 'External Funder',
      recipientEmail: 'grants@funder.org',
      deliveryMode: 'live_time_bounded_room',
      subject: 'Packet',
      messageBody: 'Cover note',
      expiresInDays: 365,
    });
    expect(badExpiry.error?.message).toMatch(/between 1 and 90 days/i);
  });

  it('revokes thread, data room access grant, and bilateral grant together', async () => {
    queueResponse('warm_intro_threads', { id: 'thread-1', status: 'expired' });
    queueResponse('data_room_access_grants', { id: 'grant-access-1', status: 'revoked' });
    queueResponse('bilateral_workspace_grants', { id: 'bilateral-1', status: 'revoked' });

    const res = await revokeSealedPacketAccess({
      nonprofitId: 'mind-light-test-nonprofit',
      threadId: 'thread-1',
      accessGrantId: 'grant-access-1',
      bilateralGrantId: 'bilateral-1',
    });

    expect(res.error).toBeNull();
    expect(res.data?.stage).toBe('revoked');
    expect(updatedPayloads.get('warm_intro_threads')?.[0]?.status).toBe('expired');
    expect(updatedPayloads.get('data_room_access_grants')?.[0]?.status).toBe('revoked');
    expect(updatedPayloads.get('bilateral_workspace_grants')?.[0]?.status).toBe('revoked');
  });

  it('loads sealed packet context and status trail across all four network tables', async () => {
    const future = new Date(Date.now() + 7 * 86_400_000).toISOString();
    queueResponse('funder_data_rooms', {
      nonprofit_id: 'mind-light-test-nonprofit',
      status: 'active',
      standard_room_enabled: true,
      allowed_sections: ['overview', 'financials', 'programs'],
    });
    queueResponse('bilateral_workspace_grants', [
      {
        id: 'bilateral-1',
        grantor_nonprofit_id: 'mind-light-test-nonprofit',
        grantee_principal_id: 'principal-1',
        relationship_kind: 'foundation_grantee_room',
        granted_scopes: ['assertions:read', 'financials:summary'],
        status: 'active',
        expires_at: future,
      },
    ]);
    queueResponse('data_room_access_grants', [
      {
        id: 'grant-access-1',
        nonprofit_id: 'mind-light-test-nonprofit',
        requester_org_id: 'principal-1',
        requester_org_name: 'Sierra Valley Foundation',
        access_tier: 'standard',
        status: 'approved',
        approved_at: '2026-12-06T10:00:00Z',
        revoked_at: null,
        created_at: '2026-12-06T10:00:00Z',
      },
    ]);
    queueResponse('warm_intro_threads', [
      {
        id: 'thread-1',
        sender_org_id: 'mind-light-test-nonprofit',
        target_org_name: 'Sierra Valley Foundation',
        target_email: 'grants@sierravalley.org',
        status: 'opened',
        subject: 'Youth Literacy Packet',
        expires_at: future,
        created_at: '2026-12-06T10:00:00Z',
        updated_at: '2026-12-06T14:30:00Z',
      },
    ]);

    const ctx = await listSealedPacketContext('mind-light-test-nonprofit');
    expect(ctx.error).toBeNull();
    expect(ctx.data?.partnerRooms[0]?.partnerName).toBe('Sierra Valley Foundation');
    expect(ctx.data?.receipts[0]?.stage).toBe('opened');
    expect(ctx.data?.receipts[0]?.deliveryMode).toBe('live_time_bounded_room');

    queueResponse('funder_data_rooms', {
      status: 'active',
      standard_room_enabled: true,
      allowed_sections: [],
    });
    queueResponse('bilateral_workspace_grants', []);
    queueResponse('data_room_access_grants', []);
    queueResponse('warm_intro_threads', [
      {
        id: 'thread-2',
        sender_org_id: 'mind-light-test-nonprofit',
        target_org_name: 'Bay Area Fund',
        target_email: 'review@bayfund.org',
        status: 'replied',
        subject: 'Annual Report',
        expires_at: future,
        created_at: '2026-12-05T10:00:00Z',
        updated_at: '2026-12-05T16:00:00Z',
      },
    ]);

    const trail = await getSealedPacketStatusTrail('mind-light-test-nonprofit', 'thread-2');
    expect(trail.error).toBeNull();
    expect(trail.data).toHaveLength(1);
    expect(trail.data?.[0]?.stage).toBe('replied');
  });

  it('reads and replies to zero-signup magic packets via Edge Function', async () => {
    invokeMock.mockResolvedValueOnce({
      data: {
        threadId: 'thread-1',
        nonprofitId: 'mind-light-test-nonprofit',
        nonprofitName: 'Oak Street Community Services',
        ein: '94-1234567',
        packetTitle: '2026 Youth Literacy Sealed Packet',
        deliveryMode: 'live_time_bounded_room',
        status: 'opened',
        sentAt: '2026-12-06T10:00:00Z',
        expiresAt: '2026-12-20T10:00:00Z',
        redactionNotice:
          'Excluded: individual donor PII, survivor/client identities, staff home data',
        sections: [],
        citations: [],
        replies: [],
        canClaimWorkspace: true,
      },
      error: null,
    });

    const view = await readMagicPacketByToken('abc123token');
    expect(view.error).toBeNull();
    expect(view.data?.nonprofitName).toBe('Oak Street Community Services');
    expect(invokeMock).toHaveBeenCalledWith('network-magic-packet', {
      body: { action: 'read', token: 'abc123token' },
    });

    invokeMock.mockResolvedValueOnce({
      data: {
        id: 'reply-1',
        authorLabel: 'Elena Torres (Program Officer)',
        body: 'Can you confirm the Q3 literacy cohort count?',
        citationId: 'cit-1',
        createdAt: '2026-12-07T09:00:00Z',
      },
      error: null,
    });

    const reply = await replyToMagicPacket({
      rawToken: 'abc123token',
      authorName: 'Elena Torres (Program Officer)',
      body: 'Can you confirm the Q3 literacy cohort count?',
      citationId: 'cit-1',
    });
    expect(reply.error).toBeNull();
    expect(reply.data?.id).toBe('reply-1');
  });
});
