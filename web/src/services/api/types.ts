import type {
  AsyncJobState,
  BookingRecord,
  CategoryId,
  ConflictCase,
  ExploreCard,
  ItineraryDay,
  SavedTraceItem,
  SelectionStatus,
  TransitLeg,
  TransitMode,
  Trip,
  TripCondition,
  UserSettings,
} from '../../types/landi';
import type { CurrencyCode } from '../../utils/currency';
import type { ParsedReceiptResult } from '../../utils/parseReceipt';
import type { DiscoveryPage } from '../../data/discovery';

export interface DiscoveryRequest {
  locale?: UserSettings['locale'];
  tripId: string;
  destination: string;
  revision: number;
  category?: CategoryId;
  excludeCardIds?: string[];
  photoIds?: string[];
}

export type ProgressCallback = (state: AsyncJobState) => void;

export interface CreateTripRequest {
  condition: Omit<TripCondition, 'revision'>;
  pendingBookings: BookingRecord[];
}

export interface CreateTripResponse {
  trip: Trip;
}

export interface RefreshCardsRequest {
  destination: string;
  tripId: string;
  category: CategoryId;
  excludeCardIds: string[];
}

export interface RefreshCardsResponse {
  cards: ExploreCard[];
}

export interface GeneratePlanRequest {
  tripId: string;
  selections: Record<string, SelectionStatus>;
  bookings: BookingRecord[];
  condition: TripCondition;
}

export interface GeneratePlanResponse {
  status: 'ready' | 'conflict';
  conflict?: ConflictCase;
  itineraryDays: ItineraryDay[];
  savedTrace?: SavedTraceItem[];
  trip?: Trip;
}

export interface ResolveConflictRequest {
  tripId: string;
  conflictId: string;
  choiceId: string;
  delegatedOnce: boolean;
  grantId?: string;
}

export interface ResolveConflictResponse {
  itineraryDays: ItineraryDay[];
}

export interface ReplanDayRequest {
  tripId: string;
  dateIso: string;
  day: ItineraryDay;
}

export interface ReplanDayResponse {
  day: ItineraryDay;
}

export interface ParseReceiptRequest {
  rawText?: string;
  file?: File;
  fileName?: string;
  defaultCurrency: CurrencyCode;
  tripDestination?: string;
}

export interface ParseReceiptResponse {
  parsed: ParsedReceiptResult;
  aiConfidence: 'high' | 'needs_review';
  uncertainFields: string[];
}

export interface UpdateTransitModeRequest {
  tripId: string;
  dateIso: string;
  visitId: string;
  mode: TransitMode;
  fromCoords?: { lat: number; lng: number };
  toCoords?: { lat: number; lng: number };
}

export interface UpdateTransitModeResponse {
  transitLeg: TransitLeg;
  source?: 'google_routes' | 'estimated';
}

export interface TestGoogleMapsResponse {
  ok: boolean;
  status: string;
  message: string;
}

export interface ConfirmItineraryRequest {
  expectedActiveVersion?: number;
  expectedConstraintRevision?: number;
  operationId?: string;
}

export interface ConfirmItineraryResponse {
  itineraryVersion: 'active';
  versionNum?: number;
  activeVersionNum?: number;
  trip?: Trip;
}

/**
 * Canonical async API boundary between the React frontend and backend/MAH services.
 * Switch between MockApiClient (default local preview) and HttpApiClient via VITE_API_BASE_URL.
 */
export interface LandiApiClient {
  readonly mode: 'mock' | 'http';

  /** GET /api/v1/bootstrap — Hydrate trips and settings from local SQLite service */
  fetchBootstrap(): Promise<{ trips: Trip[]; settings: UserSettings }>;

  /** PUT /api/v1/trips/:tripId — Persist trip snapshot updates (selections, manual day edits, etc.) */
  saveTripSnapshot(trip: Trip): Promise<{ trip: Trip }>;

  /** DELETE /api/v1/trips/:tripId — Delete a trip from SQLite */
  deleteTrip(tripId: string): Promise<{ ok: true; trips: Trip[] }>;

  /** POST /api/v1/demo/reset — Reset SQLite demo state cleanly */
  resetDemo(): Promise<{ trips: Trip[]; settings: UserSettings }>;

  /** POST /api/v1/trips — Create a brand-new isolated trip & fetch initial explore cards */
  createTrip(
    req: CreateTripRequest,
    onProgress?: ProgressCallback
  ): Promise<CreateTripResponse>;

  /** POST /api/v1/trips/:tripId/cards/refresh — Fetch a fresh non-duplicate batch for active category */
  refreshCategoryBatch(req: RefreshCardsRequest): Promise<RefreshCardsResponse>;
  discoverPlaces(req: DiscoveryRequest): Promise<DiscoveryPage>;

  /** POST /api/v1/trips/:tripId/plan — Weave liked cards + locked bookings into itinerary or conflict */
  generatePlan(
    req: GeneratePlanRequest,
    onProgress?: ProgressCallback
  ): Promise<GeneratePlanResponse>;

  /** POST /api/v1/trips/:tripId/conflicts/:conflictId/resolve — Resolve unbooked choice conflict */
  resolveConflict(req: ResolveConflictRequest): Promise<ResolveConflictResponse>;

  /** POST /api/v1/trips/:tripId/days/:dateIso/replan — Localized single-day replan keeping booked anchors fixed */
  replanSingleDay(req: ReplanDayRequest): Promise<ReplanDayResponse>;

  /** POST /api/v1/receipts/parse — AI OCR/LLM parsing of receipt text, image, or PDF */
  parseReceipt(req: ParseReceiptRequest): Promise<ParseReceiptResponse>;

  /** PATCH /api/v1/trips/:tripId/days/:dateIso/stops/:visitId/transit — Recompute route leg for selected mode */
  updateTransitMode(req: UpdateTransitModeRequest): Promise<UpdateTransitModeResponse>;

  /** POST /api/v1/trips/:tripId/bookings — Persist verified booking */
  saveBooking(tripId: string, booking: BookingRecord): Promise<{ booking: BookingRecord }>;

  /** DELETE /api/v1/trips/:tripId/bookings/:bookingId — Cancel booking and unlock itinerary stop */
  cancelBooking(tripId: string, bookingId: string): Promise<{ ok: true }>;

  /** POST /api/v1/trips/:tripId/confirm — Optimistic-concurrency versioned confirm */
  confirmItinerary(
    tripId: string,
    req?: ConfirmItineraryRequest
  ): Promise<ConfirmItineraryResponse>;

  /** PATCH /api/v1/settings — Sync user preferences, email companion, and maps config */
  syncSettings(patch: Partial<UserSettings>): Promise<{ ok: true }>;

  /** POST /api/v1/maps/test — Live connectivity test for Google Maps / Routes API Key */
  testGoogleMaps(apiKey?: string): Promise<TestGoogleMapsResponse>;
}
