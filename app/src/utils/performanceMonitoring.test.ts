import { describe, it, expect } from 'vitest';
import { debounce, throttle, measureRender, getMemoryUsage } from './performanceMonitoring';

describe('performanceMonitoring', () => {
  describe('debounce', () => {
    it('should delay function execution', async () => {
      let callCount = 0;
      const fn = debounce(() => {
        callCount++;
      }, 50);

      fn();
      fn();
      fn();

      expect(callCount).toBe(0);

      await new Promise((r) => setTimeout(r, 100));
      expect(callCount).toBe(1);
    });

    it('should only call the function once after rapid calls', async () => {
      let callCount = 0;
      const fn = debounce(() => {
        callCount++;
      }, 50);

      for (let i = 0; i < 10; i++) {
        fn();
      }

      await new Promise((r) => setTimeout(r, 100));
      expect(callCount).toBe(1);
    });

    it('should pass arguments to the debounced function', async () => {
      let receivedArgs;
      const fn = debounce((...args) => {
        receivedArgs = args;
      }, 50);

      fn('hello', 42);
      await new Promise((r) => setTimeout(r, 100));
      expect(receivedArgs).toEqual(['hello', 42]);
    });
  });

  describe('throttle', () => {
    it('should call function immediately on first call', () => {
      let callCount = 0;
      const fn = throttle(() => {
        callCount++;
      }, 100);
      fn();
      expect(callCount).toBe(1);
    });

    it('should prevent rapid successive calls', () => {
      let callCount = 0;
      const fn = throttle(() => {
        callCount++;
      }, 100);
      fn();
      fn();
      fn();
      expect(callCount).toBe(1);
    });

    it('should allow calls after throttle period', async () => {
      let callCount = 0;
      const fn = throttle(() => {
        callCount++;
      }, 50);
      fn();
      await new Promise((r) => setTimeout(r, 100));
      fn();
      expect(callCount).toBe(2);
    });
  });

  describe('measureRender', () => {
    it('should return an object with start and end functions', () => {
      const m = measureRender('TestComponent');
      expect(typeof m.start).toBe('function');
      expect(typeof m.end).toBe('function');
    });

    it('should not throw when calling start and end', () => {
      const m = measureRender('TestComponent');
      expect(() => {
        m.start();
        m.end('test');
      }).not.toThrow();
    });
  });

  describe('getMemoryUsage', () => {
    it('should return null in jsdom (no performance.memory)', () => {
      // jsdom doesn't have performance.memory
      const result = getMemoryUsage();
      expect(result).toBeNull();
    });
  });
});
