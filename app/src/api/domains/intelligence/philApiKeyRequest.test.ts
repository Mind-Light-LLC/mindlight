import { describe, expect, it, vi } from 'vitest';
import { intelligenceApiMethodsPart4 } from './intelligenceApiPart4';

const invokePhilAction = vi.hoisted(() => vi.fn().mockResolvedValue({ data: {}, error: null }));

vi.mock('./philInvoke', () => ({ invokePhilAction }));

describe('Phil API key request', () => {
  it('sends requested MCP scopes in the payload read by phil-ops', async () => {
    const api = intelligenceApiMethodsPart4(() => ({}));
    await api.createPhilApiKey({
      nonprofitId: 'org-1',
      name: 'Claude Desktop',
      scopes: ['mcp:read', 'mcp:stage'],
    });

    expect(invokePhilAction).toHaveBeenCalledWith('createPhilApiKey', {
      nonprofitId: 'org-1',
      name: 'Claude Desktop',
      payload: { scopes: ['mcp:read', 'mcp:stage'] },
    });
  });
});
