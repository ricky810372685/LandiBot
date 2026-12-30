import { createInitialTrips, exploreCatalog } from './mockTrips.ts';
import { isKyotoDestination } from './exploreCatalog.ts';
import type { ConflictCase, ConflictOption, ItineraryDay } from '../types/landi.ts';

const WEEKDAYS_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function buildDateSeries(startDateIso: string | undefined, daysCount: number): Array<{
  dateIso: string;
  dateLabel: string;
  weekdayLabel: string;
}> {
  const safeDays = Math.max(1, Math.min(14, daysCount || 5));
  const base = startDateIso && /^\d{4}-\d{2}-\d{2}$/.test(startDateIso)
    ? new Date(`${startDateIso}T12:00:00Z`)
    : new Date('2026-11-17T12:00:00Z');

  return Array.from({ length: safeDays }, (_, i) => {
    const d = new Date(base.getTime() + i * 86400_000);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return {
      dateIso: `${yyyy}-${mm}-${dd}`,
      dateLabel: `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`,
      weekdayLabel: WEEKDAYS_ZH[d.getUTCDay()],
    };
  });
}

// Shared by offline and HTTP creation. Never use a sample trip as the loading state.
export function createTripDraft<T extends { destination: string; startDateIso?: string; days: number }>(condition: T) {
  const destClean = condition.destination.trim() || '京都，日本';
  const isKyoto = isKyotoDestination(destClean);
  const template = createInitialTrips()[0];
  const cityShort = destClean.split(/[，,\s·]/)[0] || destClean;
  const newId = `trip-${crypto.randomUUID()}`;

  const dateSeries = buildDateSeries(condition.startDateIso, condition.days);
  const adaptedDays: ItineraryDay[] = dateSeries.map((ds, idx) => {
    // Only borrow suggested stops. A new trip has no sample reservations,
    // transport or lodging, and dates beyond the sample stay open.
    const src = isKyoto ? template.itineraryDays[idx] : undefined;
    return {
      ...ds,
      areaSummary: src?.areaSummary ?? cityShort,
      walkSummary: src?.walkSummary ?? '',
      baseStay: { name: '住宿待定', sub: cityShort, coords: { x: 280, y: 280 } },
      stops: (src?.stops ?? []).map((stop) => ({
        ...stop, bookingId: undefined, sourceTag: 'supplement' as const,
      })),
    };
  });

  let conflict: ConflictCase | undefined;
  const thirdDay = dateSeries[2];
  if (isKyoto && thirdDay && template.conflict) {
    const dayDateLabel = `${thirdDay.dateLabel} ${thirdDay.weekdayLabel}`;
    const unbooked = (option: ConflictOption): ConflictOption => ({
      ...option, bookingId: undefined, orderCode: undefined, bookedSlotLabel: `${dayDateLabel} ${option.slotLabel}`,
    });
    const [pottery, tea] = template.conflict.options;
    conflict = { ...template.conflict, dateIso: thirdDay.dateIso, dayDateLabel, options: [unbooked(pottery), unbooked(tea)] };
  }

  const cards = exploreCatalog.first(destClean);

  return {
    id: newId,
    name: `${cityShort}${condition.days}日`,
    cards,
    coverPhoto: cards.find((card) => card.category === 'sights' && card.photo)?.photo ?? '',
    status: 'exploring' as const,
    subtitleInMenu: `探索中 · ${condition.days} 天`,
    lastScreen: 'explore-coverflow' as const,
    itineraryVersion: 'draft' as const,
    hasGeneratedItinerary: false,
    condition: {
      ...condition,
      destination: destClean,
      revision: 1,
    },
    activeCategory: 'sights' as const,
    activeCardIndexByCategory: {
      sights: 0,
      food: 0,
      sweets: 0,
      experiences: 0,
      events: 0,
      shopping: 0,
      stays: 0,
    },
    selections: {},
    savedTrace: [],
    bookings: [],
    prepItems: [],
    budget: { ...template.budget, paidAmount: 0, confirmedDueAmount: 0, estimatedAmount: 0, unknownItemsCount: 0 },
    conflict,
    itineraryDays: adaptedDays,
    undoStack: [],
  };
}
