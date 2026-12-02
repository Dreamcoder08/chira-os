import { ApiError } from './api.ts';

export interface SyncDraftItem {
  id: string;
  state: 'pending' | 'conflict' | 'blocked';
  expectedVersion: number;
  saveOperationId: string;
  submitOperationId: string;
  error?: string;
}

export interface SyncSummary {
  synced: number;
  conflicted: number;
  blocked: number;
  failed: number;
}

export interface SyncHandlers<T extends SyncDraftItem> {
  send: (draft: T) => Promise<void>;
  onConflict: (draft: T, code: string) => Promise<void>;
  onBlocked: (draft: T, code: string) => Promise<void>;
}

const BLOCKING_STATUSES = new Set([400, 403, 404, 413, 415, 422]);

export async function runSyncBatch<T extends SyncDraftItem>(
  drafts: T[],
  handlers: SyncHandlers<T>,
): Promise<SyncSummary> {
  const summary: SyncSummary = {
    synced: 0,
    conflicted: 0,
    blocked: 0,
    failed: 0,
  };

  for (const draft of drafts) {
    if (draft.state !== 'pending') continue;
    try {
      await handlers.send(draft);
      summary.synced += 1;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        throw error;
      }
      if (error instanceof ApiError && error.status === 409) {
        await handlers.onConflict(draft, error.code);
        summary.conflicted += 1;
        continue;
      }
      if (error instanceof ApiError && BLOCKING_STATUSES.has(error.status)) {
        await handlers.onBlocked(draft, error.code);
        summary.blocked += 1;
        continue;
      }
      summary.failed += 1;
    }
  }

  return summary;
}

export function prepareDraftRetry<T extends SyncDraftItem>(
  draft: T,
  expectedVersion: number,
): T {
  return {
    ...draft,
    expectedVersion,
    state: 'pending',
    error: undefined,
    saveOperationId: crypto.randomUUID(),
    submitOperationId: crypto.randomUUID(),
  };
}
