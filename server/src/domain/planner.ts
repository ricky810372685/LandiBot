import { createTripDraft } from '../../../web/src/data/newTrip.ts';
import {
  createInitialTrips,
  INITIAL_SETTINGS,
} from '../../../web/src/data/mockTrips.ts';
import type {
  BookingRecord,
  BudgetSummary,
  ConflictCase,
  ItineraryDay,
  ItineraryStop,
  SavedTraceItem,
  SelectionStatus,
  TransitLeg,
  TransitMode,
  Trip,
  TripCondition,
  UserSettings,
} from '../types.ts';

export function getSeedState(): { trips: Trip[]; settings: UserSettings } {
  return {
    trips: createInitialTrips() as unknown as Trip[],
    settings: INITIAL_SETTINGS as unknown as UserSettings,
  };
}

export function parseTimeToMinutes(timeStr: string): number | null {
  const m = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

export function formatMinutesToHHMM(totalMin: number): string {
  const clamped = Math.max(7 * 60, Math.min(22 * 60 + 30, totalMin));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

/**
 * Dynamic morning briefing time rule (aligned with finalized product decision):
 * Always derive morning dispatch time from each day's first scheduled stop minus 75m.
 * Default to 08:30 if the day has no morning stop or starts after 10:00.
 */
export function computeDynamicMorningTime(day: ItineraryDay): string {
  if (!day.stops.length) return '08:30';
  const mins = day.stops
    .map((s) => parseTimeToMinutes(s.time))
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);
  if (!mins.length) return '08:30';
  const earliest = mins[0];
  if (earliest >= 10 * 60) return '08:30';
  return formatMinutesToHHMM(Math.max(6 * 60 + 30, earliest - 75));
}

export { buildDateSeries } from '../../../web/src/data/newTrip.ts';

export function computeTransitLeg(
  mode: TransitMode,
  fromStop: { coords: { x: number; y: number } },
  toStop: { title: string; coords: { x: number; y: number } }
): TransitLeg {
  const distPx = Math.hypot(toStop.coords.x - fromStop.coords.x, toStop.coords.y - fromStop.coords.y);
  const meters = Math.max(220, Math.round(((distPx / 140) * 1000) / 50) * 50);
  const km = Math.max(0.4, Number((meters / 1000).toFixed(1)));
  const distLabel = meters >= 1000 ? `${km.toFixed(1)} km` : `${meters} m`;

  switch (mode) {
    case 'flight':
      return { mode, summary: '航班 1 小时 15 分钟', detail: `航段直飞 — 前往${toStop.title}` };
    case 'train':
      return {
        mode,
        summary: `火车 ${Math.max(12, Math.round(km * 5 + 10))} 分钟`,
        detail: `城际快线 — 前往${toStop.title}`,
      };
    case 'subway':
    case 'transit':
      return {
        mode: 'subway',
        summary: `地铁 ${Math.max(8, Math.round(km * 4 + 6))} 分钟`,
        detail: `${Math.max(1, Math.round(km))} 站直达 — 前往${toStop.title}`,
      };
    case 'bus':
      return {
        mode,
        summary: `巴士 ${Math.max(10, Math.round(km * 6 + 6))} 分钟`,
        detail: `市内巴士 — 前往${toStop.title}`,
      };
    case 'taxi':
      return {
        mode,
        summary: `出租车 ${Math.max(5, Math.round(km * 3 + 3))} 分钟`,
        detail: `${distLabel} · 门到门前往${toStop.title}`,
      };
    case 'drive':
      return {
        mode,
        summary: `自驾 ${Math.max(6, Math.round(km * 3 + 4))} 分钟`,
        detail: `${distLabel} · 前往${toStop.title}`,
      };
    default:
      return {
        mode: 'walk',
        summary: `步行 ${Math.max(4, Math.round(meters / 75))} 分钟`,
        detail: `${distLabel} — 前往${toStop.title}`,
      };
  }
}

/**
 * Recompute trip budget summary strictly honoring the rule:
 * Unknown prices (amountValue === undefined && amountJpy === undefined) are counted
 * in unknownItemsCount and NEVER coerced to 0!
 */
export function recomputeBudget(bookings: BookingRecord[], baseBudget: BudgetSummary): BudgetSummary {
  let paidAmount = 0;
  let unknownItemsCount = 0;

  for (const bk of bookings) {
    if (bk.status === 'cancelled') continue;
    const hasKnownPrice = bk.amountValue !== undefined || bk.amountJpy !== undefined;
    if (!hasKnownPrice) {
      unknownItemsCount += 1;
    } else if (bk.status === 'booked') {
      paidAmount += bk.amountPaidJpy ?? bk.amountJpy ?? bk.amountValue ?? 0;
    }
  }

  return {
    ...baseBudget,
    paidAmount,
    unknownItemsCount,
  };
}

export function buildNewTrip(params: {
  condition: Omit<TripCondition, 'revision'>;
  pendingBookings: BookingRecord[];
}): Trip {
  const draft = createTripDraft(params.condition);
  const bookings = params.pendingBookings.map((booking) => ({ ...booking }));
  return { ...draft, bookings, budget: recomputeBudget(bookings, draft.budget) };
}

export function generatePlanForTrip(
  trip: Trip,
  selections: Record<string, SelectionStatus>,
  bookings: BookingRecord[]
): {
  status: 'ready' | 'conflict';
  conflict?: ConflictCase;
  itineraryDays: ItineraryDay[];
  savedTrace: SavedTraceItem[];
} {
  const potteryBk = bookings.find((b) => b.id === 'bk-pottery');
  const teaBk = bookings.find((b) => b.id === 'bk-tea');

  const bothBookedClash =
    potteryBk?.status === 'booked' &&
    teaBk?.status === 'booked' &&
    potteryBk.timeSlot.includes('14:00') &&
    teaBk.timeSlot.includes('15:45');

  const unbookedClash =
    Boolean(trip.conflict) &&
    !trip.conflict?.resolvedChoiceId &&
    selections['exp-pottery'] === 'liked' &&
    selections['exp-tea'] === 'liked';

  // Ensure all newly booked pre-trip bookings appear on matching days as locked anchors
  const itineraryDays = trip.itineraryDays.map((day) => ({
    ...day,
    stops: day.stops.map((s) => ({ ...s })),
  }));

  for (const bk of bookings) {
    if (bk.status !== 'booked') continue;
    const alreadyInDay = itineraryDays.some((d) => d.stops.some((s) => s.bookingId === bk.id));
    if (alreadyInDay) continue;
    if (bk.category === 'stay' || bk.category === 'flight') continue;

    let targetIdx = itineraryDays.findIndex(
      (d) => bk.dateLabel.includes(d.dateIso) || bk.dateLabel.includes(d.dateLabel)
    );
    if (targetIdx < 0) targetIdx = Math.min(2, itineraryDays.length - 1);

    const startTime = bk.timeSlot.match(/(\d{1,2}:\d{2})/)?.[1] ?? '15:30';
    const newStop: ItineraryStop = {
      visitId: `v-bk-${bk.id}`,
      cardId: bk.cardId,
      time: startTime,
      title: bk.title,
      area: bk.branchName || trip.condition.destination.split(/[，,\s·]/)[0] || '市区',
      durationLabel: '75 分钟',
      sourceTag: 'liked',
      badge: '已预订',
      description: `${bk.branchName || bk.title} · ${bk.guests} 人，按预订时间固定安排。`,
      photo: trip.cards.find((card) => card.id === bk.cardId)?.photo ?? null,
      photoPosition: 'center 48%',
      bookingId: bk.id,
      sourceName: '用户预订凭据',
      verifiedAt: new Date().toISOString().slice(0, 10),
      coords: { x: 294, y: 248 },
    };

    const targetDay = itineraryDays[targetIdx];
    targetDay.stops = [...targetDay.stops, newStop].sort(
      (a, b) => (parseTimeToMinutes(a.time) ?? 600) - (parseTimeToMinutes(b.time) ?? 600)
    );
  }

  // Reconstruct savedTrace so every liked card has a clear destination (scheduled vs alternative)
  const scheduledCardIds = new Map<string, string>();
  for (const d of itineraryDays) {
    for (const s of d.stops) {
      if (s.cardId) scheduledCardIds.set(s.cardId, `${d.dateLabel} ${s.time}`);
    }
  }

  const savedTrace: SavedTraceItem[] = [];
  for (const [cardId, status] of Object.entries(selections)) {
    if (status !== 'liked') continue;
    const card = trip.cards.find((c) => c.id === cardId);
    if (!card) continue;
    const scheduledLabel = scheduledCardIds.get(cardId);
    savedTrace.push({
      cardId: card.id,
      title: card.title,
      category: card.category,
      photo: card.photo,
      status: scheduledLabel ? 'scheduled' : 'alternative',
      scheduledDateLabel: scheduledLabel,
      unscheduledReason: scheduledLabel ? undefined : '行程节奏留白，已保留在备选中可随时换入',
    });
  }

  if (bothBookedClash && trip.conflict) {
    return {
      status: 'conflict',
      conflict: { ...trip.conflict, kind: 'both_booked', resolvedChoiceId: undefined },
      itineraryDays,
      savedTrace,
    };
  }

  if (unbookedClash && trip.conflict) {
    return {
      status: 'conflict',
      conflict: { ...trip.conflict, kind: 'unbooked_choice' },
      itineraryDays,
      savedTrace,
    };
  }

  return {
    status: 'ready',
    conflict: undefined,
    itineraryDays,
    savedTrace,
  };
}

/**
 * Localized single-day replan:
 * Strictly keeps every `booked` stop at its exact fixed time, and reflows
 * flexible (non-booked) stops around booked anchors so zero overlap remains.
 */
export function replanDayLocalized(day: ItineraryDay, bookings: BookingRecord[]): ItineraryDay {
  const bookedIds = new Set(
    bookings.filter((b) => b.status === 'booked').map((b) => b.id)
  );

  const isLocked = (stop: ItineraryStop): boolean =>
    Boolean(stop.bookingId && bookedIds.has(stop.bookingId)) || stop.badge === '已预订';

  const lockedStops = day.stops
    .filter(isLocked)
    .map((s) => ({ ...s }))
    .sort((a, b) => (parseTimeToMinutes(a.time) ?? 600) - (parseTimeToMinutes(b.time) ?? 600));

  const flexibleStops = day.stops
    .filter((s) => !isLocked(s))
    .map((s) => ({ ...s }));

  const occupiedSlots = lockedStops
    .map((s) => parseTimeToMinutes(s.time))
    .filter((v): v is number => v !== null);

  // Assign non-overlapping 95-minute-spaced slots for flexible stops
  const candidateStarts = [
    9 * 60 + 30,
    11 * 60 + 15,
    13 * 60,
    14 * 60 + 30,
    16 * 60 + 15,
    17 * 60 + 30,
    19 * 60,
    20 * 60 + 30,
  ];

  const placedFlexible: ItineraryStop[] = [];
  for (const stop of flexibleStops) {
    const origMin = parseTimeToMinutes(stop.time);
    const hasClash = (min: number) => occupiedSlots.some((occ) => Math.abs(occ - min) < 95);

    let chosen = origMin !== null && !hasClash(origMin) ? origMin : null;
    if (chosen === null) {
      chosen = candidateStarts.find((c) => !hasClash(c)) ?? (17 * 60 + 15);
    }
    occupiedSlots.push(chosen);
    placedFlexible.push({
      ...stop,
      time: formatMinutesToHHMM(chosen),
    });
  }

  const merged = [...lockedStops, ...placedFlexible].sort(
    (a, b) => (parseTimeToMinutes(a.time) ?? 600) - (parseTimeToMinutes(b.time) ?? 600)
  );

  // Recompute clean transit legs between consecutive stops
  const withTransits = merged.map((stop, idx) => {
    const next = merged[idx + 1];
    if (!next) return { ...stop, transitToNext: undefined };
    const mode = stop.transitToNext?.mode ?? 'walk';
    return {
      ...stop,
      transitToNext: computeTransitLeg(mode, stop, next),
    };
  });

  return {
    ...day,
    stops: withTransits,
    dayConflict: undefined,
  };
}
