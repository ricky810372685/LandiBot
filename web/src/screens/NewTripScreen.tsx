import { useI18n } from '../i18n';
import { LanguageSelect } from '../components/LanguageSelect';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarRangePicker,
  diffDaysInclusive,
  formatShortRange,
} from '../components/CalendarRangePicker';
import {
  CalendarIcon,
  MenuIcon,
  PinIcon,
  PlaneIcon,
  TicketIcon,
  UsersIcon,
  WalletIcon,
} from '../components/Icons';
import { cardPhotoUrl } from '../components/CardPhoto';
import { HERO_BACKDROPS } from '../data/mockTrips';
import { tripService } from '../services/tripService';
import { useApp } from '../store/useAppStore';
import {
  CURRENCY_LIST,
  CurrencyCode,
  getCurrencyOption,
  inferCurrencyFromOrigin,
} from '../utils/currency';
import { DESTINATION_CATALOG, DestinationEntry, searchDestinationSuggestions } from '../utils/destinationEn';
import { isBackendConnected } from '../services/api';
import './NewTripScreen.css';

export const NewTripScreen: React.FC = () => {
  const {
    settings,
    pendingBookings,
    setMenuOpen,
    submitNewTrip,
    openOrderVerify,
    updateSettings,
    showToast,
  } = useApp();

  const { locale, t, region, destinationLabel, range, days: dayCount, guests: guestCount } = useI18n();
  const [bgIndex, setBgIndex] = useState(0);
  const [origin, setOrigin] = useState(settings.defaultOrigin || '旧金山');
  const [originTouched, setOriginTouched] = useState(false);
  const [destination, setDestination] = useState('京都，日本');
  const [selectedEn, setSelectedEn] = useState<string | undefined>('KYOTO');

  // Real Calendar Date Range (with optional days-only mode inside picker)
  const [dateMode, setDateMode] = useState<'dates' | 'days'>('dates');
  const [startDate, setStartDate] = useState('2026-11-17');
  const [endDate, setEndDate] = useState('2026-11-21');
  const [days, setDays] = useState(5);

  const [guests, setGuests] = useState(2);
  const [guestsText, setGuestsText] = useState('2');
  const [budgetCurrency, setBudgetCurrency] = useState<CurrencyCode>(
    () => inferCurrencyFromOrigin(settings.defaultOrigin || '旧金山') ?? settings.currency
  );
  const [currencyManual, setCurrencyManual] = useState(false);
  const [budgetAmount, setBudgetAmount] = useState('');
  const [aiNote, setAiNote] = useState('');
  const [openPop, setOpenPop] = useState<'none' | 'calendar' | 'guests' | 'currency'>('none');

  // Sync default origin & currency live if changed from Global Settings while on NewTripScreen
  useEffect(() => {
    if (!originTouched && settings.defaultOrigin) {
      setOrigin(settings.defaultOrigin);
    }
  }, [settings.defaultOrigin, originTouched]);

  useEffect(() => {
    if (!currencyManual) {
      setBudgetCurrency(settings.currency);
    }
  }, [settings.currency, currencyManual]);

  // Keep trip budget currency synced with origin unless manually chosen
  useEffect(() => {
    if (currencyManual) return;
    const inferred = inferCurrencyFromOrigin(origin);
    if (inferred) {
      setBudgetCurrency(inferred);
    }
  }, [origin, currencyManual]);

  const [destFocused, setDestFocused] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const [resolving, setResolving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const destInputRef = useRef<HTMLInputElement>(null);

  // Keep the resolver's canonical selection separate from the translated label.
  // Free text stays exactly as typed, including when the user changes languages.
  const selected = selectedEn && DESTINATION_CATALOG.find(entry => entry.en === selectedEn);
  const suggestions = useMemo(() => {
    const query = destination.trim().toLocaleLowerCase(locale);
    if (selected || !destFocused || !query || /[，,]/.test(query)) return [];
    const local = DESTINATION_CATALOG.filter(entry => t(entry.zh).toLocaleLowerCase(locale).startsWith(query));
    return [...new Set([...local, ...searchDestinationSuggestions(destination, 5)])].slice(0, 5);
  }, [destFocused, destination, selected, locale, t]);

  useEffect(() => {
    if (settings.reducedMotion) return;
    const id = window.setInterval(() => {
      setBgIndex((i) => (i + 1) % HERO_BACKDROPS.length);
    }, 7500);
    return () => window.clearInterval(id);
  }, [settings.reducedMotion]);

  const applySuggestion = (entry: DestinationEntry) => {
    setDestination(`${entry.zh}，${entry.region}`);
    setSelectedEn(entry.en);
    setDestFocused(false);
    setHighlightIdx(-1);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resolving) return;
    setOpenPop('none');
    setDestFocused(false);
    setErrorMsg(null);
    setResolving(true);

    let res: Awaited<ReturnType<typeof tripService.resolveDestination>>;
    try {
      const query = destination.trim().toLocaleLowerCase(locale);
      const match = !selected && DESTINATION_CATALOG.find(entry =>
        t(entry.zh).toLocaleLowerCase(locale) === query || destinationLabel(entry).toLocaleLowerCase(locale) === query
      );
      res = await tripService.resolveDestination(match ? match.zh : destination);
    } catch {
      setErrorMsg('暂时无法识别目的地，请保留地名后重试');
      return;
    } finally {
      setResolving(false);
    }

    if (!res.valid || !res.displayLabel) {
      setErrorMsg(res.errorMessage ?? '请输入正确的目的地');
      destInputRef.current?.focus();
      destInputRef.current?.select();
      return;
    }

    if (res.correctedFrom) {
      showToast(t('已为你识别为 {city}', { city: t(res.cityZh ?? res.displayLabel) }));
    }

    const finalDays = dateMode === 'dates' ? diffDaysInclusive(startDate, endDate) : days;
    const dateRangeLabel =
      dateMode === 'dates'
        ? formatShortRange(startDate, endDate)
        : `待定日期 · ${finalDays} 天`;

    const curOpt = getCurrencyOption(budgetCurrency);
    const amountClean = budgetAmount.trim();
    const numericBudget = amountClean ? Number(amountClean.replace(/,/g, '')) : undefined;
    const formattedBudget = amountClean
      ? `${curOpt.symbol}${amountClean} ${budgetCurrency}`
      : undefined;

    if (budgetCurrency !== settings.currency) {
      updateSettings({ currency: budgetCurrency, currencyAutoSync: !currencyManual });
    }

    submitNewTrip({
      destination: res.displayLabel,
      destinationEn: res.watermarkEn ?? selectedEn,
      origin: origin.trim() || settings.defaultOrigin,
      days: finalDays,
      startDateIso: dateMode === 'dates' ? startDate : undefined,
      endDateIso: dateMode === 'dates' ? endDate : undefined,
      dateRangeLabel,
      guests,
      budgetAmount:
        numericBudget !== undefined && !Number.isNaN(numericBudget) ? numericBudget : undefined,
      budgetCurrency,
      budgetHint: formattedBudget,
      constraints: aiNote.trim() || undefined,
      hasExistingBookings: pendingBookings.length > 0,
    });
  };

  const currentBackdrop = HERO_BACKDROPS[bgIndex];
  const dateDisplayText =
    dateMode === 'dates' ? range(startDate, endDate) : t('约 {days}', { days: dayCount(days) });

  return (
    <main
      className="nt-canvas"
      onClick={() => {
        if (openPop !== 'none') setOpenPop('none');
        if (destFocused) setDestFocused(false);
      }}
    >
      {HERO_BACKDROPS.map((item, idx) => (
        <img
          key={item.id}
          src={cardPhotoUrl(item.src)}
          decoding="async"
          fetchPriority={idx === bgIndex ? 'high' : 'low'}
          onError={(event) => {
            if (event.currentTarget.getAttribute('src') !== item.src) event.currentTarget.src = item.src;
          }}
          alt=""
          className={`nt-bg-layer ${idx === bgIndex ? 'active' : ''}`}
          style={{ objectPosition: item.position }}
        />
      ))}
      <div className="nt-veil" />

      <header className="nt-top">
        <div className="nt-brand-left">
          <button
            type="button"
            className="circle-btn glass-dark"
            onClick={() => setMenuOpen(true)}
            title={t('我的旅行与设置')}
            aria-label={t('打开全局菜单')}
          >
            <MenuIcon size={16} />
          </button>
          <span className="nt-wordmark">LANDIBOT</span>
        </div>
        <LanguageSelect home />
      </header>

      <section className="nt-hero">
        <h1 className="nt-headline">{t('这一次，想去哪里？')}</h1>

        <div className="nt-composer-wrap" onClick={(e) => e.stopPropagation()}>
          <form className="nt-form-stack" onSubmit={handleSubmit}>
            <div className={`nt-composer ${errorMsg ? 'invalid' : ''}`}>
              {/* Row 1: Equal-Hierarchy Fields */}
            <div className="nt-fields-row">
              <label className="nt-field">
                <span className="nt-field-k">
                  <PlaneIcon size={12} />
                  <span>{t('出发地')}</span>
                </span>
                <input
                  className="nt-field-input"
                  value={!originTouched && origin === '旧金山' ? t(origin) : origin}
                  onFocus={() => {
                    setOpenPop('none');
                    setDestFocused(false);
                  }}
                  onChange={(e) => {
                    setOrigin(e.target.value);
                    setOriginTouched(true);
                  }}
                  placeholder={t('出发城市')}
                  aria-label={t('出发地')}
                />
              </label>

              <span className="nt-vdiv" />

              <label className="nt-field">
                <span className="nt-field-k">
                  <PinIcon size={13} />
                  <span>{t('到达地')}</span>
                </span>
                <input
                  ref={destInputRef}
                  className="nt-field-input"
                  value={selected ? destinationLabel(selected) : destination}
                  onFocus={() => {
                    setDestFocused(true);
                    setHighlightIdx(-1);
                    setOpenPop('none');
                  }}
                  onChange={(e) => {
                    setDestination(e.target.value);
                    setSelectedEn(undefined);
                    setHighlightIdx(-1);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
                      if (e.key === 'Enter') e.preventDefault();
                      return;
                    }
                    if (suggestions.length === 0) return;
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setHighlightIdx((i) => (i + 1) % suggestions.length);
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setHighlightIdx((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
                    } else if (e.key === 'Enter' && suggestions[highlightIdx]) {
                      e.preventDefault();
                      applySuggestion(suggestions[highlightIdx]);
                    } else if (e.key === 'Escape') {
                      setDestFocused(false);
                    }
                  }}
                  placeholder={t('想去哪里')}
                  aria-label={t('到达地')}
                  autoComplete="off"
                />
              </label>

              <span className="nt-vdiv" />

              <button
                type="button"
                className={`nt-field ${openPop === 'calendar' ? 'active' : ''}`}
                onClick={() => {
                  setDestFocused(false);
                  setOpenPop((p) => (p === 'calendar' ? 'none' : 'calendar'));
                }}
              >
                <span className="nt-field-k">
                  <CalendarIcon size={12} />
                  <span>{t('日期')}</span>
                </span>
                <span className="nt-field-val">{dateDisplayText}</span>
              </button>

              <span className="nt-vdiv" />

              <label
                className={`nt-field ${openPop === 'guests' ? 'active' : ''}`}
                onClick={() => {
                  setDestFocused(false);
                  setOpenPop('guests');
                }}
              >
                <span className="nt-field-k">
                  <UsersIcon size={12} />
                  <span>{t('人数')}</span>
                </span>
                <span className="nt-guests-inline">
                  <input
                    className="nt-guests-input"
                    type="text"
                    inputMode="numeric"
                    value={guestsText}
                    style={{ width: `${Math.max(1, guestsText.length) * 10 + 2}px` }}
                    onFocus={(e) => {
                      setDestFocused(false);
                      setOpenPop('guests');
                      e.currentTarget.select();
                    }}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                      setGuestsText(digits);
                      if (digits) {
                        setGuests(Math.max(1, Math.min(99, parseInt(digits, 10))));
                      }
                    }}
                    onBlur={() => {
                      const n = Math.max(1, Math.min(99, parseInt(guestsText, 10) || 1));
                      setGuests(n);
                      setGuestsText(String(n));
                    }}
                    aria-label={t('同行人数')}
                  />
                  {locale.startsWith('zh') && <span className="nt-guests-unit">人</span>}
                  {locale === 'ja' && <span className="nt-guests-unit">名</span>}
                  {locale === 'ko' && <span className="nt-guests-unit">명</span>}
                </span>
              </label>

              <span className="nt-vdiv" />

              <div className={`nt-field ${openPop === 'currency' ? 'active' : ''}`}>
                <span className="nt-field-k">
                  <WalletIcon size={12} />
                  <span>{t('预算')}</span>
                </span>
                <div className="nt-budget-inline">
                  <button
                    type="button"
                    className={`nt-cur-inline-btn ${openPop === 'currency' ? 'open' : ''}`}
                    onClick={() => {
                      setDestFocused(false);
                      setOpenPop((p) => (p === 'currency' ? 'none' : 'currency'));
                    }}
                    aria-expanded={openPop === 'currency'}
                    aria-label={t('选择预算币种')}
                  >
                    <span>{budgetCurrency}</span>
                    <svg
                      className="nt-cur-caret"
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
                  <input
                    className="nt-budget-input"
                    inputMode="numeric"
                    value={budgetAmount}
                    onFocus={() => {
                      setOpenPop('none');
                      setDestFocused(false);
                    }}
                    onChange={(e) => setBudgetAmount(e.target.value.replace(/[^\d,.]/g, ''))}
                    placeholder={t('选填')}
                    aria-label={t('预算金额')}
                  />
                </div>
              </div>

              <span className="nt-vdiv" />

              <button
                type="button"
                className="nt-field"
                onClick={() => {
                  setOpenPop('none');
                  setDestFocused(false);
                  openOrderVerify(pendingBookings.length > 0 ? 'new-list' : 'new-import');
                }}
              >
                <span className="nt-field-k">
                  <TicketIcon size={12} />
                  <span>{t('预订')}</span>
                </span>
                <span
                  className={`nt-field-val ${pendingBookings.length === 0 ? 'placeholder' : ''}`}
                >
                  {pendingBookings.length > 0 ? t('已添 {count} 项', { count: pendingBookings.length }) : t('添加')}
                </span>
              </button>
            </div>

            <div className="nt-hdiv" />

            {/* Row 2: Pure Freeform AI Reference Input */}
            <div className="nt-note-row">
              <input
                className="nt-note-input"
                value={aiNote}
                onFocus={() => {
                  setOpenPop('none');
                  setDestFocused(false);
                }}
                onChange={(e) => setAiNote(e.target.value)}
                placeholder={t('告诉 AI 你的旅行偏好（选填）')}
                title={t('自由补充偏好、节奏、忌口或任何想法，供 AI 下一步参考（选填）')}
                aria-label={t('补充想法供 AI 参考')}
              />
            </div>
            </div>

            <div className="nt-submit-row">
              <button
                type="submit"
                className="nt-submit-pill"
                disabled={resolving}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
                  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
                }}
              >
                <span className="nt-submit-ring" aria-hidden="true" />
                <span className="nt-submit-glow" aria-hidden="true" />
                <span className="nt-submit-label">
                  {resolving ? (
                    <>
                      <span className="nt-go-spinner" />
                      <span>{t('识别目的地…')}</span>
                    </>
                  ) : (
                    <span>{t('开始探索')}</span>
                  )}
                </span>
              </button>
            </div>
            <div className="nt-place-note">
              {t(isBackendConnected ? '将通过公开地图服务查找目的地附近的地点' : '当前为本地预览，可在探索页联网查找当地地点')}
            </div>
          </form>

          {/* Fuzzy Destination Suggestions */}
          {suggestions.length > 0 && !errorMsg && (
            <div className="nt-suggest-list" role="listbox" aria-label={t('到达地联想')}>
              {suggestions.map((entry, idx) => (
                <button
                  key={`${entry.zh}-${entry.en}`}
                  type="button"
                  role="option"
                  aria-selected={idx === highlightIdx}
                  className={`nt-suggest-item ${idx === highlightIdx ? 'active' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                  }}
                  onClick={() => applySuggestion(entry)}
                >
                  <span>
                    <span className="nt-suggest-zh">{t(entry.zh)}</span>
                    <span className="nt-suggest-region">{region(entry.region)}</span>
                  </span>
                  {locale !== 'en' && <span className="nt-suggest-en">{entry.en}</span>}
                </button>
              ))}
            </div>
          )}

          {/* Real Interactive Calendar Date Range Picker */}
          {openPop === 'calendar' && (
            <CalendarRangePicker
              mode={dateMode}
              startDate={startDate}
              endDate={endDate}
              days={days}
              onChangeMode={setDateMode}
              onChangeRange={(s, e, computedDays) => {
                setStartDate(s);
                setEndDate(e);
                setDays(computedDays);
              }}
              onChangeDays={setDays}
              onDone={() => setOpenPop('none')}
            />
          )}

          {/* Guests Stepper */}
          {openPop === 'guests' && (
            <div className="nt-guests-pop">
              <div className="nt-stepper">
                <button
                  type="button"
                  className="nt-step-btn"
                  aria-label={t('减少人数')}
                  onClick={() => {
                    const next = Math.max(1, guests - 1);
                    setGuests(next);
                    setGuestsText(String(next));
                  }}
                >
                  −
                </button>
                <strong>{guestCount(guests)}</strong>
                <button
                  type="button"
                  className="nt-step-btn"
                  aria-label={t('增加人数')}
                  onClick={() => {
                    const next = Math.min(99, guests + 1);
                    setGuests(next);
                    setGuestsText(String(next));
                  }}
                >
                  +
                </button>
              </div>
            </div>
          )}

          {/* Lightweight English Currency Picker Popover */}
          {openPop === 'currency' && (
            <div className="nt-currency-pop" role="listbox" aria-label={t('预算币种')}>
              <div className="nt-cur-grid">
                {CURRENCY_LIST.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    className={`nt-cur-opt ${budgetCurrency === opt.code ? 'on' : ''}`}
                    onClick={() => {
                      setBudgetCurrency(opt.code);
                      setCurrencyManual(true);
                      setOpenPop('none');
                    }}
                  >
                    {opt.code}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Direct clean invalid destination prompt */}
          {errorMsg && (
            <div className="nt-error-whisper" role="alert">
              {t(errorMsg)}
            </div>
          )}
        </div>
      </section>

      <footer className="nt-bottom">
        <span className="nt-place-whisper">{t(currentBackdrop.caption)}</span>
        <span />
      </footer>
    </main>
  );
};
