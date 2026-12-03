import Fastify, {
  LogController,
  type FastifyRequest,
  type FastifyError,
} from 'fastify';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import fastifyStatic from '@fastify/static';
import { Type } from '@sinclair/typebox';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import type { PoolClient } from 'pg';
import {
  makePool,
  withPrincipal,
} from '../../../packages/data/src/database.ts';
import { makeStorage } from '../../../packages/data/src/storage.ts';
import { DomainError } from '../../../packages/domain/src/guardian.ts';
import type { Principal } from '../../../packages/domain/src/ports.ts';
import { makeAuth } from './auth.ts';
import { isTrustedOrigin } from './origin.ts';
import { uuid, webHeaders, type ApiContext } from './routes/context.ts';
import { registerParcelRoutes } from './routes/parcels.ts';
import { registerInspectionRoutes } from './routes/inspections.ts';
import { registerPhotoRoutes } from './routes/photos.ts';
import { registerExportRoutes } from './routes/exports.ts';
import { registerMemberRoutes } from './routes/members.ts';
import { registerAuditRoutes } from './routes/audit.ts';
import { registerEventRoutes } from './routes/events.ts';
import { registerRadarRoutes } from './routes/radar.ts';
import { registerConsentRoutes } from './routes/consents.ts';
import { TenantEventBus } from './routes/events-bus.ts';
import { parseTrustProxy } from './routes/runtime-config.ts';

export async function createApp(options: { logger?: boolean } = {}) {
  const origin = process.env.APP_ORIGIN ?? 'http://localhost:5173';
  const pool = makePool(process.env.DATABASE_URL);
  const authPool = makePool(process.env.AUTH_DATABASE_URL);
  const auth = makeAuth(authPool, origin);
  const storage = makeStorage();
  const app = Fastify({
    logger:
      options.logger === false
        ? false
        : {
            level: 'info',
            redact: [
              'req.headers.cookie',
              'req.headers.authorization',
              'res.headers.set-cookie',
              'password',
              'token',
            ],
          },
    logController: new LogController({ disableRequestLogging: true }),
    bodyLimit: 64 * 1024,
    trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
    ajv: {
      customOptions: {
        removeAdditional: false,
        coerceTypes: false,
        allErrors: false,
      },
    },
  });
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'blob:', 'data:'],
        connectSrc: ["'self'"],
        workerSrc: ["'self'", 'blob:'],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        upgradeInsecureRequests:
          process.env.NODE_ENV === 'production' ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    hsts: process.env.NODE_ENV === 'production' ? { maxAge: 31536000 } : false,
  });
  await app.register(rateLimit, {
    // The console reads a whole inspection list at once: 58 cards with evidence
    // photos is roughly 170 GETs in a single visit. Reads get their own budget
    // so scrolling never breaks the evidence, while writes keep the tighter 120.
    max: (request) => (request.method === 'GET' ? 300 : 120),
    timeWindow: '1 minute',
    // Public shell assets must not exhaust the quota for protected data requests.
    keyGenerator: (request) =>
      `${request.ip}:${request.method}:${request.routeOptions.url ?? 'unmatched'}`,
  });
  await app.register(swagger, {
    openapi: {
      info: { title: 'CHIRA OS Guardian', version: '0.1.0' },
      components: {
        securitySchemes: {
          session: {
            type: 'apiKey',
            in: 'cookie',
            name: 'better-auth.session_token',
          },
          association: {
            type: 'apiKey',
            in: 'header',
            name: 'x-association-id',
          },
        },
      },
      security: [{ session: [], association: [] }],
    },
  });
  app.addContentTypeParser(
    'application/octet-stream',
    { parseAs: 'buffer', bodyLimit: 8 * 1024 * 1024 },
    (_request, body, done) => done(null, body),
  );
  app.addHook('onRequest', async (request, reply) => {
    if (request.url.startsWith('/api/')) {
      reply.header('Cache-Control', 'no-store');
      if (
        !['GET', 'HEAD', 'OPTIONS'].includes(request.method) &&
        !isTrustedOrigin(request.headers.origin, origin)
      )
        throw new DomainError('ORIGIN_REJECTED', 403);
    }
  });
  app.addHook('onResponse', async (request, reply) => {
    app.log.info(
      {
        requestId: request.id,
        route: request.routeOptions.url,
        method: request.method,
        status: reply.statusCode,
        durationMs: reply.elapsedTime,
      },
      'http.response',
    );
  });
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    if (error instanceof DomainError)
      return reply
        .code(error.status)
        .send({ error: error.code, requestId: request.id });
    if (error.validation)
      return reply
        .code(400)
        .send({ error: 'INVALID_REQUEST', requestId: request.id });
    const dbCode = 'code' in error ? String(error.code) : '';
    if (dbCode === '23505')
      return reply
        .code(409)
        .send({ error: 'RESOURCE_CONFLICT', requestId: request.id });
    if (['23503', '23514', '22P02', '42501'].includes(dbCode))
      return reply
        .code(400)
        .send({ error: 'INVALID_RESOURCE', requestId: request.id });
    if (error.statusCode && error.statusCode < 500)
      return reply
        .code(error.statusCode)
        .send({ error: 'REQUEST_REJECTED', requestId: request.id });
    app.log.error(
      { requestId: request.id, code: dbCode || 'INTERNAL_ERROR' },
      'http.error',
    );
    return reply
      .code(500)
      .send({ error: 'INTERNAL_ERROR', requestId: request.id });
  });

  async function currentUser(request: FastifyRequest) {
    const session = await auth.api.getSession({ headers: webHeaders(request) });
    if (!session) throw new DomainError('UNAUTHENTICATED', 401);
    return session.user;
  }

  async function scoped<T>(
    request: FastifyRequest,
    action: (client: PoolClient, principal: Principal) => Promise<T>,
  ) {
    const user = await currentUser(request);
    const associationId =
      request.headers['x-association-id'] ??
      (request.method === 'GET'
        ? (request.query as { associationId?: unknown }).associationId
        : undefined);
    if (!uuid(associationId))
      throw new DomainError('ASSOCIATION_REQUIRED', 400);
    return withPrincipal(pool, { userId: user.id, associationId }, action);
  }

  app.route({
    method: ['GET', 'POST'],
    url: '/api/auth/*',
    config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    handler: async (request, reply) => {
      const path = request.url.split('?')[0];
      const allowed =
        (request.method === 'POST' &&
          ['/api/auth/sign-in/email', '/api/auth/sign-out'].includes(path!)) ||
        (request.method === 'GET' && path === '/api/auth/get-session');
      if (!allowed) throw new DomainError('NOT_FOUND', 404);
      const response = await auth.handler(
        new Request(`${origin}${request.url}`, {
          method: request.method,
          headers: webHeaders(request),
          ...(request.method !== 'GET'
            ? { body: JSON.stringify(request.body ?? {}) }
            : {}),
        }),
      );
      reply.code(response.status);
      for (const [name, value] of response.headers)
        if (name !== 'set-cookie') reply.header(name, value);
      const cookies = response.headers.getSetCookie();
      if (cookies.length) reply.header('set-cookie', cookies);
      return reply.send(await response.text());
    },
  });

  app.get(
    '/health/live',
    {
      schema: {
        response: { 200: Type.Object({ status: Type.Literal('ok') }) },
      },
    },
    async () => ({ status: 'ok' }),
  );
  const startedAt = Date.now();
  app.get('/health/ready', async () => {
    const start = performance.now();
    await pool.query('SELECT 1');
    return {
      status: 'ok',
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      dbLatencyMs: Math.round(performance.now() - start),
    };
  });
  app.get('/api/v1/sessions', async (request) => {
    await currentUser(request);
    const sessions = await auth.api.listSessions({
      headers: webHeaders(request),
    });
    return sessions.map((session) => ({
      id: session.id,
      userAgent: session.userAgent ?? null,
      ipAddress: session.ipAddress ?? null,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
    }));
  });
  app.post('/api/v1/sessions/revoke-others', async (request) => {
    await currentUser(request);
    await auth.api.revokeOtherSessions({
      headers: webHeaders(request),
    });
    return { status: 'ok' };
  });
  app.get('/api/v1/session', async (request) => {
    const user = await currentUser(request);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('chira.user_id',$1,true)", [
        user.id,
      ]);
      const memberships = (
        await client.query(
          'SELECT association_id AS "associationId",role FROM memberships WHERE user_id=$1',
          [user.id],
        )
      ).rows;
      await client.query('COMMIT');
      return { user: { id: user.id, name: user.name }, memberships };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });

  const events = new TenantEventBus();
  const ctx: ApiContext = { pool, storage, events, scoped };
  registerParcelRoutes(app, ctx);
  registerInspectionRoutes(app, ctx);
  registerPhotoRoutes(app, ctx);
  registerExportRoutes(app, ctx);
  registerMemberRoutes(app, ctx);
  registerAuditRoutes(app, ctx);
  registerEventRoutes(app, ctx);
  registerRadarRoutes(app, ctx);
  registerConsentRoutes(app, ctx);

  if (existsSync(resolve('apps/web/dist/index.html'))) {
    await app.register(fastifyStatic, {
      root: resolve('apps/web/dist'),
      wildcard: false,
    });
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/') || request.method !== 'GET')
        return reply.code(404).send({ error: 'NOT_FOUND' });
      return reply.sendFile('index.html');
    });
  }
  app.addHook('onClose', async () => {
    await pool.end();
    await authPool.end();
  });
  await app.ready();
  return app;
}
