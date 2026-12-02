import type { paths } from '../../../../packages/contracts/src/api.d.ts';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
  ) {
    super(code);
  }
}

async function fetchJson<T>(
  path: string,
  associationId?: string,
  options: RequestInit = {},
): Promise<{ data: T; headers: Headers }> {
  const headers = new Headers(options.headers);
  if (associationId) headers.set('x-association-id', associationId);
  if (options.body && typeof options.body === 'string')
    headers.set('content-type', 'application/json');
  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(
      response.status,
      data.error ?? data.code ?? 'REQUEST_FAILED',
    );
  }
  return { data: (await response.json()) as T, headers: response.headers };
}

export async function request<T>(
  path: string,
  associationId?: string,
  options: RequestInit = {},
): Promise<T> {
  const { data } = await fetchJson<T>(path, associationId, options);
  return data;
}

export async function requestAllPages<T>(
  path: string,
  associationId: string,
  maxPages = 20,
): Promise<T[]> {
  const all: T[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < maxPages; page += 1) {
    const separator = path.includes('?') ? '&' : '?';
    const url: string = cursor
      ? `${path}${separator}cursor=${encodeURIComponent(cursor)}`
      : path;
    const result = await fetchJson<T[]>(url, associationId);
    all.push(...result.data);
    const nextCursor = result.headers.get('x-next-cursor');
    if (result.headers.get('x-has-more') !== 'true' || !nextCursor) break;
    cursor = nextCursor;
  }
  return all;
}

export type ParcelsResponse =
  paths['/api/v1/parcels']['get']['responses'][200]['content']['application/json'];

export function getParcels(associationId: string) {
  return requestAllPages<ParcelsResponse[number]>(
    '/api/v1/parcels',
    associationId,
  );
}
