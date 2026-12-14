import { describe, it, expect, vi, beforeEach } from 'vitest';
import profileApi from './profile';

vi.mock('@api/client', () => ({
  default: {
    get: vi.fn(),
    update: vi.fn(),
    query: vi.fn(),
    list: vi.fn(),
    upload: vi.fn(),
  },
}));

import originalApi from '@api/client';
const api = originalApi as any;

describe('profileApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('getProfile calls api.get with correct params', async () => {
    const id = 'user-123';
    const options = { select: 'id, full_name' };
    await profileApi.getProfile(id, options);
    expect(api.get).toHaveBeenCalledWith('profiles', id, options);
  });

  it('updateProfile calls api.update with correct params', async () => {
    const id = 'user-123';
    const data = { full_name: 'New Name' };
    await profileApi.updateProfile(id, data);
    expect(api.update).toHaveBeenCalledWith('profiles', id, data);
  });

  it('queryProfiles calls api.query with correct params', async () => {
    const builder = vi.fn();
    await profileApi.queryProfiles(builder);
    expect(api.query).toHaveBeenCalledWith('profiles', builder);
  });

  it('listProfiles calls api.list with correct params', async () => {
    const filters = { role: 'admin' };
    const options = { limit: 10 };
    await profileApi.listProfiles(filters, options);
    expect(api.list).toHaveBeenCalledWith('profiles', filters, options);
  });

  it('uploadAvatar calls api.upload with avatars bucket', async () => {
    const fileName = 'avatar-123.jpg';
    const file = new Blob(['test'], { type: 'image/jpeg' });
    await profileApi.uploadAvatar(fileName, file);
    expect(api.upload).toHaveBeenCalledWith('avatars', fileName, file);
  });
});
