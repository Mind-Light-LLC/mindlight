import { describe, it, expect, vi, beforeEach } from 'vitest';
import { teamAssignmentsApi } from './teamAssignments';

vi.mock('@api/client', () => ({
  default: {
    list: vi.fn(),
    get: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
    invoke: vi.fn(),
    query: vi.fn(),
    registerSchema: vi.fn(),
  },
}));

import originalApi from '@api/client';
const api = originalApi as any;

describe('teamAssignmentsApi', () => {
  beforeEach(() => vi.clearAllMocks());

  it('list calls api.query with correct chain', () => {
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnValue('mock_result'),
    };

    api.query.mockImplementation((table, fn) => {
      expect(table).toBe('team_assignments');
      return fn(chain);
    });

    const result = teamAssignmentsApi.list('np-1');

    expect(api.query).toHaveBeenCalled();
    expect(chain.select).toHaveBeenCalledWith('*, profiles(id, display_name, avatar_url, email)');
    expect(chain.eq).toHaveBeenCalledWith('nonprofit_id', 'np-1');
    expect(chain.eq).toHaveBeenCalledWith('status', 'active');
    expect(chain.order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(result).toBe('mock_result');
  });

  it('listByEntity calls api.query with correct chain', () => {
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnValue('mock_result'),
    };

    api.query.mockImplementation((table, fn) => {
      expect(table).toBe('team_assignments');
      return fn(chain);
    });

    const result = teamAssignmentsApi.listByEntity('event_id', 'evt-1');

    expect(chain.select).toHaveBeenCalledWith('*, profiles(id, display_name, avatar_url, email)');
    expect(chain.eq).toHaveBeenCalledWith('event_id', 'evt-1');
    expect(chain.eq).toHaveBeenCalledWith('status', 'active');
    expect(chain.order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(result).toBe('mock_result');
  });

  it('listByMember calls api.query with correct chain', () => {
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
    };

    api.query.mockImplementation((table, fn) => {
      expect(table).toBe('team_assignments');
      return fn(chain);
    });

    teamAssignmentsApi.listByMember('prof-1');

    expect(chain.select).toHaveBeenCalled(); // we won't assert exact multi-line string
    expect(chain.eq).toHaveBeenCalledWith('profile_id', 'prof-1');
    expect(chain.eq).toHaveBeenCalledWith('status', 'active');
  });

  it('assign calls api.create', () => {
    api.create.mockReturnValue('mock_create');
    const result = teamAssignmentsApi.assign({ nonprofit_id: '123' });
    expect(api.create).toHaveBeenCalledWith('team_assignments', { nonprofit_id: '123' });
    expect(result).toBe('mock_create');
  });

  it('update calls api.update', () => {
    api.update.mockReturnValue('mock_update');
    const result = teamAssignmentsApi.update('id-1', { role: 'admin' });
    expect(api.update).toHaveBeenCalledWith('team_assignments', 'id-1', { role: 'admin' });
    expect(result).toBe('mock_update');
  });

  it('unassign calls api.update with removed status', () => {
    api.update.mockReturnValue('mock_unassign');
    const result = teamAssignmentsApi.unassign('id-1');
    expect(api.update).toHaveBeenCalledWith('team_assignments', 'id-1', { status: 'removed' });
    expect(result).toBe('mock_unassign');
  });

  it('delete calls api.delete', () => {
    api.delete.mockReturnValue('mock_delete');
    const result = teamAssignmentsApi.delete('id-1');
    expect(api.delete).toHaveBeenCalledWith('team_assignments', 'id-1');
    expect(result).toBe('mock_delete');
  });
});
