import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import {
  GetObjectCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import {
  LocalPhotoStorage,
  S3PhotoStorage,
  parseS3StorageConfig,
} from '../../packages/data/src/storage.ts';

const directories: string[] = [];
const key =
  '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/33333333-3333-4333-8333-333333333333.webp';
afterEach(async () => {
  for (const folder of directories.splice(0))
    await rm(folder, { recursive: true, force: true });
});
describe('immutable photo storage retries', () => {
  it('accepts identical orphan retries but rejects different confirmed bytes', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'chira-photo-'));
    directories.push(folder);
    const storage = new LocalPhotoStorage(folder);
    await storage.put(key, Buffer.from('first-complete-photo'));
    await storage.put(key, Buffer.from('first-complete-photo'));
    await expect(
      storage.put(key, Buffer.from('different-photo')),
    ).rejects.toThrow('PHOTO_STORAGE_CONFLICT');
    expect(Buffer.from(await storage.get(key)).toString()).toBe(
      'first-complete-photo',
    );
  });
  it('does not confirm a partial orphan as complete evidence', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'chira-photo-'));
    directories.push(folder);
    await mkdir(dirname(join(folder, key)), { recursive: true });
    await writeFile(join(folder, key), 'partial');
    await expect(
      new LocalPhotoStorage(folder).put(key, Buffer.from('complete-photo')),
    ).rejects.toThrow('PHOTO_STORAGE_CONFLICT');
  });
});

function fakeS3Client() {
  const objects = new Map<string, Uint8Array>();
  const putInputs: Array<PutObjectCommand['input']> = [];
  const client = {
    async send(command: PutObjectCommand | GetObjectCommand) {
      if (command instanceof PutObjectCommand) {
        putInputs.push(command.input);
        const objectKey = command.input.Key!;
        if (command.input.IfNoneMatch === '*' && objects.has(objectKey)) {
          throw Object.assign(new Error('PreconditionFailed'), {
            $metadata: { httpStatusCode: 412 },
          });
        }
        objects.set(
          objectKey,
          Uint8Array.from(command.input.Body as Uint8Array),
        );
        return {};
      }
      if (command instanceof GetObjectCommand) {
        const stored = objects.get(command.input.Key!);
        if (!stored) throw new Error('NoSuchKey');
        return {
          Body: {
            async transformToByteArray() {
              return stored;
            },
          },
        };
      }
      throw new Error('Unexpected command');
    },
  } as unknown as S3Client;
  return { client, putInputs };
}

describe('S3 / Cloudflare R2 photo storage', () => {
  it('writes immutable webp evidence with AES256 + IfNoneMatch and enforces conflict checks on 412', async () => {
    const { client, putInputs } = fakeS3Client();
    const storage = new S3PhotoStorage(client, 'chira-private-evidence');
    const first = Buffer.from('first-s3-photo');

    await storage.put(key, first);
    expect(putInputs[0]).toMatchObject({
      Bucket: 'chira-private-evidence',
      Key: key,
      ContentType: 'image/webp',
      ServerSideEncryption: 'AES256',
      IfNoneMatch: '*',
    });

    // Idempotent retry with identical bytes succeeds after 412
    await expect(storage.put(key, first)).resolves.toBeUndefined();

    // Conflicting bytes on same key must reject with 409 PHOTO_STORAGE_CONFLICT
    await expect(
      storage.put(key, Buffer.from('tampered-s3-photo')),
    ).rejects.toThrow('PHOTO_STORAGE_CONFLICT');

    expect(Buffer.from(await storage.get(key)).toString()).toBe(
      'first-s3-photo',
    );
  });

  it('rejects invalid keys before issuing any S3 request', async () => {
    const { client, putInputs } = fakeS3Client();
    const storage = new S3PhotoStorage(client, 'chira-private-evidence');
    await expect(
      storage.put('../escape.webp', Buffer.from('x')),
    ).rejects.toThrow('Invalid storage key');
    expect(putInputs).toHaveLength(0);
  });
});

describe('S3 / Cloudflare R2 configuration parser', () => {
  it('supports Cloudflare R2 custom HTTPS endpoints and path-style access', () => {
    const config = parseS3StorageConfig({
      NODE_ENV: 'production',
      S3_BUCKET: 'chira-evidence',
      AWS_REGION: 'auto',
      S3_ENDPOINT: 'https://abc123.r2.cloudflarestorage.com',
      S3_FORCE_PATH_STYLE: 'true',
    });
    expect(config).toEqual({
      bucket: 'chira-evidence',
      region: 'auto',
      endpoint: 'https://abc123.r2.cloudflarestorage.com',
      forcePathStyle: true,
    });
  });

  it('rejects plaintext HTTP S3 endpoints in production', () => {
    expect(() =>
      parseS3StorageConfig({
        NODE_ENV: 'production',
        S3_BUCKET: 'chira-evidence',
        AWS_REGION: 'auto',
        S3_ENDPOINT: 'http://internal-s3.local:9000',
      }),
    ).toThrow('HTTPS');
  });

  it('allows local HTTP S3 endpoints outside production and rejects malformed URLs', () => {
    expect(
      parseS3StorageConfig({
        NODE_ENV: 'development',
        S3_BUCKET: 'chira-dev',
        AWS_REGION: 'us-east-1',
        S3_ENDPOINT: 'http://127.0.0.1:9000',
      }).endpoint,
    ).toBe('http://127.0.0.1:9000');

    expect(() =>
      parseS3StorageConfig({
        NODE_ENV: 'development',
        S3_BUCKET: 'chira-dev',
        AWS_REGION: 'us-east-1',
        S3_ENDPOINT: 'not-a-url',
      }),
    ).toThrow('S3_ENDPOINT');
  });
});
