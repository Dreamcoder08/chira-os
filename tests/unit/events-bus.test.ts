import { describe, expect, it } from 'vitest';
import { TenantEventBus } from '../../apps/api/src/routes/events-bus.ts';

describe('tenant-scoped SSE event bus', () => {
  it('delivers events strictly to matching association subscribers and cleans up on unsubscribe', () => {
    const bus = new TenantEventBus();
    const tenantA: string[] = [];
    const tenantB: string[] = [];

    const offA = bus.subscribe('assoc-a', (event) =>
      tenantA.push(`${event.type}:${event.entityId}`),
    );
    const offB = bus.subscribe('assoc-b', (event) =>
      tenantB.push(`${event.type}:${event.entityId}`),
    );

    bus.publish('assoc-a', {
      type: 'inspection.submitted',
      entityId: 'insp-1',
      at: '2026-10-25T10:00:00.000Z',
    });
    expect(tenantA).toEqual(['inspection.submitted:insp-1']);
    expect(tenantB).toEqual([]);

    offA();
    bus.publish('assoc-a', {
      type: 'inspection.reviewed',
      entityId: 'insp-1',
      at: '2026-10-25T10:05:00.000Z',
    });
    expect(tenantA).toEqual(['inspection.submitted:insp-1']);
    expect(bus.subscriberCount('assoc-a')).toBe(0);

    offB();
    expect(bus.subscriberCount('assoc-b')).toBe(0);
  });
});
