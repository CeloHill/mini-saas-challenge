import { useSession } from '@/stores/session';
import type { ErrorDetail } from './types';

export const API_BASE = '/api';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: ErrorDetail[] = [],
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface ErrorEnvelope {
  error?: { code?: string; message?: string; details?: ErrorDetail[] };
  requestId?: string;
}

const NETWORK_MESSAGE = 'Não foi possível falar com a API. Confira se ela está rodando.';

export async function toApiError(response: Response): Promise<ApiError> {
  let body: ErrorEnvelope = {};
  try {
    body = (await response.json()) as ErrorEnvelope;
  } catch {
    // Not JSON: the proxy answered because the API is down.
  }
  const fallback =
    response.status >= 500 ? 'Erro inesperado no servidor. Tente de novo.' : 'Não foi possível concluir a ação.';
  return new ApiError(
    response.status,
    body.error?.code ?? `HTTP_${response.status}`,
    body.error?.message ?? fallback,
    body.error?.details ?? [],
    body.requestId,
  );
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export async function rawRequest(path: string, options: RequestOptions = {}): Promise<Response> {
  // FormData sets its own multipart Content-Type with the boundary.
  const isForm = options.body instanceof FormData;
  const headers = {
    Accept: 'application/json',
    ...(options.body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  };

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : isForm ? (options.body as FormData) : JSON.stringify(options.body),
      signal: options.signal,
      credentials: 'same-origin',
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', NETWORK_MESSAGE);
  }

  // A 401 while signed in means the session expired or was revoked; the route guards send the user to login.
  if (!response.ok) {
    const apiError = await toApiError(response);
    const session = useSession.getState();
    if (response.status === 401 && session.status === 'signed-in') session.end('expired');
    throw apiError;
  }
  return response;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await rawRequest(path, options);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function toQueryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}
