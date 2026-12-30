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

export type SelectionStatus = 'neutral' | 'liked' | 'disliked';

export type BookingStatus =
  | 'to_book'
  | 'pending_confirm'
  | 'booked'
  | 'cancelled'
  | 'rebook_needed';

export type BookingCategory = 'flight' | 'stay' | 'activity';

export type TripStatus = 'exploring' | 'draft' | 'confirmed' | 'past';

export type TransitMode =
  | 'walk'
  | 'subway'
  | 'bus'
  | 'taxi'
  | 'train'
  | 'flight'
  | 'drive'
  | 'transit';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface MapCanvasPoint {
  x: number;
  y: number;
}

export interface TripCondition {
  revision: number;
  destination: string;
  destinationEn?: string;
  origin: string;
  days: number;
  startDateIso?: string;
  endDateIso?: string;
  dateRangeLabel: string;
  guests: number;
  budgetAmount?: number;
  budgetCurrency?: string;
  budgetHint?: string;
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
  kind: 'place' | 'experience';
  title: string;
  subtitle: string;
  photo: string | null;
  photoPosition?: string;
  area: string;
  durationLabel: string;
  bookingBadge?: string;
  scheduleLabel: string;
  priceLabel: string;
  sourceName: string;
  verifiedAt: string;
  availabilityNote: string;
  branchOrShopHint?: string;
  story?: string;
  shortDesc: string;
  placeId?: string;
  geo?: GeoPoint;
  mapCoords?: MapCanvasPoint;
}

export interface BookingRecord {
  id: string;
  orderCode: string;
  cardId?: string;
  category?: BookingCategory;
  title: string;
  branchName: string;
  dateLabel: string;
  endDateLabel?: string;
  timeSlot: string;
  timezone: string;
  guests: number;
  status: BookingStatus;
  amountValue?: number;
  amountCurrency?: string;
  amountJpy?: number;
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
  dateIso?: string;
  dayDateLabel: string;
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

export interface TransitLeg {
  mode: TransitMode;
  summary: string;
  detail: string;
  carrier?: string;
  fromLabel?: string;
  toLabel?: string;
  departTime?: string;
  arriveTime?: string;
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
  dateIso: string;
  dateLabel: string;
  weekdayLabel: string;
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
  discovery?: import('../../web/src/data/discovery.ts').PlaceDiscovery;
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
  undoStack: Array<{
    cardId: string;
    previousStatus: SelectionStatus;
    category: CategoryId;
    cardIndex: number;
  }>;
  conflict?: ConflictCase;
  itineraryVersion: 'draft' | 'active';
  activeVersionNum?: number;
  hasGeneratedItinerary: boolean;
  itineraryDays: ItineraryDay[];
  bookings: BookingRecord[];
  prepItems: PrepItem[];
  budget: BudgetSummary;
  savedTrace: SavedTraceItem[];
  lastSavedAt?: string;
}

export interface UserSettings {
  locale: import('../../web/src/i18n/locale.ts').Locale;
  defaultOrigin: string;
  currency: string;
  currencyAutoSync: boolean;
  reducedMotion: boolean;
  onboardingCompleted: boolean;
  emailCompanion: {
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
    resendApiKeySet?: boolean;
    resendApiKey: string;
    senderEmail: string;
    morningBrief: boolean;
    transitReminder: boolean;
    diningReminder: boolean;
    importantAlerts: boolean;
  };
  googleMaps: {
    apiKey: string;
    apiKeySet?: boolean;
    enableMapsJs: boolean;
    enablePlaces: boolean;
    enableRoutes: boolean;
    language: 'zh-CN' | 'en';
    connected: boolean;
  };
}

export interface MahJobRecord {
  id: string;
  tripId: string;
  requestId: string;
  mahTaskId: string | null;
  kind: 'research' | 'plan' | 'receipt_parse';
  conditionRevision: number;
  attempt: number;
  status: 'prepared' | 'queued' | 'running' | 'completed' | 'failed' | 'stale' | 'fallback_local';
  errorCode?: string;
  createdAt: string;
  updatedAt: string;
}
