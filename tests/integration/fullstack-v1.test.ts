import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { createApp } from '../../apps/api/src/app.ts';

process.loadEnvFile('.env');

type Fixture = {
  associationId: string;
  parcelId: string;
  techId: string;
  coordinatorId: string;
  password: string;
};

let fixture: Fixture;
let app: Awaited<ReturnType<typeof createApp>>;
let techCookie: string;
let coordinatorCookie: string;
const origin = process.env.APP_ORIGIN!;

const headers = (cookie: string) => ({
  cookie,
  origin,
  'x-association-id': fixture.associationId,
});

async function login(email: string) {
  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/sign-in/email',
    headers: { origin },
    payload: { email, password: fixture.password },
  });
  expect(response.statusCode, response.body).toBe(200);
  return response.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
}

beforeAll(async () => {
  fixture = JSON.parse(await readFile('.local/demo-credentials.json', 'utf8'));
  app = await createApp({ logger: false });
  techCookie = await login('tecnico@chira.test');
  coordinatorCookie = await login('coordinador@chira.test');
});

afterAll(async () => {
  await app?.close();
});

describe('CHIRA OS v1 full-stack integration (PostGIS + RLS + contracts)', () => {
  it('returns enriched DB readiness latency and active sessions without leaking tokens', async () => {
    const ready = await app.inject('/health/ready');
    expect(ready.statusCode).toBe(200);
    const readyBody = ready.json();
    expect(readyBody.status).toBe('ok');
    expect(typeof readyBody.uptimeSeconds).toBe('number');
    expect(typeof readyBody.dbLatencyMs).toBe('number');

    const sessions = await app.inject({
      method: 'GET',
      url: '/api/v1/sessions',
      headers: { cookie: coordinatorCookie },
    });
    expect(sessions.statusCode).toBe(200);
    const list = sessions.json() as Record<string, unknown>[];
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list[0]).not.toHaveProperty('token');
  });

  it('enforces coordinator-only parcel polygon updates, member listing, and cursor pagination', async () => {
    const boundary = {
      type: 'Polygon',
      coordinates: [
        [
          [-80.65, -4.84],
          [-80.649, -4.84],
          [-80.649, -4.841],
          [-80.65, -4.841],
          [-80.65, -4.84],
        ],
      ],
    };

    const forbiddenPatch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/parcels/${fixture.parcelId}`,
      headers: headers(techCookie),
      payload: { boundary },
    });
    expect(forbiddenPatch.statusCode).toBe(403);

    const allowedPatch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/parcels/${fixture.parcelId}`,
      headers: headers(coordinatorCookie),
      payload: { boundary },
    });
    expect(allowedPatch.statusCode, allowedPatch.body).toBe(200);
    expect(allowedPatch.json().boundary).toEqual(boundary);

    const forbiddenMembers = await app.inject({
      method: 'GET',
      url: '/api/v1/members',
      headers: headers(techCookie),
    });
    expect(forbiddenMembers.statusCode).toBe(403);

    const members = await app.inject({
      method: 'GET',
      url: '/api/v1/members',
      headers: headers(coordinatorCookie),
    });
    expect(members.statusCode, members.body).toBe(200);
    const memberList = members.json() as { userId: string; role: string }[];
    expect(memberList.some((m) => m.role === 'coordinator')).toBe(true);
    expect(memberList.some((m) => m.role === 'technician')).toBe(true);

    // Cursor pagination over parcels
    const page1 = await app.inject({
      method: 'GET',
      url: '/api/v1/parcels?limit=1',
      headers: headers(coordinatorCookie),
    });
    expect(page1.statusCode).toBe(200);
    expect(page1.json()).toHaveLength(1);
    expect(page1.headers['x-has-more']).toMatch(/^(true|false)$/);
  });

  it('transitions operational follow-up under coordinator RLS and records audit trail', async () => {
    const inspectionId = crypto.randomUUID();
    const edit = await app.inject({
      method: 'PUT',
      url: `/api/v1/inspections/${inspectionId}`,
      headers: headers(techCookie),
      payload: {
        operationId: crypto.randomUUID(),
        expectedVersion: 0,
        parcelId: fixture.parcelId,
        authorId: fixture.techId,
        notes: 'Inspección para ciclo de seguimiento',
        biosecurity: true,
        photoIds: [],
        sampling: { plantsObserved: 20, plantsAffected: 3 },
        observedAt: new Date().toISOString(),
      },
    });
    expect(edit.statusCode, edit.body).toBe(200);

    const submit = await app.inject({
      method: 'POST',
      url: `/api/v1/inspections/${inspectionId}/submit`,
      headers: headers(techCookie),
      payload: { operationId: crypto.randomUUID(), expectedVersion: 1 },
    });
    expect(submit.statusCode, submit.body).toBe(200);

    const review = await app.inject({
      method: 'POST',
      url: `/api/v1/inspections/${inspectionId}/reviews`,
      headers: headers(coordinatorCookie),
      payload: {
        operationId: crypto.randomUUID(),
        expectedVersion: 2,
        notes: 'Requiere seguimiento en 7 días',
        followUp: true,
      },
    });
    expect(review.statusCode, review.body).toBe(200);

    const techFollowUp = await app.inject({
      method: 'PATCH',
      url: `/api/v1/reviews/${inspectionId}/follow-up`,
      headers: headers(techCookie),
      payload: { status: 'in_progress' },
    });
    expect(techFollowUp.statusCode).toBe(403);

    const inProgress = await app.inject({
      method: 'PATCH',
      url: `/api/v1/reviews/${inspectionId}/follow-up`,
      headers: headers(coordinatorCookie),
      payload: { status: 'in_progress', notes: 'Visita agendada' },
    });
    expect(inProgress.statusCode, inProgress.body).toBe(200);
    expect(inProgress.json().followUpStatus).toBe('in_progress');

    const resolved = await app.inject({
      method: 'PATCH',
      url: `/api/v1/reviews/${inspectionId}/follow-up`,
      headers: headers(coordinatorCookie),
      payload: { status: 'resolved', notes: 'Verificado en campo' },
    });
    expect(resolved.statusCode, resolved.body).toBe(200);
    expect(resolved.json().followUpStatus).toBe('resolved');
    expect(resolved.json().resolvedAt).toBeTruthy();

    const audit = await app.inject({
      method: 'GET',
      url: `/api/v1/audit?entityId=${inspectionId}`,
      headers: headers(coordinatorCookie),
    });
    expect(audit.statusCode, audit.body).toBe(200);
    const actions = (audit.json() as { action: string }[]).map((e) => e.action);
    expect(actions).toContain('follow_up.updated');
    expect(actions).toContain('follow_up.resolved');
  });
});
