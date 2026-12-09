import type { FastifyInstance } from 'fastify';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { PostgresInspectionRepository } from '../../../../packages/data/src/inspection-repository.ts';
import { DomainError } from '../../../../packages/domain/src/guardian.ts';
import * as S from '../../../../packages/contracts/src/schemas.ts';
import type { ApiContext } from './context.ts';

export function registerPhotoRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): void {
  app.put<{ Params: { id: string; photoId: string }; Body: Buffer }>(
    '/api/v1/inspections/:id/photos/:photoId',
    { bodyLimit: 8 * 1024 * 1024, schema: { params: S.PhotoParams } },
    async (request) =>
      ctx.scoped(request, async (client, principal) => {
        if (!Buffer.isBuffer(request.body))
          throw new DomainError('IMAGE_REQUIRED', 415);
        const repository = new PostgresInspectionRepository(client, principal);
        const inspection = await repository.find(request.params.id);
        if (!inspection) throw new DomainError('NOT_FOUND', 404);
        if (inspection.authorId !== principal.userId)
          throw new DomainError('FORBIDDEN', 403);
        const digest = createHash('sha256').update(request.body).digest('hex');
        const existing = (
          await client.query<{ digest: string; inspection_id: string }>(
            'SELECT digest,inspection_id FROM photos WHERE id=$1',
            [request.params.photoId],
          )
        ).rows[0];
        if (existing) {
          if (
            existing.digest !== digest ||
            existing.inspection_id !== inspection.id
          )
            throw new DomainError('PHOTO_KEY_REUSED', 409);
          return { id: request.params.photoId };
        }
        if (
          inspection.status !== 'draft' ||
          !inspection.photoIds.includes(request.params.photoId)
        )
          throw new DomainError('PHOTO_NOT_EXPECTED', 409);
        let encoded: Buffer;
        try {
          const image = sharp(request.body, {
            limitInputPixels: 20_000_000,
            animated: false,
          });
          const metadata = await image.metadata();
          if (
            !['jpeg', 'png', 'webp'].includes(metadata.format ?? '') ||
            (metadata.pages ?? 1) > 1
          )
            throw new Error('Unsupported image');
          encoded = await image
            .rotate()
            .resize({
              width: 2048,
              height: 2048,
              fit: 'inside',
              withoutEnlargement: true,
            })
            .webp({ quality: 82 })
            .toBuffer();
        } catch {
          throw new DomainError('INVALID_IMAGE', 415);
        }
        const key = `${principal.associationId}/${inspection.id}/${request.params.photoId}.webp`;
        await ctx.storage.put(key, encoded);
        await client.query(
          'INSERT INTO photos(id,association_id,inspection_id,storage_key,digest) VALUES($1,$2,$3,$4,$5)',
          [
            request.params.photoId,
            principal.associationId,
            inspection.id,
            key,
            digest,
          ],
        );
        await repository.audit('photo.confirmed', inspection.id);
        return { id: request.params.photoId };
      }),
  );

  app.get<{ Params: { id: string } }>(
    '/api/v1/photos/:id',
    { schema: { params: S.IdParams } },
    async (request, reply) => {
      const bytes = await ctx.scoped(request, async (client) => {
        const photo = (
          await client.query<{ storage_key: string }>(
            'SELECT storage_key FROM photos WHERE id=$1',
            [request.params.id],
          )
        ).rows[0];
        if (!photo) throw new DomainError('NOT_FOUND', 404);
        return ctx.storage.get(photo.storage_key);
      });
      return reply
        .header('Content-Disposition', 'inline; filename="evidence.webp"')
        .type('image/webp')
        .send(Buffer.from(bytes));
    },
  );
}
