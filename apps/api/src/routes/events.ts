import type { FastifyInstance } from 'fastify';
import type { ApiContext } from './context.ts';

const HEARTBEAT_MS = 25_000;

export function registerEventRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): void {
  app.get('/api/v1/events', async (request, reply) => {
    const principal = await ctx.scoped(request, async (_client, p) => p);

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    reply.raw.write(
      `event: ready\ndata: ${JSON.stringify({ associationId: principal.associationId })}\n\n`,
    );

    const unsubscribe = ctx.events.subscribe(
      principal.associationId,
      (event) => {
        reply.raw.write(`event: update\ndata: ${JSON.stringify(event)}\n\n`);
      },
    );
    const heartbeat = setInterval(() => {
      reply.raw.write(': heartbeat\n\n');
    }, HEARTBEAT_MS);

    request.raw.once('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });
}
