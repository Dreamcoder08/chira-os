import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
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

describe('CHIRA OS v1.5 Vanguard integration (PostGIS Radar + Ley 29733 Consents)', () => {
  it('enforces coordinator-only access on GET /api/v1/radar and executes PostGIS ST_DWithin', async () => {
    const techRes = await app.inject({
      method: 'GET',
      url: '/api/v1/radar?radiusMeters=500',
      headers: headers(techCookie),
    });
    expect(techRes.statusCode).toBe(403);

    const coordRes = await app.inject({
      method: 'GET',
      url: '/api/v1/radar?radiusMeters=500',
      headers: headers(coordinatorCookie),
    });
    expect(coordRes.statusCode, coordRes.body).toBe(200);
    const body = coordRes.json() as {
      radiusMeters: number;
      clusters: unknown[];
      acceleratingParcels: unknown[];
    };
    expect(body.radiusMeters).toBe(500);
    expect(Array.isArray(body.clusters)).toBe(true);
    expect(Array.isArray(body.acceleratingParcels)).toBe(true);
  });

  it('records append-only Ley 29733 consents under RLS and emits audit trail', async () => {
    const invalidQuery = await app.inject({
      method: 'GET',
      url: '/api/v1/consents?parcelId=not-a-uuid',
      headers: headers(techCookie),
    });
    expect(invalidQuery.statusCode).toBe(400);

    const missingParcel = await app.inject({
      method: 'POST',
      url: '/api/v1/consents',
      headers: headers(techCookie),
      payload: {
        parcelId: randomUUID(),
        producerName: 'Productor Fantasma',
        consentVersion: 'ley-29733-v1',
      },
    });
    expect(missingParcel.statusCode).toBe(404);

    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/consents',
      headers: headers(techCookie),
      payload: {
        parcelId: fixture.parcelId,
        producerName: 'Productor Piloto Chira',
        consentVersion: 'ley-29733-v1',
      },
    });
    expect(created.statusCode, created.body).toBe(201);
    const consent = created.json() as {
      id: string;
      parcelId: string;
      producerName: string;
      consentVersion: string;
      recordedBy: string;
      acceptedAt: string;
    };
    expect(consent.parcelId).toBe(fixture.parcelId);
    expect(consent.recordedBy).toBe(fixture.techId);
    expect(consent.consentVersion).toBe('ley-29733-v1');

    const listed = await app.inject({
      method: 'GET',
      url: `/api/v1/consents?parcelId=${fixture.parcelId}`,
      headers: headers(coordinatorCookie),
    });
    expect(listed.statusCode, listed.body).toBe(200);
    const list = listed.json() as { id: string }[];
    expect(list.some((item) => item.id === consent.id)).toBe(true);

    const audit = await app.inject({
      method: 'GET',
      url: `/api/v1/audit?entityId=${consent.id}`,
      headers: headers(coordinatorCookie),
    });
    expect(audit.statusCode, audit.body).toBe(200);
    const events = audit.json() as { action: string; entityId: string }[];
    expect(
      events.some(
        (e) => e.action === 'consent.recorded' && e.entityId === consent.id,
      ),
    ).toBe(true);
  });
});
