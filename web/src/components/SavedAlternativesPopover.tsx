import { useI18n } from '../i18n';
import React, { useEffect, useMemo } from 'react';
import { useApp } from '../store/useAppStore';
import { SavedTraceItem } from '../types/landi';
import { CloseIcon } from './Icons';
import { CardPhoto } from './CardPhoto';
import './FloatingPopovers.css';

interface SavedAlternativesPopoverProps {
  open: boolean;
  replaceTarget: { dayIndex: number; visitId: string; stopTitle: string } | null;
  addDayTarget: { dayIndex: number; dateLabel: string } | null;
  onClose: () => void;
}

export const SavedAlternativesPopover: React.FC<SavedAlternativesPopoverProps> = ({
  open,
  replaceTarget,
  addDayTarget,
  onClose,
}) => {
  const { t, dateLabel } = useI18n();
  const {
    activeTrip,
    screen,
    setScreen,
    openDetail,
    replaceStopWithAlternative,
    addStopToDay,
  } = useApp();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Combine savedTrace with any newly liked cards in selections so count and list never diverge
  const allItems = useMemo<SavedTraceItem[]>(() => {
    const byId = new Map<string, SavedTraceItem>();
    for (const item of activeTrip.savedTrace) {
      if (screen !== 'itinerary' && activeTrip.selections[item.cardId] !== 'liked') continue;
      byId.set(item.cardId, item);
    }
    for (const [cardId, status] of Object.entries(activeTrip.selections)) {
      if (status === 'liked' && !byId.has(cardId)) {
        const card = activeTrip.cards.find((c) => c.id === cardId);
        if (card) {
          byId.set(cardId, {
            cardId: card.id,
            title: card.title,
            category: card.category,
            photo: card.photo,
            status: 'alternative',
            unscheduledReason: '已收藏，可随时加入行程',
          });
        }
      }
    }
    return Array.from(byId.values());
  }, [activeTrip.cards, activeTrip.savedTrace, activeTrip.selections, screen]);

  if (!open) return null;

  const scheduled = allItems.filter((s) => s.status === 'scheduled');
  const alternatives = allItems.filter((s) => s.status === 'alternative');

  const headerTitle = replaceTarget
    ? t('替换「{title}」', { title: t(replaceTarget.stopTitle) })
    : addDayTarget
    ? t('加入到 {date}', { date: dateLabel(addDayTarget.dateLabel) })
    : screen === 'itinerary' ? t('已选与备选去向') : t('我喜欢的候选');

  const headerSub = replaceTarget
    ? t('从收藏与备选中任选一项替换，原站点会保留在备选里')
    : addDayTarget
    ? t('任选一项加入当天行程，可随时调整时间')
    : allItems.length === 0
    ? t('还没有收藏喜欢的卡片')
    : screen === 'itinerary'
    ? t('共 {count} 项 · 已排入 {scheduled} 项 · 备选 {alternatives} 项', { count: allItems.length, scheduled: scheduled.length, alternatives: alternatives.length })
    : t('共 {count} 项喜欢 · 可继续查看详情与比较', { count: allItems.length });

  return (
    <>
      <div className="fp-overlay" onClick={onClose} aria-hidden="true" />
      <aside className="fp-sheet" role="dialog" aria-label={headerTitle}>
        <div className="fp-head">
          <div>
            <h2 className="fp-title">{headerTitle}</h2>
            <p className="fp-sub">{headerSub}</p>
          </div>
          <button type="button" className="circle-btn sm" onClick={onClose} aria-label={t('关闭')}>
            <CloseIcon size={14} />
          </button>
        </div>

        {allItems.length === 0 && (
          <div className="fp-card">
            <div className="fp-card-meta">{t('在左侧卡片点亮小红心后，它们都会汇总在这里。')}</div>
          </div>
        )}

        {alternatives.length > 0 && (
          <div className="fp-list">
            <span className="gm-group-label">{t('备选清单（{count}）', { count: alternatives.length })}</span>
            {alternatives.map((item) => (
              <div key={item.cardId} className="fp-saved-row">
                <div className="fp-saved-thumb">
                  <CardPhoto src={item.photo} alt={t(item.title)} thumbnail />
                </div>
                <div className="fp-saved-info">
                  <div className="fp-card-name">{t(item.title)}</div>
                  <div className="fp-card-meta">
                    {t(item.unscheduledReason ?? '可随时排入日程')}
                  </div>
                </div>
                {replaceTarget ? (
                  <button
                    type="button"
                    className="fp-saved-btn"
                    onClick={() => {
                      replaceStopWithAlternative(
                        replaceTarget.dayIndex,
                        replaceTarget.visitId,
                        item.cardId
                      );
                      onClose();
                    }}
                  >
                    {t('换入')}
                  </button>
                ) : addDayTarget ? (
                  <button
                    type="button"
                    className="fp-saved-btn"
                    onClick={() => {
                      addStopToDay(addDayTarget.dayIndex, item.cardId);
                      onClose();
                    }}
                  >
                    {t('加入')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="fp-action-link"
                    onClick={() => {
                      onClose();
                      openDetail(item.cardId);
                    }}
                  >
                    {t('详情')}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {scheduled.length > 0 && (
          <div className="fp-list">
            <span className="gm-group-label">{t('已排入行程（{count}）', { count: scheduled.length })}</span>
            {scheduled.map((item) => (
              <div key={item.cardId} className="fp-saved-row">
                <div className="fp-saved-thumb">
                  <CardPhoto src={item.photo} alt={t(item.title)} thumbnail />
                </div>
                <div className="fp-saved-info">
                  <div className="fp-card-name">{t(item.title)}</div>
                  <div className="fp-card-meta">{item.scheduledDateLabel ? dateLabel(item.scheduledDateLabel) : t('已排入日程')}</div>
                </div>
                {addDayTarget ? (
                  <button
                    type="button"
                    className="fp-saved-btn"
                    onClick={() => {
                      addStopToDay(addDayTarget.dayIndex, item.cardId);
                      onClose();
                    }}
                  >
                    {t('加入')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="fp-action-link"
                    onClick={() => {
                      onClose();
                      openDetail(item.cardId);
                    }}
                  >
                    {t('查看')}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {screen === 'itinerary' && !replaceTarget && !addDayTarget && (
          <button
            type="button"
            className="fp-full-btn"
            onClick={() => {
              onClose();
              setScreen('explore-coverflow');
            }}
          >
            {t('去卡片里继续挑选更多')}
          </button>
        )}
      </aside>
    </>
  );
};
