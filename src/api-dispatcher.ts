/**
 * HTTP dispatcher for Webcite API requests.
 *
 * Global fetch otherwise uses undici's default 300 s headers/body timeouts, which cut off
 * long verifications before the API finishes. WEBCITE_API_TIMEOUT_MS overrides the limit.
 */

import { Agent } from 'undici';

export const DEFAULT_API_TIMEOUT_MS = 900_000;

export function resolveApiTimeoutMs(raw: string | undefined = process.env.WEBCITE_API_TIMEOUT_MS): number {
  if (raw === undefined) return DEFAULT_API_TIMEOUT_MS;
  const value = Number(raw);
  if (Number.isSafeInteger(value) && value > 0) return value;
  process.stderr.write(
    `WEBCITE_API_TIMEOUT_MS must be a positive integer of milliseconds; using ${DEFAULT_API_TIMEOUT_MS}.\n`,
  );
  return DEFAULT_API_TIMEOUT_MS;
}

const agents = new Map<number, Agent>();

/** Shared dispatcher for the current timeout setting, reused across clients. */
export function apiDispatcher(): Agent {
  const timeoutMs = resolveApiTimeoutMs();
  const existing = agents.get(timeoutMs);
  if (existing) return existing;
  const agent = new Agent({ headersTimeout: timeoutMs, bodyTimeout: timeoutMs });
  agents.set(timeoutMs, agent);
  return agent;
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** The API key travels in a header on every call, so a base URL must be HTTPS unless it is this machine. */
export function assertSecureApiBaseUrl(baseUrl: string): string {
  const url = new URL(baseUrl);
  if (url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname))) return baseUrl;
  throw new Error(`WEBCITE_API_URL must use https:// (plain http:// is allowed only for localhost); got ${url.protocol}//${url.host}`);
}

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 20;

/**
 * fetch that follows redirects like the default, but drops the API key and Authorization header when a redirect
 * leaves the original origin, and does not re-send a request body there. The Fetch standard strips only
 * Authorization, so x-api-key would otherwise reach the other host.
 */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  let url = new URL(input);
  let request = init;
  for (let hop = 0; ; hop++) {
    const response = await fetch(url.href, { ...request, redirect: 'manual' });
    if (!REDIRECTS.has(response.status)) return response;
    const location = response.headers.get('location');
    if (location === null) return response;
    if (hop >= MAX_REDIRECTS) throw new TypeError(`fetch failed: redirect not followed from ${url.origin}`);
    await response.body?.cancel().catch(() => undefined);
    const next = new URL(location, url);
    const method = (request.method ?? 'GET').toUpperCase();
    const toGet = (response.status === 303 && method !== 'HEAD') || ((response.status === 301 || response.status === 302) && method === 'POST');
    const crossOrigin = next.origin !== url.origin;
    // A body can carry a token or the user's document; it is never re-sent to another origin.
    if (crossOrigin && !toGet && request.body != null) throw new TypeError(`fetch failed: ${url.origin} redirected a request body to ${next.origin}`);
    const headers = new Headers(request.headers);
    if (crossOrigin) { headers.delete('x-api-key'); headers.delete('authorization'); headers.delete('cookie'); }
    if (toGet) headers.delete('content-type');
    request = { ...request, headers, ...(toGet ? { method: 'GET', body: undefined } : {}) };
    url = next;
  }
}
