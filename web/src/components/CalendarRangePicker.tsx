import { useI18n } from '../i18n';
import React, { useMemo, useState } from 'react';
import './CalendarRangePicker.css';

interface CalendarRangePickerProps {
  mode: 'dates' | 'days';
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  days: number;
  onChangeMode: (mode: 'dates' | 'days') => void;
  onChangeRange: (startDate: string, endDate: string, computedDays: number) => void;
  onChangeDays: (days: number) => void;
  onDone: () => void;
}

function toIso(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function diffDaysInclusive(startIso: string, endIso: string): number {
  const a = parseIso(startIso).getTime();
  const b = parseIso(endIso).getTime();
  const diff = Math.round((b - a) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

// Legacy trip snapshots still use this label. Render ranges from ISO dates instead.
export function formatShortRange(startIso: string, endIso: string): string {
  const s = parseIso(startIso);
  const e = parseIso(endIso);
  const sm = s.getMonth() + 1;
  const sd = s.getDate();
  const em = e.getMonth() + 1;
  const ed = e.getDate();
  if (sm === em && sd === ed) return `${sm}月${sd}日`;
  if (sm === em) return `${sm}月${sd}日–${ed}日`;
  return `${sm}月${sd}日–${em}月${ed}日`;
}

export const CalendarRangePicker: React.FC<CalendarRangePickerProps> = ({
  mode,
  startDate,
  endDate,
  days,
  onChangeMode,
  onChangeRange,
  onChangeDays,
  onDone,
}) => {
  const { t, locale, range, days: dayCount } = useI18n();
  const weekdays = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2024, 0, 1 + i)));
  }, [locale]);
  const initialDate = parseIso(startDate || '2026-11-17');
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [pickingEnd, setPickingEnd] = useState(false);

  const cells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    // Monday-first offset: Sun(0) -> 6, Mon(1) -> 0 ...
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const list: (null | { day: number; iso: string })[] = [];
    for (let i = 0; i < startOffset; i++) list.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      list.push({ day: d, iso: toIso(viewYear, viewMonth, d) });
    }
    return list;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const handleDayClick = (iso: string) => {
    if (!pickingEnd) {
      onChangeRange(iso, iso, 1);
      setPickingEnd(true);
    } else {
      if (iso < startDate) {
        onChangeRange(iso, startDate, diffDaysInclusive(iso, startDate));
      } else {
        onChangeRange(startDate, iso, diffDaysInclusive(startDate, iso));
      }
      setPickingEnd(false);
    }
  };

  return (
    <div className="cal-pop" role="dialog" aria-label={t('选择出行日期')}>
      <div className="cal-mode-bar">
        <div className="cal-mode-seg">
          <button
            type="button"
            className={mode === 'dates' ? 'on' : ''}
            onClick={() => onChangeMode('dates')}
          >
            {t('选择日期')}
          </button>
          <button
            type="button"
            className={mode === 'days' ? 'on' : ''}
            onClick={() => onChangeMode('days')}
          >
            {t('仅定天数')}
          </button>
        </div>

        <button type="button" className="cal-done-btn" onClick={onDone}>
          {t('完成')}
        </button>
      </div>

      {mode === 'dates' ? (
        <>
          <div className="cal-header">
            <button
              type="button"
              className="cal-nav-btn"
              onClick={() => shiftMonth(-1)}
              aria-label={t('上个月')}
            >
              ‹
            </button>
            <span className="cal-month-title">
              {new Date(viewYear, viewMonth, 1).toLocaleDateString(locale, { year: 'numeric', month: 'long' })}
            </span>
            <button
              type="button"
              className="cal-nav-btn"
              onClick={() => shiftMonth(1)}
              aria-label={t('下个月')}
            >
              ›
            </button>
          </div>

          <div className="cal-weekdays">
            {weekdays.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div className="cal-grid">
            {cells.map((cell, idx) => {
              if (!cell) return <span key={`e-${idx}`} className="cal-empty" />;
              const isStart = cell.iso === startDate;
              const isEnd = cell.iso === endDate;
              const inRange = cell.iso > startDate && cell.iso < endDate;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  className={`cal-day ${isStart ? 'start' : ''} ${isEnd ? 'end' : ''} ${
                    inRange ? 'in-range' : ''
                  }`}
                  aria-label={parseIso(cell.iso).toLocaleDateString(locale, { dateStyle: 'full' })}
                  aria-pressed={isStart || isEnd || inRange}
                  onClick={() => handleDayClick(cell.iso)}
                >
                  <span>{cell.day}</span>
                </button>
              );
            })}
          </div>

          <div className="cal-foot">
            <span>
              {pickingEnd
                ? t('请选择返程日期')
                : range(startDate, endDate) + ' · ' + dayCount(diffDaysInclusive(startDate, endDate))}
            </span>
          </div>
        </>
      ) : (
        <div className="cal-days-pane">
          <span className="cal-days-label">{t('出行天数')}</span>
          <div className="cal-days-stepper">
            <button
              type="button"
              className="cal-step-btn"
              aria-label={t('减少天数')}
              onClick={() => onChangeDays(Math.max(2, days - 1))}
            >
              −
            </button>
            <strong>{dayCount(days)}</strong>
            <button
              type="button"
              className="cal-step-btn"
              aria-label={t('增加天数')}
              onClick={() => onChangeDays(Math.min(14, days + 1))}
            >
              +
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
