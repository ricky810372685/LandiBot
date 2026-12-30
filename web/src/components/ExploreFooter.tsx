import { useI18n } from '../i18n';
import { useEffect, useState } from 'react';
import { MORE_COUNT } from '../data/exploreCatalog';
import { currentDiscovery } from '../data/discovery';
import { CATEGORIES, exploreCatalog } from '../data/mockTrips';
import { useApp } from '../store/useAppStore';
import { ArrowRightIcon, RefreshIcon } from './Icons';
import { BatchOrbitOverlay } from './BatchOrbitOverlay';

export function ExploreFooter({ mode }: { mode: 'grid' | 'coverflow' }) {
  const { t } = useI18n();
  const {
    activeTrip: trip, settings, loadingMore, moreError, refreshActiveCategoryBatch,
    goNextCategory, setScreen, setActiveCardIndex, beginPlanning,
  } = useApp();
  const category = trip.activeCategory;
  const cards = exploreCatalog.visible(trip, category);
  const index = trip.activeCardIndexByCategory[category];
  const discovery = currentDiscovery(trip);
  const live = discovery?.mode === 'places';
  const remaining = live ? [] : exploreCatalog.remaining(trip.condition.destination, category,
    [...trip.cards.map((c) => c.id), ...Object.keys(trip.selections)]);
  const count = live ? discovery.remaining[category] ?? 0 : remaining.length;
  const current = CATEGORIES.findIndex((c) => c.id === category);
  const next = CATEGORIES[(current + 1) % CATEGORIES.length];
  const [orbiting, setOrbiting] = useState(false);
  // A fast local response needs no loading animation. Never defer the request to an animation callback.
  useEffect(() => {
    setOrbiting(false);
    if (!loadingMore || settings.reducedMotion) return;
    const timer = window.setTimeout(() => setOrbiting(true), 350);
    return () => window.clearTimeout(timer);
  }, [loadingMore, settings.reducedMotion, category, trip.id]);

  return (
    <footer className="ex-bottom">
      <div className="ex-bottom-left">
        {count > 0 ? (
          <button type="button" className="ex-more-btn refresh-btn" disabled={loadingMore}
            aria-busy={loadingMore} onClick={refreshActiveCategoryBatch}>
            <RefreshIcon size={15} />
            {loadingMore ? t('正在加载…') : moreError ? t('加载失败，重试') : t('探索更多 +{count}', { count: Math.min(count, MORE_COUNT) })}
          </button>
        ) : <span className="ex-all" role="status">{live ? t('本次查到 {count} 项', { count: cards.length }) : t('已展示全部 {count} 项', { count: cards.length })}</span>}
        <button type="button" className="ex-next-btn" onClick={goNextCategory}>
          {t(next.label)} <ArrowRightIcon size={13} />
        </button>
      </div>
      {mode === 'coverflow' ? (
        <div className="cf-dots" role="group" aria-label={t('当前分类卡片')}>
          {cards.map((card, idx) => Math.abs(idx - index) <= 9 && (
            <button key={card.id} type="button" aria-current={idx === index ? 'true' : undefined}
              className={`cf-dot ${idx === index ? 'on' : ''} ${trip.selections[card.id] ?? ''}`}
              onClick={() => setActiveCardIndex(category, idx)} aria-label={t('切换到 {title}', { title: t(card.title) })} />
          ))}
          <span className="ex-count" aria-live="polite">{cards.length ? index + 1 : 0} / {cards.length}</span>
        </div>
      ) : <span className="ex-count" aria-live="polite">{t('{category} · {count} 项可选', { category: t(CATEGORIES[current].label), count: cards.length })}</span>}
      <div className="ex-bottom-right">
        {trip.hasGeneratedItinerary && (
          <button type="button" className="ex-back-itinerary-btn" onClick={() => setScreen('itinerary')}>
            {t('返回行程')}
          </button>
        )}
        <button type="button" className="ex-plan-btn" onClick={beginPlanning}>
          <span>{trip.hasGeneratedItinerary ? t('重新规划') : t('开始规划')}</span>
          <ArrowRightIcon size={14} />
        </button>
      </div>
      <BatchOrbitOverlay open={loadingMore && orbiting} categoryLabel={t(CATEGORIES[current].label)}
        photos={remaining.slice(0, MORE_COUNT).flatMap((card) => card.photo ? [card.photo] : [])}
        onComplete={() => setOrbiting(false)} />
    </footer>
  );
}

export function EmptyCategory() {
  const { t } = useI18n();
  const { goNextCategory, activeTrip } = useApp();
  return <div className="ex-empty">
    <p>{activeTrip.activeCategory === 'events' ? t('暂无已核实日期的限时活动') : t('这个分类暂时没有合适的候选')}</p>
    <button type="button" className="ex-more-btn" onClick={goNextCategory}>{t('看看下一类')}</button>
  </div>;
}
