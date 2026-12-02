import { describe, expect, it } from 'vitest';
import {
  FOLLOW_UP_STATUS,
  transitionFollowUp,
} from '../../packages/domain/src/follow-up.ts';
import { DomainError } from '../../packages/domain/src/guardian.ts';

describe('follow-up operational lifecycle domain rules', () => {
  it('transitions open -> in_progress -> resolved for coordinators', () => {
    const step1 = transitionFollowUp(
      FOLLOW_UP_STATUS.OPEN,
      FOLLOW_UP_STATUS.IN_PROGRESS,
      'coordinator',
      'Programada visita de seguimiento',
    );
    expect(step1).toEqual({
      status: FOLLOW_UP_STATUS.IN_PROGRESS,
      notes: 'Programada visita de seguimiento',
      resolved: false,
    });

    const step2 = transitionFollowUp(
      FOLLOW_UP_STATUS.IN_PROGRESS,
      FOLLOW_UP_STATUS.RESOLVED,
      'coordinator',
      'Verificado en nueva visita sin incremento',
    );
    expect(step2).toEqual({
      status: FOLLOW_UP_STATUS.RESOLVED,
      notes: 'Verificado en nueva visita sin incremento',
      resolved: true,
    });
  });

  it('rejects technician mutations and invalid transitions from resolved', () => {
    expect(() =>
      transitionFollowUp(
        FOLLOW_UP_STATUS.OPEN,
        FOLLOW_UP_STATUS.IN_PROGRESS,
        'technician',
      ),
    ).toThrow(DomainError);

    expect(() =>
      transitionFollowUp(
        FOLLOW_UP_STATUS.RESOLVED,
        FOLLOW_UP_STATUS.OPEN,
        'coordinator',
      ),
    ).toThrow(DomainError);
  });
});
