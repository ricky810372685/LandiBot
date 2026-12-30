import { useI18n } from '../i18n';
import React, { useEffect, useMemo, useState } from 'react';
import {
  BusIcon,
  DriveIcon,
  EditIcon,
  FlightIcon,
  HeartIcon,
  HomeIcon,
  LockIcon,
  MenuIcon,
  SubwayIcon,
  SwapIcon,
  TaxiIcon,
  TicketIcon,
  TrainIcon,
  TrashIcon,
  WalkIcon,
} from '../components/Icons';
import { ItineraryMap } from '../components/ItineraryMap';
import { CardPhoto } from '../components/CardPhoto';
import { loadActiveDayIndex, saveActiveDayIndex } from '../services/tripService';
import { useApp } from '../store/useAppStore';
import type { ItineraryStop, TransitLeg, TransitMode } from '../types/landi';
import './ItineraryScreen.css';

interface ItineraryScreenProps {
  activePopover: 'none' | 'bookings' | 'saved' | 'confirm';
  onTogglePopover: (pop: 'none' | 'bookings' | 'saved' | 'confirm') => void;
  onStartReplace: (target: { dayIndex: number; visitId: string; stopTitle: string }) => void;
  onStartAddToDay: (target: { dayIndex: number; dateLabel: string }) => void;
}

const TIME_SLOTS_15M: string[] = Array.from({ length: 63 }, (_, i) => {
  const totalMin = 7 * 60 + i * 15;
  const h = String(Math.floor(totalMin / 60)).padStart(2, '0');
  const m = String(totalMin % 60).padStart(2, '0');
  return `${h}:${m}`;
});

function buildTimeOptions(currentTime: string): string[] {
  const valid = /^\d{2}:\d{2}$/.test(currentTime) ? currentTime : '14:00';
  if (TIME_SLOTS_15M.includes(valid)) return TIME_SLOTS_15M;
  return [...TIME_SLOTS_15M, valid].sort();
}

const TRANSIT_OPTIONS: Array<{ mode: TransitMode; label: string }> = [
  { mode: 'walk', label: '步行' },
  { mode: 'subway', label: '地铁' },
  { mode: 'bus', label: '巴士' },
  { mode: 'taxi', label: '出租车' },
  { mode: 'train', label: '火车' },
  { mode: 'flight', label: '飞机' },
  { mode: 'drive', label: '自驾' },
];

function renderTransitIcon(mode: TransitMode, size = 12): React.ReactNode {
  switch (mode) {
    case 'flight':
      return <FlightIcon size={size} />;
    case 'train':
      return <TrainIcon size={size} />;
    case 'subway':
    case 'transit':
      return <SubwayIcon size={size} />;
    case 'taxi':
      return <TaxiIcon size={size} />;
    case 'bus':
      return <BusIcon size={size} />;
    case 'drive':
      return <DriveIcon size={size} />;
    default:
      return <WalkIcon size={size} />;
  }
}

function getTransitBetween(from: ItineraryStop, to: ItineraryStop): TransitLeg {
  if (from.transitToNext) return from.transitToNext;
  const distPx = Math.hypot(to.coords.x - from.coords.x, to.coords.y - from.coords.y);
  const meters = Math.max(180, Math.round(((distPx / 140) * 1000) / 50) * 50);
  const mins = Math.max(3, Math.round(meters / 75));
  const distLabel = meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${meters} m`;
  return {
    mode: 'walk',
    summary: `步行 ${mins} 分钟`,
    detail: `${distLabel} — 前往${to.title}`,
  };
}

export const ItineraryScreen: React.FC<ItineraryScreenProps> = ({
  activePopover,
  onTogglePopover,
  onStartReplace,
  onStartAddToDay,
}) => {
  const { t, locale, city, dateLabel, tripRange, stopTitle, stayName } = useI18n();
  const {
    activeTrip,
    settings,
    setMenuOpen,
    openDetail,
    openOrderVerify,
    removeItineraryStop,
    updateStopTime,
    updateStopTransitMode,
    reorderStopInDay,
    moveStopToDay,
    replanSingleDay,
    dismissDayConflict,
    showToast,
  } = useApp();

  // Persist selected day per trip so browser refresh stays on the exact day tab
  const [activeDayIdx, setActiveDayIdx] = useState(() =>
    loadActiveDayIndex(activeTrip.id, 2, activeTrip.itineraryDays.length)
  );
  const [activeStopId, setActiveStopId] = useState<string>('');
  const [manualAdjustMode, setManualAdjustMode] = useState(false);
  const [openPicker, setOpenPicker] = useState<{
    visitId: string;
    kind: 'time' | 'day' | 'transit';
  } | null>(null);

  useEffect(() => {
    setActiveDayIdx(loadActiveDayIndex(activeTrip.id, 2, activeTrip.itineraryDays.length));
  }, [activeTrip.id, activeTrip.itineraryDays.length]);

  const currentDay = activeTrip.itineraryDays[activeDayIdx] ?? activeTrip.itineraryDays[0];

  useEffect(() => {
    saveActiveDayIndex(activeTrip.id, activeDayIdx);
    setManualAdjustMode(false);
    setOpenPicker(null);
    if (currentDay && currentDay.stops.length > 0) {
      setActiveStopId(currentDay.stops[0].visitId);
    }
  }, [activeDayIdx, activeTrip.id]);

  useEffect(() => {
    if (!openPicker) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.it-picker-anchor, .it-walk-dot')) {
        setOpenPicker(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPicker(null);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openPicker]);

  const totalStopsCount = useMemo(
    () => activeTrip.itineraryDays.reduce((sum, d) => sum + d.stops.length, 0),
    [activeTrip.itineraryDays]
  );

  const pendingBookingsCount = useMemo(
    () =>
      activeTrip.bookings.filter(
        (b) => b.status === 'to_book' || b.status === 'pending_confirm'
      ).length,
    [activeTrip.bookings]
  );

  const likedCount = useMemo(() => {
    const c = Object.values(activeTrip.selections).filter((s) => s === 'liked').length;
    return Math.max(c, activeTrip.savedTrace.length);
  }, [activeTrip.selections, activeTrip.savedTrace.length]);

  const cityShort = activeTrip.condition.destination.split(/[，,·]/)[0].trim() || '京都';

  const transitSummary = (summary: string) => {
    const match = /^(步行|地铁|巴士|出租车|火车|飞机|自驾|公共交通) (\d+) 分钟$/.exec(summary);
    return match ? t('{mode} {count} 分钟', { mode: t(match[1]), count: Number(match[2]) }) : t(summary);
  };
  const transitDetail = (detail: string) => {
    if (locale === 'zh-CN') return detail;
    const intercity = /^城际轨道 \/ 特急前往(.+)$/.exec(detail);
    if (intercity) return t('城际轨道 / 特急前往{stop}', { stop: t(intercity[1]) });
    const match = /^(.+?)(?: — | · )(?:步行|市内巴士|门到门|驾车)?前往(.+)$/.exec(detail)
      ?? /^(.+?) · (?:市内地铁|门到门)直达(.+?)(?:附近)?$/.exec(detail);
    if (!match) return t(detail);
    const direct = /^(\d+) 站直达$/.exec(match[1]);
    const distance = direct ? t('{n} 站直达', { n: direct[1] }) : t(match[1]);
    return t('{distance} — 前往{stop}', { distance, stop: t(match[2]) });
  };

  if (!currentDay) return null;

  return (
    <main className="it-page">
      {/* 1. Pure Clean Top Bar (No Photo Banner) */}
      <header className="it-top-bar">
        <div className="it-top-left">
          <button
            type="button"
            className="circle-btn sm"
            onClick={() => setMenuOpen(true)}
            title={t('我的旅行与设置')}
            aria-label={t('打开全局菜单')}
          >
            <MenuIcon size={15} />
          </button>

          <div className="it-trip-id">
            <h1 className="it-trip-title">{city(cityShort)}</h1>
            <span className="it-trip-meta">
              {tripRange(activeTrip)} · {t('{count} 站', { count: totalStopsCount })}
            </span>
          </div>
        </div>

        <div className="it-top-right">
          <button
            type="button"
            className={`it-icon-pill ${pendingBookingsCount === 0 ? 'icon-only' : ''} ${
              activePopover === 'bookings' ? 'on' : ''
            }`}
            onClick={() =>
              onTogglePopover(activePopover === 'bookings' ? 'none' : 'bookings')
            }
            title={t('预订、行前准备与预算汇总')}
            aria-label={t('预订、行前准备与预算汇总')}
          >
            <TicketIcon size={14} />
            {pendingBookingsCount > 0 && <span>{pendingBookingsCount}</span>}
          </button>

          <button
            type="button"
            className={`it-icon-pill ${likedCount === 0 ? 'icon-only' : ''} ${
              activePopover === 'saved' ? 'on' : ''
            } ${likedCount > 0 ? 'has-liked' : ''}`}
            onClick={() => onTogglePopover(activePopover === 'saved' ? 'none' : 'saved')}
            title={t('已选与备选清单')}
            aria-label={t('已选与备选清单')}
          >
            <span className="it-heart-icon">
              <HeartIcon size={14} filled={likedCount > 0} />
            </span>
            {likedCount > 0 && <span>{likedCount}</span>}
          </button>

          <button
            type="button"
            className={`it-icon-pill icon-only ${manualAdjustMode ? 'editing' : ''}`}
            onClick={() => {
              if (manualAdjustMode) {
                setManualAdjustMode(false);
                dismissDayConflict(activeDayIdx);
                showToast(t('已保存 {date} 的手动调整', { date: dateLabel(currentDay.dateLabel) }));
              } else {
                setManualAdjustMode(true);
              }
            }}
            title={t(manualAdjustMode ? '完成调整' : '调整当日行程')}
            aria-label={t(manualAdjustMode ? '完成调整' : '调整当日行程')}
            aria-pressed={manualAdjustMode}
          >
            <EditIcon size={14} />
          </button>

          <button
            type="button"
            className="it-btn-dark"
            onClick={() => onTogglePopover('confirm')}
          >
            {t(activeTrip.itineraryVersion === 'active' ? '邮件陪伴' : '确认行程')}
          </button>
        </div>
      </header>

      {/* 2. Pure Full-Width Date Strip */}
      <nav className="it-date-strip" aria-label={t('出行日期')}>
        <div className="it-dates-row">
          {activeTrip.itineraryDays.map((day, idx) => {
            const isActive = idx === activeDayIdx;
            return (
              <button
                key={day.dateIso}
                type="button"
                className={`it-d-tab ${isActive ? 'active' : ''}`}
                onClick={() => setActiveDayIdx(idx)}
              >
                <span>{dateLabel(day.dateLabel)}</span>
                <span className="wk">{dateLabel(day.weekdayLabel)}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 3. Main Split Workspace: Left Timeline / Right Tall Map */}
      <section className="it-body-split">
        <div className="it-left-col">
              {/* Localized Single-Day Conflict Re-plan Bar OR Active Manual Adjust Hint */}
              {manualAdjustMode ? (
                <div className="it-replan-bar editing" role="region" aria-label={t('手动调整当天行程')}>
                  <div className="it-replan-txt">
                    <div className="it-replan-sub">
                      {t('可修改时间、上下调序或改期（已预订场次保持不变）')}
                    </div>
                  </div>
                  <div className="it-replan-acts">
                    <button
                      type="button"
                      className="it-replan-pri"
                      onClick={() => {
                        setManualAdjustMode(false);
                        dismissDayConflict(activeDayIdx);
                        showToast(t('已保存 {date} 的手动调整', { date: dateLabel(currentDay.dateLabel) }));
                      }}
                    >
                      {t('完成')}
                    </button>
                  </div>
                </div>
              ) : currentDay.dayConflict ? (
                <div className="it-replan-bar" role="alert">
                  <div className="it-replan-txt">
                    {t('将{stop}调整至{time}后，与{other}时间重叠', { stop: t(currentDay.dayConflict.anchorStopTitle), time: currentDay.dayConflict.anchorTime, other: t(currentDay.dayConflict.conflictingStopTitle) })}
                  </div>
                  <div className="it-replan-acts">
                    <button
                      type="button"
                      className="it-replan-sec"
                      onClick={() => setManualAdjustMode(true)}
                    >
                      {t('我自己调')}
                    </button>
                    <button
                      type="button"
                      className="it-replan-pri"
                      onClick={() => replanSingleDay(activeDayIdx)}
                    >
                      {t('帮我重排这一天')}
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="it-stream">
                {/* Arrival Intercity Transit (Flight / Train on Arrival Day) */}
                {currentDay.arrivalTransit && (
                  <div className="it-row first">
                    <div className="it-time base">
                      {t(currentDay.arrivalTransit.mode === 'flight' ? '抵达航班' : '城际抵达')}
                    </div>
                    <div className="it-axis">
                      <span className="it-axis-line" />
                      <span className={`it-axis-node transit mode-${currentDay.arrivalTransit.mode}`}>
                        {renderTransitIcon(currentDay.arrivalTransit.mode, 13)}
                      </span>
                    </div>
                    <div className="it-transit-card">
                      <div className="it-tc-top">
                        <div className="it-tc-route">
                          <span>{t(currentDay.arrivalTransit.fromLabel ?? '')}</span>
                          <span className="it-tc-arrow">→</span>
                          <span>{t(currentDay.arrivalTransit.toLabel ?? '')}</span>
                        </div>
                        {currentDay.arrivalTransit.carrier && (
                          <span className="it-tc-carrier">{t(currentDay.arrivalTransit.carrier)}</span>
                        )}
                      </div>
                      <div className="it-tc-sub">
                        <strong>{transitSummary(currentDay.arrivalTransit.summary)}</strong>
                        <span>·</span>
                        <span>{transitDetail(currentDay.arrivalTransit.detail)}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Base Stay */}
                <div className={`it-row ${currentDay.arrivalTransit ? '' : 'first'}`}>
                  <div className="it-time base">{t('住宿')}</div>
                  <div className="it-axis">
                    <span className="it-axis-line" />
                    <span className="it-axis-node base">
                      <HomeIcon size={13} />
                    </span>
                  </div>
                  <div className="it-base-card">
                    <div>
                      <div className="it-base-name">{stayName(currentDay.baseStay.name)}</div>
                      <div className="it-base-sub">{t(currentDay.baseStay.sub)}</div>
                    </div>
                    <button
                      type="button"
                      className="it-base-go"
                      onClick={() => openDetail('stay-higashiyama-machiya')}
                    >
                      {t('详情 →')}
                    </button>
                  </div>
                </div>

                {/* Daily Stops */}
                {currentDay.stops.map((stop, sIdx) => {
                  const isActive = stop.visitId === activeStopId;
                  const isLast = sIdx === currentDay.stops.length - 1;
                  const isTimelineEnd = isLast && !currentDay.departureTransit;
                  const linkedBk = stop.bookingId
                    ? activeTrip.bookings.find((b) => b.id === stop.bookingId)
                    : undefined;
                  const isBooked = linkedBk?.status === 'booked';

                  return (
                    <React.Fragment key={stop.visitId}>
                      <div className={`it-row ${isTimelineEnd ? 'last' : ''}`}>
                        <div className="it-time">
                          {manualAdjustMode && !isBooked ? (
                            <div
                              className="it-picker-anchor"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                className={`it-time-edit ${
                                  openPicker?.visitId === stop.visitId &&
                                  openPicker.kind === 'time'
                                    ? 'open'
                                    : ''
                                }`}
                                onClick={() =>
                                  setOpenPicker((cur) =>
                                    cur?.visitId === stop.visitId && cur.kind === 'time'
                                      ? null
                                      : { visitId: stop.visitId, kind: 'time' }
                                  )
                                }
                                aria-label={t('修改{stop}时间', { stop: stopTitle(stop) })}
                                title={t('修改时间')}
                              >
                                {/^\d{2}:\d{2}$/.test(stop.time) ? stop.time : '14:00'}
                              </button>

                              {openPicker?.visitId === stop.visitId &&
                                openPicker.kind === 'time' && (
                                  <div className="it-picker-menu time" role="listbox">
                                    {buildTimeOptions(stop.time).map((slot) => (
                                      <button
                                        key={slot}
                                        type="button"
                                        className={`it-picker-opt ${
                                          slot === stop.time ? 'active' : ''
                                        }`}
                                        onClick={() => {
                                          updateStopTime(activeDayIdx, stop.visitId, slot);
                                          setOpenPicker(null);
                                        }}
                                      >
                                        {slot}
                                      </button>
                                    ))}
                                  </div>
                                )}
                            </div>
                          ) : (
                            stop.time
                          )}
                        </div>
                        <div className="it-axis">
                          <span className="it-axis-line" />
                          <span
                            className={`it-axis-node ${isActive ? 'active' : ''}`}
                            aria-hidden="true"
                          />
                        </div>

                        <article
                          className={`it-stop-card ${isActive ? 'active' : ''}`}
                          onClick={() => setActiveStopId(stop.visitId)}
                        >
                          <div className="it-stop-photo">
                            <CardPhoto src={stop.photo} alt={stopTitle(stop)} position={stop.photoPosition} thumbnail />
                          </div>

                          <div className="it-stop-body">
                            <div>
                              <div className="it-st-top">
                                <h3 className="it-st-title">{stopTitle(stop)}</h3>
                                {isBooked ? (
                                  <span className="it-st-badge booked" title={t('已预订场次，自动重排时保持不变')}>
                                    <LockIcon size={10} />
                                    <span>{t('已预订')}</span>
                                  </span>
                                ) : stop.badge ? (
                                  <span className="it-st-badge">{t(stop.badge)}</span>
                                ) : null}
                              </div>

                              <div className="it-st-meta">
                                <span>
                                  {t(stop.area)} · {t(stop.durationLabel)}
                                </span>
                              </div>

                              <p className="it-st-desc">{t(stop.description)}</p>
                            </div>

                              <div className="it-st-foot">
                                {manualAdjustMode && !isBooked ? (
                                  <div
                                    className="it-manual-controls"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="it-m-chip"
                                      disabled={sIdx === 0}
                                      title={t('上移一站')}
                                      onClick={() =>
                                        reorderStopInDay(activeDayIdx, stop.visitId, -1)
                                      }
                                    >
                                      ↑
                                    </button>
                                    <button
                                      type="button"
                                      className="it-m-chip"
                                      disabled={isLast}
                                      title={t('下移一站')}
                                      onClick={() =>
                                        reorderStopInDay(activeDayIdx, stop.visitId, 1)
                                      }
                                    >
                                      ↓
                                    </button>
                                    <div className="it-picker-anchor">
                                      <button
                                        type="button"
                                        className={`it-m-select ${
                                          openPicker?.visitId === stop.visitId &&
                                          openPicker.kind === 'day'
                                            ? 'open'
                                            : ''
                                        }`}
                                        onClick={() =>
                                          setOpenPicker((cur) =>
                                            cur?.visitId === stop.visitId && cur.kind === 'day'
                                              ? null
                                              : { visitId: stop.visitId, kind: 'day' }
                                          )
                                        }
                                        aria-label={t('将{stop}改期', { stop: stopTitle(stop) })}
                                        title={t('改到其他日期')}
                                      >
                                        <span>{dateLabel(currentDay.dateLabel)}</span>
                                        <svg
                                          className="it-m-select-caret"
                                          width="10"
                                          height="10"
                                          viewBox="0 0 12 12"
                                          fill="none"
                                          aria-hidden="true"
                                        >
                                          <path
                                            d="M3 4.5L6 7.5L9 4.5"
                                            stroke="currentColor"
                                            strokeWidth="1.5"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                          />
                                        </svg>
                                      </button>

                                      {openPicker?.visitId === stop.visitId &&
                                        openPicker.kind === 'day' && (
                                          <div className="it-picker-menu day" role="listbox">
                                            {activeTrip.itineraryDays.map((d, dIdx) => (
                                              <button
                                                key={d.dateIso}
                                                type="button"
                                                className={`it-picker-opt ${
                                                  dIdx === activeDayIdx ? 'active' : ''
                                                }`}
                                                onClick={() => {
                                                  setOpenPicker(null);
                                                  if (dIdx !== activeDayIdx) {
                                                    moveStopToDay(
                                                      activeDayIdx,
                                                      stop.visitId,
                                                      dIdx
                                                    );
                                                  }
                                                }}
                                              >
                                                <span>{dateLabel(d.dateLabel)}</span>
                                                <span className="wk">{dateLabel(d.weekdayLabel)}</span>
                                              </button>
                                            ))}
                                          </div>
                                        )}
                                    </div>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="it-st-link"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (stop.bookingId) {
                                        openOrderVerify(stop.bookingId);
                                      } else if (stop.cardId) {
                                        openDetail(stop.cardId);
                                      }
                                    }}
                                  >
                                    {t(stop.bookingId
                                      ? isBooked
                                        ? '查看订单 →'
                                        : '前往预约 →'
                                      : '查看详情 →')}
                                  </button>
                                )}

                              <div className="it-st-icons">
                                <button
                                  type="button"
                                  className="it-mini-icon"
                                  title={t('从收藏替换')}
                                  aria-label={t('替换{stop}', { stop: stopTitle(stop) })}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onStartReplace({
                                      dayIndex: activeDayIdx,
                                      visitId: stop.visitId,
                                      stopTitle: stop.title,
                                    });
                                  }}
                                >
                                  <SwapIcon size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="it-mini-icon danger"
                                  title={t('移出当天行程')}
                                  aria-label={t('移出{stop}', { stop: stopTitle(stop) })}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeItineraryStop(activeDayIdx, stop.visitId);
                                  }}
                                >
                                  <TrashIcon size={13} />
                                </button>
                              </div>
                            </div>
                          </div>
                        </article>
                      </div>

                      {!isLast &&
                        currentDay.stops[sIdx + 1] &&
                        (() => {
                          const transit = getTransitBetween(stop, currentDay.stops[sIdx + 1]);
                          const normalizedMode: TransitMode =
                            transit.mode === 'transit' ? 'subway' : transit.mode;
                          const isTransitPickerOpen =
                            openPicker?.visitId === stop.visitId && openPicker.kind === 'transit';
                          return (
                            <div className="it-walk-row">
                              <div />
                              <div className="it-walk-axis">
                                <button
                                  type="button"
                                  className={`it-walk-dot mode-${normalizedMode} ${
                                    isTransitPickerOpen ? 'open' : ''
                                  }`}
                                  title={t('切换交通方式')}
                                  aria-label={t('切换交通方式')}
                                  onClick={() =>
                                    setOpenPicker((cur) =>
                                      cur?.visitId === stop.visitId && cur.kind === 'transit'
                                        ? null
                                        : { visitId: stop.visitId, kind: 'transit' }
                                    )
                                  }
                                >
                                  {renderTransitIcon(normalizedMode, 11.5)}
                                </button>
                              </div>
                              <div className="it-transit-slot it-picker-anchor">
                                <button
                                  type="button"
                                  className="it-walk-text-btn"
                                  onClick={() =>
                                    setOpenPicker((cur) =>
                                      cur?.visitId === stop.visitId && cur.kind === 'transit'
                                        ? null
                                        : { visitId: stop.visitId, kind: 'transit' }
                                    )
                                  }
                                  title={t('点击切换交通方式')}
                                >
                                  <strong>{transitSummary(transit.summary)}</strong>
                                  <span>·</span>
                                  <span>{transitDetail(transit.detail)}</span>
                                </button>

                                {isTransitPickerOpen && (
                                  <div className="it-transit-pop" role="listbox" aria-label={t('选择交通方式')}>
                                    {TRANSIT_OPTIONS.map((opt) => (
                                      <button
                                        key={opt.mode}
                                        type="button"
                                        className={`it-transit-opt ${
                                          normalizedMode === opt.mode ? 'on' : ''
                                        }`}
                                        onClick={() => {
                                          updateStopTransitMode(activeDayIdx, stop.visitId, opt.mode);
                                          setOpenPicker(null);
                                        }}
                                      >
                                        {renderTransitIcon(opt.mode, 12)}
                                        <span>{t(opt.label)}</span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}
                    </React.Fragment>
                  );
                })}

                {/* Departure Intercity Transit (Train / Flight on Return Day) */}
                {currentDay.departureTransit && (
                  <div className="it-row last it-dep-row">
                    <div className="it-time">
                      {currentDay.departureTransit.departTime ?? t('返程')}
                    </div>
                    <div className="it-axis">
                      <span className="it-axis-line" />
                      <span
                        className={`it-axis-node transit mode-${currentDay.departureTransit.mode}`}
                      >
                        {renderTransitIcon(currentDay.departureTransit.mode, 13)}
                      </span>
                    </div>
                    <div className="it-transit-card">
                      <div className="it-tc-top">
                        <div className="it-tc-route">
                          <span>{t(currentDay.departureTransit.fromLabel ?? '')}</span>
                          <span className="it-tc-arrow">→</span>
                          <span>{t(currentDay.departureTransit.toLabel ?? '')}</span>
                        </div>
                        {currentDay.departureTransit.carrier && (
                          <span className="it-tc-carrier">
                            {t(currentDay.departureTransit.carrier)}
                          </span>
                        )}
                      </div>
                      <div className="it-tc-sub">
                        <strong>{transitSummary(currentDay.departureTransit.summary)}</strong>
                        <span>·</span>
                        <span>{transitDetail(currentDay.departureTransit.detail)}</span>
                      </div>
                    </div>
                  </div>
                )}

                {(currentDay.stops.length === 0 || manualAdjustMode) && (
                  <button
                    type="button"
                    className="it-add-stop-btn"
                    onClick={() =>
                      onStartAddToDay({
                        dayIndex: activeDayIdx,
                        dateLabel: currentDay.dateLabel,
                      })
                    }
                  >
                    {t('+ 从收藏与备选加入一站到 {date}', { date: dateLabel(currentDay.dateLabel) })}
                  </button>
                )}
              </div>
        </div>

        {/* Right: Editorial Interactive Map (Google Maps JS when API Key configured, clean SVG fallback offline) */}
        <ItineraryMap
          currentDay={currentDay}
          activeStopId={activeStopId}
          onSelectStop={setActiveStopId}
          onOpenBaseStay={() => openDetail('stay-higashiyama-machiya')}
          googleMapsSettings={settings.googleMaps}
        />
      </section>
    </main>
  );
};
