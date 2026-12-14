import { describe, expect, it } from 'vitest';
import { keyFixture, mocks, requestFixture, resetMocks } from './developersTestKit';

describe('developersTestKit', () => {
  it('provides consistent fixtures and resets mock defaults', async () => {
    resetMocks();
    expect(keyFixture.id).toBe('k1');
    expect(requestFixture('req-9', 500)).toMatchObject({
      requestId: 'req-9',
      status: 500,
      route: '/v1/programs',
    });
    const access = await mocks.getApiAccess();
    expect(access.data.switchEnabled).toBe(true);
    expect(await mocks.confirm()).toBe(true);
  });
});
