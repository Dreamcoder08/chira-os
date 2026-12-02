import { describe, expect, it } from 'vitest';
import {
  decodeCursor,
  encodeCursor,
  parseLimit,
} from '../../apps/api/src/routes/pagination.ts';
import { DomainError } from '../../packages/domain/src/guardian.ts';

describe('pagination cursor and limit helpers', () => {
  it('round-trips a compound cursor payload', () => {
    const raw = encodeCursor({
      sort: '2026-10-25T14:30:00.000Z',
      id: '11111111-1111-4111-8111-111111111111',
    });
    expect(raw).not.toContain('{');
    expect(decodeCursor(raw)).toEqual({
      sort: '2026-10-25T14:30:00.000Z',
      id: '11111111-1111-4111-8111-111111111111',
    });
  });

  it('rejects malformed or tampered cursors with 400 DomainError', () => {
    expect(() => decodeCursor('not-valid-base64!!!')).toThrow(DomainError);
    expect(() => decodeCursor(Buffer.from('{}').toString('base64url'))).toThrow(
      DomainError,
    );
    expect(() =>
      decodeCursor(
        Buffer.from(JSON.stringify({ sort: 'a', id: 'not-a-uuid' })).toString(
          'base64url',
        ),
      ),
    ).toThrow(DomainError);
  });

  it('parses valid limits and rejects out-of-range values', () => {
    expect(parseLimit(undefined)).toBe(500);
    expect(parseLimit('50')).toBe(50);
    expect(parseLimit(100)).toBe(100);
    expect(() => parseLimit('0')).toThrow(DomainError);
    expect(() => parseLimit('501')).toThrow(DomainError);
    expect(() => parseLimit('abc')).toThrow(DomainError);
  });
});
