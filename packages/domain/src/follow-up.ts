import { DomainError, type Role } from './guardian.ts';

export const FOLLOW_UP_STATUS = {
  OPEN: 'open',
  IN_PROGRESS: 'in_progress',
  RESOLVED: 'resolved',
} as const;

export type FollowUpStatus =
  (typeof FOLLOW_UP_STATUS)[keyof typeof FOLLOW_UP_STATUS];

export interface FollowUpTransitionResult {
  status: FollowUpStatus;
  notes: string | null;
  resolved: boolean;
}

const ALLOWED_TRANSITIONS: Record<FollowUpStatus, readonly FollowUpStatus[]> = {
  [FOLLOW_UP_STATUS.OPEN]: [
    FOLLOW_UP_STATUS.IN_PROGRESS,
    FOLLOW_UP_STATUS.RESOLVED,
  ],
  [FOLLOW_UP_STATUS.IN_PROGRESS]: [FOLLOW_UP_STATUS.RESOLVED],
  [FOLLOW_UP_STATUS.RESOLVED]: [],
};

export function transitionFollowUp(
  current: FollowUpStatus,
  next: FollowUpStatus,
  role: Role,
  notes?: string | null,
): FollowUpTransitionResult {
  if (role !== 'coordinator') {
    throw new DomainError('FORBIDDEN', 403);
  }
  const allowed = ALLOWED_TRANSITIONS[current];
  if (!allowed || !allowed.includes(next)) {
    throw new DomainError('INVALID_FOLLOW_UP_TRANSITION', 422);
  }
  const trimmed = notes?.trim() ?? '';
  if (trimmed.length > 2000) {
    throw new DomainError('INVALID_FOLLOW_UP_NOTES', 422);
  }
  return {
    status: next,
    notes: trimmed.length > 0 ? trimmed : null,
    resolved: next === FOLLOW_UP_STATUS.RESOLVED,
  };
}
