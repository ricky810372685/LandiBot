import { useI18n } from '../i18n';
import React, { useEffect, useState } from 'react';
import { CheckIcon, LockIcon, MenuIcon } from '../components/Icons';
import { useApp } from '../store/useAppStore';
import './ConflictScreen.css';

export const ConflictScreen: React.FC = () => {
  const { t, dateLabel, guests } = useI18n();
  const {
    activeTrip,
    settings,
    setMenuOpen,
    setScreen,
    resolveConflictUnbooked,
    openOrderVerify,
    saveDraftAndToast,
  } = useApp();

  const [selectedId, setSelectedId] = useState<string>(
    () => activeTrip.conflict?.options[0]?.id ?? 'pottery'
  );
  const [hashBookedPreview, setHashBookedPreview] = useState(
    () => window.location.hash.endsWith('/conflict-booked')
  );
  const conflict = activeTrip.conflict;

  useEffect(() => {
    const syncHash = () => setHashBookedPreview(window.location.hash.endsWith('/conflict-booked'));
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  useEffect(() => {
    if (!conflict) {
      setScreen('itinerary');
    }
  }, [conflict, setScreen]);

  if (!conflict) {
    return null;
  }

  const potteryBk = activeTrip.bookings.find((b) => b.id === 'bk-pottery');
  const teaBk = activeTrip.bookings.find((b) => b.id === 'bk-tea');
  const bothBooked =
    hashBookedPreview ||
    settings.demoConflictMode === 'both_booked' ||
    (potteryBk?.status === 'booked' && teaBk?.status === 'booked' && teaBk.timeSlot.includes('15:45'));

  const potteryAdjusted =
    potteryBk?.status === 'cancelled' ||
    (Boolean(potteryBk?.verified) && !potteryBk!.timeSlot.includes('14:00'));
  const teaAdjusted =
    teaBk?.status === 'cancelled' ||
    (Boolean(teaBk?.verified) && !teaBk!.timeSlot.includes('15:45'));
  const bookedConflictResolved = potteryAdjusted || teaAdjusted;

  return (
    <main className="cf-screen">
      <header className="cf-top">
        <div className="cf-top-left">
          <button
            type="button"
            className="circle-btn"
            onClick={() => setMenuOpen(true)}
            title={t('我的旅行与设置')}
            aria-label={t('打开全局菜单')}
          >
            <MenuIcon size={15} />
          </button>
          <span className="cf-trip-sub">
            {bothBooked ? `${dateLabel(conflict.dayDateLabel)} · ${t('预订冲突')}` : dateLabel(conflict.dayDateLabel)}
          </span>
        </div>

        <button
          type="button"
          className="cf-save-exit"
          onClick={() => {
            saveDraftAndToast();
            setScreen(activeTrip.hasGeneratedItinerary ? 'itinerary' : 'explore-coverflow');
          }}
        >
          {t('稍后处理')}
        </button>
      </header>

      <section className="cf-center">
        <div className="cf-inner">
          {!bothBooked ? (
            <>
              <h1 className="cf-headline">
                {t(conflict.headlineUnbookedPrefix)}
                <span className="late">{t(conflict.headlineLatePart)}</span>
                {t(conflict.headlineUnbookedSuffix)}
              </h1>

              <div className="cf-tl">
                <div className="cf-tl-node">
                  14:00–15:30 <span className="sub">{t('陶艺')}</span>
                </div>
                <div className="cf-tl-mid">
                  <span className="cf-tl-line" />
                  <span className="cf-tl-time">{t(conflict.timelineTransit)}</span>
                  <span className="cf-tl-line" />
                </div>
                <span className="cf-tl-warn">{t(conflict.timelineWarn)}</span>
              </div>

              <div className="cf-grid-2">
                {conflict.options.map((opt) => {
                  const isSel = selectedId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className={`cf-opt ${isSel ? 'sel' : ''}`}
                      onClick={() => setSelectedId(opt.id)}
                    >
                      <div className="cf-opt-img">
                        <img
                          src={opt.photo}
                          alt={t(opt.title)}
                          style={{ objectPosition: opt.photoPosition }}
                        />
                        {isSel && (
                          <span className="cf-sel-dot">
                            <CheckIcon size={14} />
                          </span>
                        )}
                      </div>
                      <div className="cf-opt-body">
                        <div className="cf-opt-top">
                          <h2 className="cf-opt-name">{t(opt.title)}</h2>
                          <span className="cf-opt-slot">{t(opt.slotLabel)}</span>
                        </div>
                        <div className="cf-opt-pts">
                          <div>{t(opt.keepSummary)}</div>
                          <div className="dim">{t(opt.fallbackSummary)}</div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="cf-act-row">
                <div className="cf-delegate">
                  <button
                    type="button"
                    className="cf-btn-light"
                    onClick={() =>
                      resolveConflictUnbooked(conflict.options[0]?.id ?? 'pottery', true)
                    }
                  >
                    {t('帮我决定这一次')}
                  </button>
                  <span className="cf-btn-hint">{t('仅限本次')}</span>
                </div>

                <button
                  type="button"
                  className="cf-btn-dark"
                  onClick={() => resolveConflictUnbooked(selectedId, false)}
                >
                  {t('采用并继续 →')}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="cf-lock-head">
                <span className={`cf-lock-icon ${bookedConflictResolved ? 'resolved' : ''}`}>
                  {bookedConflictResolved ? <CheckIcon size={16} /> : <LockIcon size={16} />}
                </span>
                <h1 className="cf-lock-headline">
                  {t(bookedConflictResolved
                    ? '时间重叠已解除，可以继续生成行程'
                    : '两项已订体验时间重叠，请先调整其中一项')}
                </h1>
              </div>

              {!bookedConflictResolved && (
                <div className="cf-tl">
                  <div className="cf-tl-node">
                    14:00–15:30 <span className="sub">{t('陶艺')}</span>
                  </div>
                  <div className="cf-tl-mid">
                    <span className="cf-tl-line" />
                    <span className="cf-tl-time">{t(conflict.timelineTransit)}</span>
                    <span className="cf-tl-line" />
                  </div>
                  <span className="cf-tl-warn">{t('15:45 截止 · 晚到 20 分钟')}</span>
                </div>
              )}

              <div className="cf-grid-2">
                {conflict.options.map((opt) => {
                  const bk = opt.id === 'pottery' ? potteryBk : teaBk;
                  const isCancelled = bk?.status === 'cancelled';
                  const isEdited =
                    Boolean(bk?.verified) &&
                    ((opt.id === 'pottery' && !bk!.timeSlot.includes('14:00')) ||
                      (opt.id === 'tea' && !bk!.timeSlot.includes('15:45')));

                  const slotText = isCancelled
                    ? t('已取消预订')
                    : isEdited && bk
                    ? `${dateLabel(conflict.dayDateLabel)} ${t(bk.timeSlot)} · ${guests(bk.guests)}`
                    : opt.bookedSlotLabel === `${conflict.dayDateLabel} ${opt.slotLabel}`
                    ? `${dateLabel(conflict.dayDateLabel)} ${t(opt.slotLabel)}`
                    : t(opt.bookedSlotLabel);

                  return (
                    <article
                      key={opt.id}
                      className={`cf-b-card ${isCancelled ? 'cancelled' : ''}`}
                    >
                      <div className="cf-b-img">
                        <img
                          src={opt.photo}
                          alt={t(opt.bookedTitle)}
                          style={{ objectPosition: opt.photoPosition }}
                        />
                      </div>
                      <div className="cf-b-body">
                        <div className="cf-b-top">
                          <div>
                            <div className="cf-b-name">{t(opt.bookedTitle)}</div>
                            <div className={`cf-b-sub ${isEdited ? 'updated' : ''}`}>
                              {slotText}
                            </div>
                          </div>
                          {isEdited && <span className="cf-b-status">{t('已调整')}</span>}
                        </div>
                        <button
                          type="button"
                          className="cf-b-btn"
                          onClick={() => opt.bookingId && openOrderVerify(opt.bookingId)}
                        >
                          <span>
                            {t(isCancelled
                              ? '重新录入预订'
                              : isEdited
                              ? '查看已调整预订'
                              : '修改或取消预订')}
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {bookedConflictResolved && (
                <div className="cf-act-row end">
                  <button
                    type="button"
                    className="cf-btn-dark"
                    onClick={() => setScreen('itinerary')}
                  >
                    {t('继续生成行程 →')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  );
};
