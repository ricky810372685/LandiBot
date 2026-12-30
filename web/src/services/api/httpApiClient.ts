import { loadGoogleMapsSdk } from '../mapsSdk';
import type { BookingRecord, Trip, UserSettings } from '../../types/landi';
import type { DiscoveryPage } from '../../data/discovery';
import type {
  ConfirmItineraryRequest,
  ConfirmItineraryResponse,
  CreateTripRequest,
  CreateTripResponse,
  DiscoveryRequest,
  GeneratePlanRequest,
  GeneratePlanResponse,
  LandiApiClient,
  ParseReceiptRequest,
  ParseReceiptResponse,
  ProgressCallback,
  RefreshCardsRequest,
  RefreshCardsResponse,
  ReplanDayRequest,
  ReplanDayResponse,
  ResolveConflictRequest,
  ResolveConflictResponse,
  TestGoogleMapsResponse,
  UpdateTransitModeRequest,
  UpdateTransitModeResponse,
} from './types';

export class ApiRequestError extends Error {
  retryAt?: number;
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Production HTTP client implementing the canonical LandiApiClient contract.
 * Activated automatically when VITE_API_BASE_URL is configured.
 */
export class HttpApiClient implements LandiApiClient {
  readonly mode = 'http' as const;
  private readonly baseUrl: string;
  private readonly writes = new Map<string, Promise<unknown>>();

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  private async requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      signal: AbortSignal.timeout(30000),
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      credentials: 'include',
    });

    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      let code: string | undefined;
      try {
        const body = (await res.json()) as { message?: string; code?: string };
        if (body.message) msg = body.message;
        if (body.code) code = body.code;
      } catch {
        // non-JSON error body
      }
      const error = new ApiRequestError(msg, res.status, code);
      const wait = Number(res.headers.get('Retry-After'));
      if (res.status === 429 && wait > 0) error.retryAt = Date.now() + wait * 1000;
      throw error;
    }

    return (await res.json()) as T;
  }

  async fetchBootstrap(): Promise<{ trips: Trip[]; settings: UserSettings }> {
    return this.requestJson<{ trips: Trip[]; settings: UserSettings }>('/api/v1/bootstrap', {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
    });
  }

  async saveTripSnapshot(trip: Trip): Promise<{ trip: Trip }> {
    // Rapid selections must reach SQLite in their original order.
    const pending = this.writes.get(trip.id);
    const write = (pending ?? Promise.resolve()).catch(() => {}).then(() =>
      this.requestJson<{ trip: Trip }>(`/api/v1/trips/${encodeURIComponent(trip.id)}`, {
        method: 'PUT',
        body: JSON.stringify({ trip }),
      })
    );
    this.writes.set(trip.id, write);
    try {
      return await write;
    } finally {
      if (this.writes.get(trip.id) === write) this.writes.delete(trip.id);
    }
  }

  async deleteTrip(tripId: string): Promise<{ ok: true; trips: Trip[] }> {
    await this.writes.get(tripId)?.catch(() => {});
    return this.requestJson<{ ok: true; trips: Trip[] }>(
      `/api/v1/trips/${encodeURIComponent(tripId)}`,
      { method: 'DELETE' }
    );
  }

  async resetDemo(): Promise<{ trips: Trip[]; settings: UserSettings }> {
    await Promise.allSettled(this.writes.values());
    return this.requestJson<{ trips: Trip[]; settings: UserSettings }>('/api/v1/demo/reset', {
      method: 'POST',
    });
  }

  async createTrip(
    req: CreateTripRequest,
    onProgress?: ProgressCallback
  ): Promise<CreateTripResponse> {
    onProgress?.({ phase: 'running', stageMessage: '正在整理景点与动线 · 首批就绪即开始', progress: 20 });
    try {
      const result = await this.requestJson<CreateTripResponse>('/api/v1/trips', {
        method: 'POST',
        body: JSON.stringify(req),
      });
      onProgress?.({ phase: 'ready', stageMessage: '首批精选已就绪，正在展开', progress: 100 });
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : '创建旅行计划失败，请重试';
      onProgress?.({ phase: 'error', errorMessage: message });
      throw err;
    }
  }

  async discoverPlaces({ tripId, destination: _destination, ...query }: DiscoveryRequest) {
    return this.requestJson<DiscoveryPage>(`/api/v1/trips/${encodeURIComponent(tripId)}/cards/discover`, {
      method: 'POST', signal: AbortSignal.timeout(36_000), body: JSON.stringify(query),
    });
  }

  async refreshCategoryBatch(req: RefreshCardsRequest): Promise<RefreshCardsResponse> {
    await this.writes.get(req.tripId)?.catch(() => {});
    return this.requestJson<RefreshCardsResponse>(
      `/api/v1/trips/${encodeURIComponent(req.tripId)}/cards/refresh`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          category: req.category,
          excludeCardIds: req.excludeCardIds,
        }),
      }
    );
  }

  async generatePlan(
    req: GeneratePlanRequest,
    onProgress?: ProgressCallback
  ): Promise<GeneratePlanResponse> {
    onProgress?.({ phase: 'running', stageMessage: '正在串联每日顺路动线', progress: 25 });
    try {
      await this.writes.get(req.tripId);
      const result = await this.requestJson<GeneratePlanResponse>(
        `/api/v1/trips/${encodeURIComponent(req.tripId)}/plan`,
        {
          method: 'POST',
          body: JSON.stringify({
            selections: req.selections,
            bookings: req.bookings,
            condition: req.condition,
          }),
        }
      );
      onProgress?.({ phase: 'ready', stageMessage: '行程已编排完成', progress: 100 });
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : '行程规划失败，请重试';
      onProgress?.({ phase: 'error', errorMessage: message });
      throw err;
    }
  }

  async resolveConflict(req: ResolveConflictRequest): Promise<ResolveConflictResponse> {
    return this.requestJson<ResolveConflictResponse>(
      `/api/v1/trips/${encodeURIComponent(req.tripId)}/conflicts/${encodeURIComponent(
        req.conflictId
      )}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify({
          choiceId: req.choiceId,
          delegatedOnce: req.delegatedOnce,
          grantId: req.grantId,
        }),
      }
    );
  }

  async replanSingleDay(req: ReplanDayRequest): Promise<ReplanDayResponse> {
    return this.requestJson<ReplanDayResponse>(
      `/api/v1/trips/${encodeURIComponent(req.tripId)}/days/${encodeURIComponent(
        req.dateIso
      )}/replan`,
      {
        method: 'POST',
        body: JSON.stringify({ day: req.day }),
      }
    );
  }

  async parseReceipt(req: ParseReceiptRequest): Promise<ParseReceiptResponse> {
    // Use multipart/form-data when user uploaded an image or PDF receipt
    if (req.file) {
      const form = new FormData();
      form.append('file', req.file);
      if (req.rawText) form.append('rawText', req.rawText);
      form.append('defaultCurrency', req.defaultCurrency);
      if (req.tripDestination) form.append('tripDestination', req.tripDestination);

      const res = await fetch(`${this.baseUrl}/api/v1/receipts/parse`, {
        method: 'POST',
        body: form,
        credentials: 'include',
      });
      if (!res.ok) {
        throw new ApiRequestError(`Could not read the booking document (${res.status})`, res.status);
      }
      return (await res.json()) as ParseReceiptResponse;
    }

    return this.requestJson<ParseReceiptResponse>('/api/v1/receipts/parse', {
      method: 'POST',
      body: JSON.stringify({
        rawText: req.rawText ?? '',
        fileName: req.fileName,
        defaultCurrency: req.defaultCurrency,
        tripDestination: req.tripDestination,
      }),
    });
  }

  async updateTransitMode(req: UpdateTransitModeRequest): Promise<UpdateTransitModeResponse> {
    return this.requestJson<UpdateTransitModeResponse>(
      `/api/v1/trips/${encodeURIComponent(req.tripId)}/days/${encodeURIComponent(
        req.dateIso
      )}/stops/${encodeURIComponent(req.visitId)}/transit`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          mode: req.mode,
          fromCoords: req.fromCoords,
          toCoords: req.toCoords,
        }),
      }
    );
  }

  async saveBooking(tripId: string, booking: BookingRecord): Promise<{ booking: BookingRecord }> {
    return this.requestJson<{ booking: BookingRecord }>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/bookings`,
      {
        method: 'POST',
        body: JSON.stringify({ booking }),
      }
    );
  }

  async cancelBooking(tripId: string, bookingId: string): Promise<{ ok: true }> {
    return this.requestJson<{ ok: true }>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/bookings/${encodeURIComponent(bookingId)}`,
      { method: 'DELETE' }
    );
  }

  async confirmItinerary(
    tripId: string,
    req?: ConfirmItineraryRequest
  ): Promise<ConfirmItineraryResponse> {
    // Confirm only after the current edit queue reaches the authoritative snapshot.
    await this.writes.get(tripId);
    return this.requestJson<ConfirmItineraryResponse>(
      `/api/v1/trips/${encodeURIComponent(tripId)}/confirm`,
      {
        method: 'POST',
        headers: req?.operationId ? { 'X-Landi-Op-Id': req.operationId } : undefined,
        body: JSON.stringify(req ?? {}),
      }
    );
  }

  async syncSettings(patch: Partial<UserSettings>): Promise<{ ok: true }> {
    return this.requestJson<{ ok: true }>('/api/v1/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async testGoogleMaps(apiKey?: string): Promise<TestGoogleMapsResponse> {
    const ok = await loadGoogleMapsSdk(apiKey?.trim() ?? '', 'en', this.baseUrl, true);
    return {
      ok, status: ok ? 'OK' : 'LOAD_FAILED',
      message: ok ? 'Google Maps 脚本已加载' : '测试请求失败，请检查本地服务状态',
    };
  }
}
