/**
 * One place that talks to the ZapKart API. Every other file calls `api(...)` instead of `fetch`.
 * - Adds the API address from .env.local (VITE_API_URL). None = the website's own address (Vercel passes /api on, see vercel.json).
 * - Sends cookies (the login refresh cookie) with credentials: 'include'.
 * - Adds "Authorization: Bearer <access token>" once the shopper is logged in.
 * - Turns error replies into an ApiError with a message that can be shown on screen.
 */
const API_URL = `${import.meta.env.VITE_API_URL ?? ''}/api/v1`;

// Kept in memory only (not localStorage), so a bad script on the page can't read it from storage.
let accessToken: string | undefined;
export const setAccessToken = (token: string | undefined) => {
  accessToken = token;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  /** Which form field the message belongs to, when the server says so. */
  readonly field?: string;

  /** Everything else the server sent, like `left` for OUT_OF_STOCK. */
  readonly data: Record<string, unknown>;

  constructor(status: number, code: string, message: string, field?: string, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
    this.data = data;
  }
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** An object is sent as JSON. FormData (a file upload) is sent as it is. */
  body?: unknown;
  /** Extra headers, like Idempotency-Key. */
  headers?: Record<string, string>;
}

export async function api<T>(path: string, { method = 'GET', body, headers }: Options = {}): Promise<T> {
  let response: Response;
  // For a file upload the browser writes the Content-Type itself (it includes the parts' boundary)
  const isForm = body instanceof FormData;
  try {
    response = await fetch(API_URL + path, {
      method,
      credentials: 'include',
      headers: {
        ...(body !== undefined && !isForm && { 'Content-Type': 'application/json' }),
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    // fetch only throws when there is no answer at all: no internet, or the API is not running.
    throw new ApiError(0, 'OFFLINE', 'Can’t reach ZapKart right now. Check your internet and try again.');
  }

  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof data.message === 'string' ? data.message : 'Something went wrong. Try again.';
    throw new ApiError(response.status, data.code ?? 'ERROR', message, data.field, data);
  }
  return data as T;
}
