import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import * as S from '../../../../packages/contracts/src/schemas.ts';
import { coordinator, type ApiContext } from './context.ts';

export function registerMemberRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): void {
  app.get(
    '/api/v1/members',
    { schema: { response: { 200: Type.Array(S.MemberSchema) } } },
    async (request) =>
      ctx.scoped(request, async (client, principal) => {
        coordinator(principal);
        return (
          await client.query<S.Member>(
            'SELECT user_id AS "userId", name, role FROM association_members()',
          )
        ).rows;
      }),
  );
}
