import type { FastifyReply } from 'fastify';
import { DomainError } from '../../../../packages/domain/src/guardian.ts';

const UUID_PATTERN =
  /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export interface CursorPayload {
  sort: string;
  id: string;
}

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(raw: string): CursorPayload {
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as unknown;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('sort' in parsed) ||
      !('id' in parsed)
    ) {
      throw new DomainError('INVALID_CURSOR', 400);
    }
    const { sort, id } = parsed as { sort: unknown; id: unknown };
    if (
      typeof sort !== 'string' ||
      sort.length === 0 ||
      typeof id !== 'string' ||
      !UUID_PATTERN.test(id)
    ) {
      throw new DomainError('INVALID_CURSOR', 400);
    }
    return { sort, id };
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw new DomainError('INVALID_CURSOR', 400);
  }
}

export function parseLimit(raw: unknown, max = 500): number {
  if (raw === undefined || raw === '') return max;
  const parsed =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && /^\d+$/.test(raw)
        ? Number.parseInt(raw, 10)
        : Number.NaN;
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    throw new DomainError('INVALID_LIMIT', 400);
  }
  return parsed;
}

export function applyPaginationHeaders<T>(
  reply: FastifyReply,
  rows: T[],
  limit: number,
  cursorFor: (item: T) => CursorPayload,
): T[] {
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  reply.header('X-Has-More', hasMore ? 'true' : 'false');
  const last = page.at(-1);
  if (hasMore && last) {
    reply.header('X-Next-Cursor', encodeCursor(cursorFor(last)));
  }
  return page;
}
