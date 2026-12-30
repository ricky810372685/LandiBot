import { MORE_COUNT } from '../../data/exploreCatalog';
import { createInitialTrips, INITIAL_SETTINGS, exploreCatalog } from '../../data/mockTrips';
import type { TransitLeg, TransitMode, Trip, UserSettings } from '../../types/landi';
import { createTripDraft } from '../../data/newTrip';
import { parseReceiptInput } from '../../utils/parseReceipt';
import type {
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

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function buildMockTransitLeg(mode: TransitMode): TransitLeg {
  switch (mode) {
    case 'flight':
      return { mode, summary: '航班 1 小时 15 分钟', detail: '含值机与登机衔接' };
    case 'train':
      return { mode, summary: '火车 28 分钟', detail: '城际快线直达' };
    case 'subway':
    case 'transit':
      return { mode: 'subway', summary: '地铁 14 分钟', detail: '地铁直达 2 站' };
    case 'bus':
      return { mode, summary: '巴士 18 分钟', detail: '市内巴士直达' };
    case 'taxi':
      return { mode, summary: '出租车 9 分钟', detail: '约 2.4 km · 门到门直达' };
    case 'drive':
      return { mode, summary: '自驾 11 分钟', detail: '约 2.6 km · 附近有停车场' };
    default:
      return { mode: 'walk', summary: '步行 12 分钟', detail: '约 850 m · 步行前往' };
  }
}

export class MockApiClient implements LandiApiClient {
  readonly mode = 'mock' as const;

  async fetchBootstrap(): Promise<{ trips: Trip[]; settings: UserSettings }> {
    return { trips: createInitialTrips(), settings: INITIAL_SETTINGS };
  }

  async saveTripSnapshot(trip: Trip): Promise<{ trip: Trip }> {
    return { trip };
  }

  async deleteTrip(_tripId: string): Promise<{ ok: true; trips: Trip[] }> {
    return { ok: true, trips: createInitialTrips() };
  }

  async resetDemo(): Promise<{ trips: Trip[]; settings: UserSettings }> {
    return { trips: createInitialTrips(), settings: INITIAL_SETTINGS };
  }

  async createTrip(
    req: CreateTripRequest,
    onProgress?: ProgressCallback
  ): Promise<CreateTripResponse> {
    const { condition, pendingBookings } = req;
    onProgress?.({ phase: 'running', stageMessage: '正在整理旅行候选' });
    const newTrip: Trip = { ...createTripDraft(condition), bookings: pendingBookings };
    onProgress?.({ phase: 'ready', stageMessage: '首批精选已就绪，正在展开', progress: 100 });
    return { trip: newTrip };
  }

  // Standalone previews stay offline unless the user explicitly picks local search.
  async discoverPlaces(req: DiscoveryRequest) {
    const { browserDiscovery } = await import('./browserDiscovery');
    return browserDiscovery.query(req.destination, req);
  }

  async refreshCategoryBatch(req: RefreshCardsRequest): Promise<RefreshCardsResponse> {
    const remaining = exploreCatalog.remaining(req.destination, req.category, req.excludeCardIds);
    return { cards: remaining.slice(0, MORE_COUNT) };
  }

  async generatePlan(
    req: GeneratePlanRequest,
    onProgress?: ProgressCallback
  ): Promise<GeneratePlanResponse> {
    onProgress?.({ phase: 'running', stageMessage: '正在串联每日顺路动线', progress: 35 });
    const template = createInitialTrips()[0];
    const hasConflict =
      req.selections['exp-pottery'] === 'liked' && req.selections['exp-tea'] === 'liked';
    onProgress?.({ phase: 'ready', stageMessage: '行程草案已编排完成', progress: 100 });
    return {
      status: hasConflict ? 'conflict' : 'ready',
      conflict: hasConflict ? template.conflict : undefined,
      itineraryDays: template.itineraryDays,
    };
  }

  async resolveConflict(_req: ResolveConflictRequest): Promise<ResolveConflictResponse> {
    return { itineraryDays: createInitialTrips()[0].itineraryDays };
  }

  async replanSingleDay(req: ReplanDayRequest): Promise<ReplanDayResponse> {
    return { day: { ...req.day, dayConflict: undefined } };
  }

  async parseReceipt(req: ParseReceiptRequest): Promise<ParseReceiptResponse> {
    await delay(320);
    const parsed = parseReceiptInput(req.rawText ?? '', req.fileName ?? req.file?.name, req.defaultCurrency);
    const uncertainFields: string[] = [];
    if (!parsed.branchName) uncertainFields.push('branchName');
    if (parsed.amount === undefined) uncertainFields.push('amount');
    return {
      parsed,
      aiConfidence: uncertainFields.length === 0 ? 'high' : 'needs_review',
      uncertainFields,
    };
  }

  async updateTransitMode(req: UpdateTransitModeRequest): Promise<UpdateTransitModeResponse> {
    return { transitLeg: buildMockTransitLeg(req.mode) };
  }

  async saveBooking(_tripId: string, booking: Parameters<LandiApiClient['saveBooking']>[1]) {
    return { booking };
  }

  async cancelBooking(_tripId: string, _bookingId: string) {
    return { ok: true as const };
  }

  async confirmItinerary(_tripId: string) {
    return { itineraryVersion: 'active' as const, versionNum: 1, activeVersionNum: 1 };
  }

  async syncSettings(_patch: Parameters<LandiApiClient['syncSettings']>[0]) {
    return { ok: true as const };
  }

  async testGoogleMaps(apiKey?: string): Promise<TestGoogleMapsResponse> {
    const key = (apiKey ?? '').trim();
    if (!key) {
      return { ok: false, status: 'MISSING_KEY', message: '请先输入 Google Maps API Key' };
    }
    if (key.length < 16) {
      return { ok: false, status: 'INVALID_FORMAT', message: 'API Key 格式不正确（通常以 AIza 开头）' };
    }
    return { ok: true, status: 'OK', message: 'Google Maps API 校验通过（本地模拟）' };
  }
}
