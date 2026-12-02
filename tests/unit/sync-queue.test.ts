import { describe, expect, it } from 'vitest';
import {
  prepareDraftRetry,
  runSyncBatch,
  type SyncDraftItem,
} from '../../apps/web/src/lib/sync-queue.ts';
import { ApiError } from '../../apps/web/src/lib/api.ts';

function makeDraft(id: string): SyncDraftItem {
  return {
    id,
    state: 'pending',
    expectedVersion: 0,
    saveOperationId: `save-${id}`,
    submitOperationId: `submit-${id}`,
  };
}

describe('resilient per-draft sync queue', () => {
  it('isolates 409/422 failures so remaining healthy drafts still sync', async () => {
    const outcomes: string[] = [];
    const drafts = [makeDraft('d1'), makeDraft('d2'), makeDraft('d3')];

    const summary = await runSyncBatch(drafts, {
      send: async (draft) => {
        if (draft.id === 'd1') throw new ApiError(409, 'VERSION_CONFLICT');
        if (draft.id === 'd2') throw new ApiError(422, 'BIOSECURITY_REQUIRED');
        outcomes.push(`synced:${draft.id}`);
      },
      onConflict: async (draft, code) => {
        outcomes.push(`conflict:${draft.id}:${code}`);
      },
      onBlocked: async (draft, code) => {
        outcomes.push(`blocked:${draft.id}:${code}`);
      },
    });

    expect(summary).toEqual({
      synced: 1,
      conflicted: 1,
      blocked: 1,
      failed: 0,
    });
    expect(outcomes).toEqual([
      'conflict:d1:VERSION_CONFLICT',
      'blocked:d2:BIOSECURITY_REQUIRED',
      'synced:d3',
    ]);
  });

  it('aborts immediately on 401 authentication failure', async () => {
    const drafts = [makeDraft('d1'), makeDraft('d2')];
    await expect(
      runSyncBatch(drafts, {
        send: async () => {
          throw new ApiError(401, 'UNAUTHENTICATED');
        },
        onConflict: async () => {},
        onBlocked: async () => {},
      }),
    ).rejects.toThrow('UNAUTHENTICATED');
  });

  it('prepares fresh operation IDs and resets state to pending when retrying a conflicted draft', () => {
    const retried = prepareDraftRetry(
      { ...makeDraft('d1'), state: 'conflict', error: 'VERSION_CONFLICT' },
      3,
    );
    expect(retried.state).toBe('pending');
    expect(retried.expectedVersion).toBe(3);
    expect(retried.error).toBeUndefined();
    expect(retried.saveOperationId).not.toBe('save-d1');
    expect(retried.submitOperationId).not.toBe('submit-d1');
  });
});
