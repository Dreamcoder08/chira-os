import { describe, expect, it } from 'vitest';
import { parseTrustProxy } from '../../apps/api/src/routes/runtime-config.ts';

describe('production runtime trustProxy parser', () => {
  it('defaults to false for empty, undefined, or false values', () => {
    expect(parseTrustProxy(undefined)).toBe(false);
    expect(parseTrustProxy('')).toBe(false);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy('0')).toBe(false);
  });

  it('supports numeric hop counts, boolean true, and trusted proxy CIDR lists', () => {
    expect(parseTrustProxy('true')).toBe(true);
    const oneHop = parseTrustProxy('1');
    expect(typeof oneHop).toBe('function');
    if (typeof oneHop === 'function') {
      expect(oneHop('127.0.0.1', 1)).toBe(true);
      expect(oneHop('127.0.0.1', 2)).toBe(false);
    }
    expect(parseTrustProxy('127.0.0.1, 10.0.0.0/8')).toEqual([
      '127.0.0.1',
      '10.0.0.0/8',
    ]);
  });
});
