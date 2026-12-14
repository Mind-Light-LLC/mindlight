import { describe, it, expect, vi, beforeEach } from 'vitest';
import { grantsApi } from './grantsApi';

// ═══════════════════════════════════════════════════════════════════════════
// GRANTS DOMAIN API — COMPREHENSIVE UNIT TESTS
// ═══════════════════════════════════════════════════════════════════════════

vi.mock('@api/client', () => ({
  default: {
    list: vi.fn(),
    get: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
    invoke: vi.fn(),
    upsert: vi.fn(),
    insert: vi.fn(),
    query: vi.fn(),
    registerSchema: vi.fn(),
  },
}));

import originalApi from '@api/client';
const api = originalApi as any;

const mockedApi = api as any;

describe('grantsApi', () => {
  beforeEach(() => vi.clearAllMocks());

  // ── Core CRUD ──────────────────────────────────────────────────────────

  describe('CRUD operations', () => {
    it('list - calls mockedApi.list on nonprofit_grant_applications with nonprofit_id filter and orderBy', async () => {
      mockedApi.list.mockResolvedValueOnce({ data: [], error: null });
      await grantsApi.list('np-123');
      expect(mockedApi.list).toHaveBeenCalledWith(
        'nonprofit_grant_applications',
        { nonprofit_id: 'np-123' },
        { orderBy: 'created_at' },
      );
    });

    it('get - calls mockedApi.get on nonprofit_grant_applications with the grant id', async () => {
      mockedApi.get.mockResolvedValueOnce({ data: { id: 'g1' }, error: null });
      await grantsApi.get('g1');
      expect(mockedApi.get).toHaveBeenCalledWith('nonprofit_grant_applications', 'g1');
    });

    it('create - calls mockedApi.create on nonprofit_grant_applications with full payload', async () => {
      const payload = { funder_name: 'Test', amount_requested: 5000, nonprofit_id: 'np-1' };
      mockedApi.create.mockResolvedValueOnce({ data: { id: 'g2' }, error: null });
      await grantsApi.create(payload);
      expect(mockedApi.create).toHaveBeenCalledWith('nonprofit_grant_applications', payload);
    });

    it('update - calls mockedApi.update on nonprofit_grant_applications with id and data', async () => {
      mockedApi.update.mockResolvedValueOnce({ data: {}, error: null });
      await grantsApi.update('g1', { status: 'awarded' });
      expect(mockedApi.update).toHaveBeenCalledWith('nonprofit_grant_applications', 'g1', {
        status: 'awarded',
      });
    });

    it('delete - calls mockedApi.delete on nonprofit_grant_applications with the grant id', async () => {
      mockedApi.delete.mockResolvedValueOnce({ error: null });
      await grantsApi.delete('g1');
      expect(mockedApi.delete).toHaveBeenCalledWith('nonprofit_grant_applications', 'g1');
    });
  });

  // ── Edge Functions ─────────────────────────────────────────────────────

  describe('edge function invocations', () => {
    it('generateProposal - invokes grant-api with action=generate-proposal', async () => {
      mockedApi.invoke.mockResolvedValueOnce({ data: { proposal: '...' }, error: null });
      await grantsApi.generateProposal({ grantId: 'g1' });
      expect(mockedApi.invoke).toHaveBeenCalledWith('grant-api', {
        action: 'generate-proposal',
        grantId: 'g1',
      });
    });

    it('verifySam - invokes nonprofit-api with action=verify-sam', async () => {
      mockedApi.invoke.mockResolvedValueOnce({ data: { registered: true }, error: null });
      await grantsApi.verifySam({ uei: 'ABC123' });
      expect(mockedApi.invoke).toHaveBeenCalledWith('nonprofit-api', {
        action: 'verify-sam',
        uei: 'ABC123',
      });
    });
  });

  // ── Opportunities ──────────────────────────────────────────────────────

  describe('createOpportunity', () => {
    it('creates a grant_opportunities record', async () => {
      mockedApi.create.mockResolvedValueOnce({ data: { id: 'opp-1' }, error: null });
      await grantsApi.createOpportunity({ title: 'New Grant' });
      expect(mockedApi.create).toHaveBeenCalledWith('grant_opportunities', { title: 'New Grant' });
    });
  });

  // ── Knowledge Base ─────────────────────────────────────────────────────

  describe('knowledge base operations', () => {
    it('listKnowledgeBase — lists docs by nonprofit_id', async () => {
      mockedApi.list.mockResolvedValueOnce({ data: [], error: null });
      await grantsApi.listKnowledgeBase('np-1');
      expect(mockedApi.list).toHaveBeenCalledWith(
        'nonprofit_knowledge_base',
        { nonprofit_id: 'np-1' },
        { orderBy: 'created_at' },
      );
    });

    it('createKnowledgeBase — creates a knowledge base entry', async () => {
      mockedApi.create.mockResolvedValueOnce({ data: { id: 'kb-1' }, error: null });
      await grantsApi.createKnowledgeBase({ content: 'test' });
      expect(mockedApi.create).toHaveBeenCalledWith('nonprofit_knowledge_base', {
        content: 'test',
      });
    });

    it('deleteKnowledgeBase — deletes by id', async () => {
      mockedApi.delete.mockResolvedValueOnce({ error: null });
      await grantsApi.deleteKnowledgeBase('kb-1');
      expect(mockedApi.delete).toHaveBeenCalledWith('nonprofit_knowledge_base', 'kb-1');
    });
  });

  // ── Boilerplate ────────────────────────────────────────────────────────

  describe('boilerplate operations', () => {
    it('listBoilerplate — lists by nonprofit_id', async () => {
      mockedApi.list.mockResolvedValueOnce({ data: [], error: null });
      await grantsApi.listBoilerplate('np-1');
      expect(mockedApi.list).toHaveBeenCalledWith(
        'nonprofit_boilerplate',
        { nonprofit_id: 'np-1' },
        { orderBy: 'created_at' },
      );
    });

    it('createBoilerplate — creates a boilerplate entry', async () => {
      mockedApi.create.mockResolvedValueOnce({ data: {}, error: null });
      await grantsApi.createBoilerplate({ category: 'mission', content: 'text' });
      expect(mockedApi.create).toHaveBeenCalledWith('nonprofit_boilerplate', {
        category: 'mission',
        content: 'text',
      });
    });

    it('updateBoilerplate — updates by id', async () => {
      mockedApi.update.mockResolvedValueOnce({ data: {}, error: null });
      await grantsApi.updateBoilerplate('bp-1', { content: 'updated' });
      expect(mockedApi.update).toHaveBeenCalledWith('nonprofit_boilerplate', 'bp-1', {
        content: 'updated',
      });
    });

    it('deleteBoilerplate — deletes by id', async () => {
      mockedApi.delete.mockResolvedValueOnce({ error: null });
      await grantsApi.deleteBoilerplate('bp-1');
      expect(mockedApi.delete).toHaveBeenCalledWith('nonprofit_boilerplate', 'bp-1');
    });
  });

  // ── Grant Applications ─────────────────────────────────────────────────

  describe('application operations', () => {
    it('listApplications — lists by nonprofit_id with ordering', async () => {
      mockedApi.list.mockResolvedValueOnce({ data: [], error: null });
      await grantsApi.listApplications('np-1');
      expect(mockedApi.list).toHaveBeenCalledWith(
        'nonprofit_grant_applications',
        { nonprofit_id: 'np-1' },
        { orderBy: 'created_at' },
      );
    });

    it('upsertApplication — upserts with conflict key', async () => {
      mockedApi.upsert.mockResolvedValueOnce({ data: {}, error: null });
      const data = { nonprofit_id: 'np-1', grant_opportunity_id: 'g-1', status: 'saved' };
      await grantsApi.upsertApplication(data, 'nonprofit_id,grant_opportunity_id');
      expect(mockedApi.upsert).toHaveBeenCalledWith(
        'nonprofit_grant_applications',
        data,
        'nonprofit_id,grant_opportunity_id',
      );
    });
  });

  // ── Grant Profiles ─────────────────────────────────────────────────────

  describe('grant profiles', () => {
    it('getGrantProfile — gets by id', async () => {
      mockedApi.get.mockResolvedValueOnce({ data: { algorithm_weights: {} }, error: null });
      await grantsApi.getGrantProfile('np-1');
      expect(mockedApi.get).toHaveBeenCalledWith('nonprofit_grant_profiles', 'np-1');
    });
  });

  // ── Feedback ────────────────────────────────────────────────────────────

  describe('feedback', () => {
    it('logFeedback — inserts into resonance_feedback_log', async () => {
      mockedApi.insert.mockResolvedValueOnce({ error: null });
      const feedback = { nonprofit_id: 'np-1', grant_id: 'g-1', outcome_value: 0.8 };
      await grantsApi.logFeedback(feedback);
      expect(mockedApi.insert).toHaveBeenCalledWith('resonance_feedback_log', feedback);
    });
  });

  // ── Query Passthroughs ──────────────────────────────────────────────────

  describe('query passthroughs', () => {
    const mockBuilder = vi.fn();

    it('queryOpportunities — queries grant_opportunities', async () => {
      mockedApi.query.mockResolvedValueOnce({ data: [], error: null });
      await grantsApi.queryOpportunities(mockBuilder);
      expect(mockedApi.query).toHaveBeenCalledWith('grant_opportunities', mockBuilder);
    });

    it('queryNonprofitGrants - queries canonical nonprofit_grant_applications', async () => {
      mockedApi.query.mockResolvedValueOnce({ data: [], error: null });
      await grantsApi.queryNonprofitGrants(mockBuilder);
      expect(mockedApi.query).toHaveBeenCalledWith('nonprofit_grant_applications', mockBuilder);
    });

    it('queryApplications — queries nonprofit_grant_applications', async () => {
      mockedApi.query.mockResolvedValueOnce({ data: [], error: null });
      await grantsApi.queryApplications(mockBuilder);
      expect(mockedApi.query).toHaveBeenCalledWith('nonprofit_grant_applications', mockBuilder);
    });

    it('queryGoals — queries nonprofit_goals', async () => {
      mockedApi.query.mockResolvedValueOnce({ data: [], error: null });
      await grantsApi.queryGoals(mockBuilder);
      expect(mockedApi.query).toHaveBeenCalledWith('nonprofit_goals', mockBuilder);
    });

    it('queryFoundations — queries foundation_profiles', async () => {
      mockedApi.query.mockResolvedValueOnce({ data: [], error: null });
      await grantsApi.queryFoundations(mockBuilder);
      expect(mockedApi.query).toHaveBeenCalledWith('foundation_profiles', mockBuilder);
    });

    it('queryOutputs — queries nonprofit_outputs', async () => {
      mockedApi.query.mockResolvedValueOnce({ data: [], error: null });
      await grantsApi.queryOutputs(mockBuilder);
      expect(mockedApi.query).toHaveBeenCalledWith('nonprofit_outputs', mockBuilder);
    });
  });

  // ── Schema Registration Guard ───────────────────────────────────────────

  describe('schema registration guard', () => {
    it('loads cleanly when @api/client is partially mocked without registerSchema', async () => {
      vi.resetModules();
      vi.doMock('@api/client', () => ({
        default: {
          invoke: vi.fn(),
        },
      }));
      const { grantsApi: partialGrantsApi } = await import('./grantsApi');
      expect(typeof partialGrantsApi.list).toBe('function');
      vi.doUnmock('@api/client');
    });
  });
});
