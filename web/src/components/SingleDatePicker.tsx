import { useI18n } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { CalendarIcon } from './Icons';

interface SingleDatePickerProps {
  value: string; // YYYY-MM-DD (start date)
  endValue?: string; // optional YYYY-MM-DD for multi-day bookings (e.g. hotel stays)
  onChange: (startIso: string, endIso?: string) => void;
  ariaLabel?: string;
}


function parseIso(iso: string): { y: number; m: number; d: number } {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return { y: 2026, m: 10, d: 19 };
  return {
    y: Number(match[1]),
    m: Number(match[2]) - 1,
    d: Number(match[3]),
  };
}

function toIso(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export const SingleDatePicker: React.FC<SingleDatePickerProps> = ({
  value,
  endValue,
  onChange,
  ariaLabel = '选择日期',
}) => {
  const { locale, t } = useI18n();
  const formatDate = (iso: string, range = false) => {
    const { y, m, d } = parseIso(iso);
    return new Intl.DateTimeFormat(locale, { ...(range ? {} : { year: 'numeric' as const }), month: 'short', day: 'numeric' }).format(new Date(y, m, d));
  };
  const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2026, 10, 1 + i)));
  const initial = parseIso(value);
  const [open, setOpen] = useState(false);
  const [pickingEnd, setPickingEnd] = useState(false);
  const [viewYear, setViewYear] = useState(initial.y);
  const [viewMonth, setViewMonth] = useState(initial.m);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const parsed = parseIso(value);
    setViewYear(parsed.y);
    setViewMonth(parsed.m);
  }, [value]);

  useEffect(() => {
    if (!open) {
      setPickingEnd(false);
      return;
    }
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells: Array<number | null> = [];
  for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const handleDayClick = (iso: string) => {
    if (!pickingEnd) {
      onChange(iso, undefined);
      setPickingEnd(true);
      return;
    }
    if (iso === value) {
      onChange(iso, undefined);
      setOpen(false);
      return;
    }
    if (iso > value) {
      onChange(value, iso);
    } else {
      onChange(iso, value);
    }
    setOpen(false);
  };

  return (
    <div className="md-date-anchor" ref={wrapRef}>
      <button
        type="button"
        className={`md-date-trigger ${open ? 'open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-label={t(ariaLabel)}
        aria-expanded={open}
      >
        <span>{endValue && endValue > value ? `${formatDate(value, true)} – ${formatDate(endValue, true)}` : formatDate(value)}</span>
        <span className="md-date-icon">
          <CalendarIcon size={14} />
        </span>
      </button>

      {open && (
        <div className="md-cal-pop" role="dialog" aria-label={t(ariaLabel)}>
          <div className="md-cal-head">
            <button
              type="button"
              className="md-cal-nav"
              onClick={() => shiftMonth(-1)}
              aria-label={t('上个月')}
            >
              ‹
            </button>
            <span className="md-cal-month">
              {new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long' }).format(new Date(viewYear, viewMonth, 1))}
            </span>
            <button
              type="button"
              className="md-cal-nav"
              onClick={() => shiftMonth(1)}
              aria-label={t('下个月')}
            >
              ›
            </button>
          </div>

          <div className="md-cal-wk">
            {weekdays.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div className="md-cal-grid">
            {cells.map((day, idx) => {
              if (day === null) return <span key={`e-${idx}`} className="md-cal-empty" />;
              const iso = toIso(viewYear, viewMonth, day);
              const isStart = iso === value;
              const isEnd = Boolean(endValue && iso === endValue);
              const inRange = Boolean(endValue && iso > value && iso < endValue);

              return (
                <button
                  key={iso}
                  type="button"
                  className={`md-cal-day ${isStart || isEnd ? 'selected' : ''} ${
                    inRange ? 'in-range' : ''
                  }`}
                  onClick={() => handleDayClick(iso)}
                  aria-label={formatDate(iso)}
                  aria-pressed={isStart || isEnd}
                >
                  {day.toLocaleString(locale)}
                </button>
              );
            })}
          </div>

          <div className="md-cal-foot">
            <span className="md-cal-hint">
              {t(pickingEnd ? '可再点一天设结束日期' : '单日或连选两日')}
            </span>
            <button
              type="button"
              className="md-cal-done"
              onClick={() => setOpen(false)}
            >
              {t('确定')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
