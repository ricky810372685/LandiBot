import { HttpApiClient } from './httpApiClient';
import { MockApiClient } from './mockApiClient';
import type { LandiApiClient } from './types';

export * from './types';
export { ApiRequestError, HttpApiClient } from './httpApiClient';
export { MockApiClient } from './mockApiClient';

const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
// The production bundle is hosted by the local service. Keep the standalone
// development demo available without silently simulating a successful send.
const apiBaseUrl = configured ?? (import.meta.env.PROD ? 'same-origin' : '');
export const apiRoot = apiBaseUrl === 'same-origin' ? '' : apiBaseUrl.replace(/\/+$/, '');

export const isBackendConnected = Boolean(apiBaseUrl);

/**
 * Active API client used across the application.
 * - Without VITE_API_BASE_URL: dev runs offline, production uses the hosting service.
 * - With VITE_API_BASE_URL=same-origin: routes to same-origin /api/v1/* (used when server hosts web/dist).
 * - With VITE_API_BASE_URL (e.g. http://127.0.0.1:48180): routes all mutations to backend HTTP APIs.
 */
export const landiApi: LandiApiClient = apiBaseUrl
  ? new HttpApiClient(apiRoot)
  : new MockApiClient();
