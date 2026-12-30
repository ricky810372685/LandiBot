// Canonical Frontend <-> Backend Domain Data Contracts
// Single source of truth aligned with docs/Frontend-to-Backend-Handoff.md

import type { CurrencyCode } from '../utils/currency.ts';

export type ScreenId =
  | 'new-trip'
  | 'ai-waiting'
  | 'entrance-stack'
  | 'explore-coverflow'
  | 'explore-grid'
  | 'conflict'
  | 'planning-transition'
  | 'itinerary';

export type CategoryId =
  | 'sights'
  | 'food'
  | 'sweets'
  | 'experiences'
  | 'events'
  | 'shopping'
  | 'stays';

export type CardKind = 'place' | 'experience';

export type SelectionStatus = 'neutral' | 'liked' | 'disliked';

export type BookingStatus =
  | 'to_book'
  | 'pending_confirm'
  | 'booked'
  | 'cancelled'
  | 'rebook_needed';

export type TripStatus = 'exploring' | 'draft' | 'confirmed' | 'past';

/** Real WGS84 coordinates for Google Maps / Routes API */
export interface GeoPoint {
  lat: number;
  lng: number;
}

/** Normalized canvas coordinates used by the offline Kyoto SVG map */
export interface MapCanvasPoint {
  x: number;
  y: number;
}

export interface AsyncJobState {
  phase: 'idle' | 'running' | 'ready' | 'error';
  stageMessage?: string;
  progress?: number; // 0..100
  errorMessage?: string;
}

export interface TripCondition {
  revision: number;
  destination: string;
  destinationEn?: string;
  origin: string;
  days: number;
  /** Exact ISO calendar start date (YYYY-MM-DD) when picked via calendar */
  startDateIso?: string;
  /** Exact ISO calendar end date (YYYY-MM-DD) when picked via calendar */
  endDateIso?: string;
  dateRangeLabel: string; // e.g., "11月17日–21日"
  guests: number;
  /** Structured optional budget from Home composer */
  budgetAmount?: number;
  budgetCurrency?: CurrencyCode;
  budgetHint?: string;
  /** Freeform AI reference note entered in Home Row 2 */
  constraints?: string;
  hasExistingBookings?: boolean;
}

export interface ExploreCard {
  id: string;
  sourceUrl?: string;
  photoCredit?: { author: string; source: string; license: string; licenseUrl: string };
  photoPending?: boolean;
  distanceLabel?: string;
  category: CategoryId;
  kind: CardKind;
  title: string;
  subtitle: string;
  /** Single primary editorial photo; null renders clean typographic fallback (never substitute unrelated photo) */
  photo: string | null;
  photoPosition?: string;
  area: string;
  durationLabel: string;
  bookingBadge?: string; // e.g., "需预约", "仅周末", "限季"
  scheduleLabel: string;
  priceLabel: string;
  sourceName: string;
  verifiedAt: string;
  availabilityNote: string;
  branchOrShopHint?: string;
  /** Editorial place/experience introduction shown inside Detail Modal */
  story?: string;
  /** For itinerary replacement / traceability */
  shortDesc: string;
  /** Canonical backend / Google Places ID */
  placeId?: string;
  /** Real WGS84 coordinates for production map rendering */
  geo?: GeoPoint;
  /** Local SVG map coordinates for offline mock preview */
  mapCoords?: MapCanvasPoint;
}

export interface UndoEntry {
  previousTrace?: SavedTraceItem;
  cardId: string;
  previousStatus: SelectionStatus;
  category: CategoryId;
  cardIndex: number;
}

export type BookingCategory = 'flight' | 'stay' | 'activity';

export interface BookingRecord {
  id: string;
  /** Internal reference code (NOTE: per finalized UX rules, do NOT display raw order codes as badges/titles in UI) */
  orderCode: string;
  cardId?: string;
  /** Inferred automatically by AI during receipt parsing — never asked manually in UI */
  category?: BookingCategory;
  title: string;
  branchName: string;
  dateLabel: string;
  endDateLabel?: string;
  timeSlot: string;
  /** Inferred automatically by AI from location/receipt — never asked manually in UI */
  timezone: string;
  guests: number;
  status: BookingStatus;
  /** Unified multi-currency amount (undefined = unknown; NEVER coerce unknown price to 0) */
  amountValue?: number;
  amountCurrency?: CurrencyCode;
  /** @deprecated Legacy Kyoto demo JPY amount; backend should use amountValue + amountCurrency */
  amountJpy?: number;
  /** @deprecated Legacy Kyoto demo JPY paid amount */
  amountPaidJpy?: number;
  bookingUrl?: string;
  rawReceiptText: string;
  uploadedFileName?: string;
  verified: boolean;
  aiConfidence?: 'high' | 'needs_review';
  uncertainFields?: string[];
}

export interface PrepItem {
  id: string;
  label: string;
  dueHint: string;
  done: boolean;
}

export interface BudgetSummary {
  currency: string;
  paidAmount: number;
  confirmedDueAmount: number;
  estimatedAmount: number;
  unknownItemsCount: number;
}

export interface ConflictOption {
  /** Generic option identifier (e.g. cardId / bookingId / option key) */
  id: string;
  cardId: string;
  title: string;
  bookedTitle: string;
  slotLabel: string;
  bookedSlotLabel: string;
  photo: string;
  photoPosition: string;
  keepSummary: string;
  fallbackSummary: string;
  bookingId?: string;
  orderCode?: string;
}

export interface ConflictCase {
  id: string;
  kind?: 'unbooked_choice' | 'both_booked';
  dateIso?: string; // e.g., "2026-11-19"
  dayDateLabel: string; // e.g., "11月19日 周四"
  headlineUnbookedPrefix: string;
  headlineLatePart: string;
  headlineUnbookedSuffix: string;
  timelineFrom: string;
  timelineTransit: string;
  timelineWarn: string;
  options: [ConflictOption, ConflictOption];
  resolvedChoiceId?: string;
  delegatedOnce?: boolean;
}

export type TransitMode =
  | 'walk'
  | 'subway'
  | 'bus'
  | 'taxi'
  | 'train'
  | 'flight'
  | 'drive'
  | 'transit';

export interface TransitLeg {
  mode: TransitMode;
  summary: string;
  detail: string;
  /** Optional intercity metadata for flight / train legs */
  carrier?: string; // e.g. "JL 001" | "特急 HARUKA 34"
  fromLabel?: string; // e.g. "旧金山 SFO"
  toLabel?: string; // e.g. "大阪关西 KIX"
  departTime?: string; // e.g. "12:35"
  arriveTime?: string; // e.g. "16:50"
}

export interface ItineraryStop {
  visitId: string;
  cardId?: string;
  placeId?: string;
  time: string;
  title: string;
  area: string;
  durationLabel: string;
  sourceTag: 'liked' | 'supplement';
  badge?: string;
  description: string;
  photo: string | null;
  photoPosition?: string;
  bookingId?: string;
  sourceName: string;
  verifiedAt: string;
  geo?: GeoPoint;
  coords: MapCanvasPoint;
  transitToNext?: TransitLeg;
}

export interface DayConflictNotice {
  anchorStopTitle: string;
  anchorTime: string;
  conflictingStopTitle: string;
  conflictingVisitId: string;
}

export interface ItineraryDay {
  dateIso: string; // "2026-11-17"
  dateLabel: string; // "11月17日"
  weekdayLabel: string; // "周二"
  areaSummary: string;
  walkSummary: string;
  weatherUnverified?: boolean;
  dayConflict?: DayConflictNotice;
  arrivalTransit?: TransitLeg;
  departureTransit?: TransitLeg;
  baseStay: {
    name: string;
    sub: string;
    placeId?: string;
    geo?: GeoPoint;
    coords: MapCanvasPoint;
  };
  stops: ItineraryStop[];
}

export interface SavedTraceItem {
  cardId: string;
  title: string;
  category: CategoryId;
  photo: string | null;
  status: 'scheduled' | 'alternative';
  scheduledDateLabel?: string;
  unscheduledReason?: string;
}

export interface Trip {
  discovery?: import('../data/discovery.ts').PlaceDiscovery;
  id: string;
  name: string;
  coverPhoto: string;
  status: TripStatus;
  subtitleInMenu: string;
  condition: TripCondition;
  lastScreen: ScreenId;
  cards: ExploreCard[];
  selections: Record<string, SelectionStatus>;
  activeCategory: CategoryId;
  activeCardIndexByCategory: Record<CategoryId, number>;
  undoStack: UndoEntry[];
  conflict?: ConflictCase;
  itineraryVersion: 'draft' | 'active';
  activeVersionNum?: number;
  constraintRevision?: number;
  selectionRevision?: number;
  hasGeneratedItinerary: boolean;
  itineraryDays: ItineraryDay[];
  bookings: BookingRecord[];
  prepItems: PrepItem[];
  budget: BudgetSummary;
  savedTrace: SavedTraceItem[];
  lastSavedAt?: string;
}

export interface EmailCompanionSettings {
  enabled: boolean;
  paused: boolean;
  email: string;
  verified: boolean;
  provider: 'smtp' | 'resend';
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPass: string;
  smtpPassSet?: boolean;
  resendApiKey: string;
  resendApiKeySet?: boolean;
  senderEmail: string;
  /**
   * @deprecated Removed from UI by product decision:
   * backend MUST dynamically compute morning briefing dispatch time from each day's first scheduled stop.
   */
  morningTime?: string;
  morningBrief: boolean;
  transitReminder: boolean;
  diningReminder: boolean;
  importantAlerts: boolean;
}

export interface GoogleMapsSettings {
  apiKey: string;
  apiKeySet?: boolean;
  clearApiKey?: boolean;
  enableMapsJs: boolean;
  enablePlaces: boolean;
  enableRoutes: boolean;
  language: 'zh-CN' | 'en';
  connected: boolean;
}

export interface UserSettings {
  locale: import('../i18n/locale.ts').Locale;
  defaultOrigin: string;
  currency: CurrencyCode;
  currencyAutoSync: boolean;
  reducedMotion: boolean;
  onboardingCompleted: boolean;
  /** @deprecated Demo-only toggle removed from UI; production derives conflict mode strictly from booking status */
  demoConflictMode?: 'unbooked' | 'both_booked';
  emailCompanion: EmailCompanionSettings;
  googleMaps: GoogleMapsSettings;
}
