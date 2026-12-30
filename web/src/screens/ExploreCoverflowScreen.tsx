import { useI18n } from '../i18n';
import React, { useCallback, useEffect, useRef } from 'react';
import { CardPhoto } from '../components/CardPhoto';
import { EmptyCategory, ExploreFooter } from '../components/ExploreFooter';
import { ExploreHeader } from '../components/ExploreHeader';
import {
  CalendarIcon,
  ClockIcon,
  CloseIcon,
  HeartIcon,
} from '../components/Icons';
import { exploreCatalog } from '../data/mockTrips';
import { useApp } from '../store/useAppStore';
import './ExploreCoverflowScreen.css';

interface ExploreCoverflowScreenProps {
  onOpenSaved: () => void;
}

export const ExploreCoverflowScreen: React.FC<ExploreCoverflowScreenProps> = ({
  onOpenSaved,
}) => {
  const { t } = useI18n();
  const {
    activeTrip,
    screen,
    detailCardId,
    menuOpen,
    setScreen,
    setActiveCardIndex,
    setCardSelection,
    undoLastSelection,
    openDetail,
  } = useApp();

  const cat = activeTrip.activeCategory;
  const cards = exploreCatalog.visible(activeTrip, cat);
  const rawIdx = activeTrip.activeCardIndexByCategory[cat] ?? 0;
  const activeIdx = cards.length > 0 ? Math.min(rawIdx, cards.length - 1) : 0;

  const wheelLockRef = useRef<number>(0);
  const dragStartXRef = useRef<number | null>(null);
  const didDragRef = useRef<boolean>(false);

  const stepBy = useCallback(
    (delta: number) => {
      if (cards.length <= 1) return;
      const next = (activeIdx + delta + cards.length) % cards.length;
      if (next !== activeIdx) {
        setActiveCardIndex(cat, next);
      }
    },
    [activeIdx, cards.length, cat, setActiveCardIndex]
  );

  // Neutral keyboard browsing (ArrowLeft / ArrowRight never alter selection)
  useEffect(() => {
    if (screen !== 'explore-coverflow' || detailCardId || menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBy(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepBy(1);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undoLastSelection();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailCardId, menuOpen, screen, stepBy, undoLastSelection]);

  const handleWheel = (e: React.WheelEvent) => {
    const now = Date.now();
    if (now - wheelLockRef.current < 240) return;
    const dominant = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(dominant) < 16) return;
    wheelLockRef.current = now;
    stepBy(dominant > 0 ? 1 : -1);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartXRef.current = e.clientX;
    didDragRef.current = false;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (dragStartXRef.current === null) return;
    const dx = e.clientX - dragStartXRef.current;
    dragStartXRef.current = null;
    if (Math.abs(dx) > 12) {
      didDragRef.current = true;
    }
    if (Math.abs(dx) > 48) {
      stepBy(dx < 0 ? 1 : -1);
    }
  };

  const getOffsetClass = (offset: number) => {
    if (offset === 0) return 'offset-0';
    if (offset === -1) return 'offset-m1';
    if (offset === 1) return 'offset-p1';
    if (offset === -2) return 'offset-m2';
    if (offset === 2) return 'offset-p2';
    return offset < 0 ? 'offset-far-left' : 'offset-far-right';
  };

  return (
    <main className="ex-canvas">
      <ExploreHeader
        mode="coverflow"
        onToggleMode={() => setScreen('explore-grid')}
        onOpenSaved={onOpenSaved}
      />

      <section
        className="cf-stage-wrap"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => { dragStartXRef.current = null; }}
      >
        <div className="cf-stage">
          {!cards.length && <EmptyCategory />}
          {cards.map((card, idx) => {
            // Only mount the visible fan plus one card of headroom on either side.
            let offset = idx - activeIdx;
            if (cards.length >= 5 && Math.abs(offset) > cards.length / 2) offset -= Math.sign(offset) * cards.length;
            if (Math.abs(offset) > 3) return null;
            const isCenter = offset === 0;
            const status = activeTrip.selections[card.id] ?? 'neutral';

            return (
              <article
                key={card.id}
                className={`cf-item ${getOffsetClass(offset)} ${
                  status === 'disliked' ? 'disliked' : ''
                }`}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('button')) return;
                  if (didDragRef.current) {
                    didDragRef.current = false;
                    return;
                  }
                  if (!isCenter) {
                    setActiveCardIndex(cat, idx);
                  } else {
                    openDetail(card.id);
                  }
                }}
              >
                <CardPhoto src={card.photo} alt={t(card.title ?? "")} position={card.photoPosition}
                  priority={isCenter}
                  fallback={
                    <div className="cf-text-fallback">
                      <span className="cf-fb-area">{t(card.area ?? "")}</span>
                      {!isCenter && <h2 className="cf-fb-title">{t(card.title ?? "")}</h2>}
                      <p className="cf-fb-desc">{t((card.shortDesc === card.subtitle ? card.story : card.shortDesc) ?? '')}</p>
                      <span className="cf-fb-note">{t(card.availabilityNote ?? "")}</span>
                    </div>
                  }
                />
                {!isCenter && <span className="cf-neighbor-name">{t(card.title ?? "")}</span>}
                <div className="cf-scrim" />

                {isCenter && status === 'liked' && (
                  <span className="cf-liked-heart" aria-label={t('已喜欢')} title={t('已喜欢')}>
                    <HeartIcon size={17} filled />
                  </span>
                )}

                {isCenter && status === 'disliked' && (
                  <span className="cf-state-pill disliked">{t('已排除')}</span>
                )}

                {isCenter && (
                  <div className="cf-overlay">
                    <button
                      type="button"
                      className={`cf-act-btn pass ${status === 'disliked' ? 'selected' : ''}`}
                      title={t('不喜欢')}
                      aria-label={t('不喜欢 {title}', { title: t(card.title) })}
                      onClick={(e) => {
                        e.stopPropagation();
                        setCardSelection(
                          card.id,
                          status === 'disliked' ? 'neutral' : 'disliked',
                          status !== 'disliked'
                        );
                      }}
                    >
                      <CloseIcon size={19} />
                    </button>

                    <div className="cf-meta">
                      <span className="cf-area">{t(card.area ?? "")}</span>
                      <div className="cf-title-row">
                        <h1 className="cf-title">{t(card.title ?? "")}</h1>
                      </div>

                      <p className="cf-sub">{t(card.subtitle ?? "")}</p>

                      <div className="cf-icons-meta">
                        <span className="cf-im">
                          <ClockIcon size={13} />
                          <span>{t(card.durationLabel ?? "")}</span>
                        </span>
                        <span className="cf-im cf-price" title={card.distanceLabel ? t('距城市中心直线距离') : t(card.priceLabel)}>{t(card.distanceLabel ?? card.priceLabel)}</span>
                        {card.bookingBadge && (
                          <span className="cf-im">
                            <CalendarIcon size={13} />
                            <span>{t(card.bookingBadge ?? "")}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`cf-act-btn like ${status === 'liked' ? 'selected' : ''}`}
                      title={status === 'liked' ? t('取消喜欢') : t('喜欢')}
                      aria-label={status === 'liked' ? t('取消喜欢 {title}', { title: t(card.title) }) : t('喜欢 {title}', { title: t(card.title) })}
                      onClick={(e) => {
                        e.stopPropagation();
                        setCardSelection(
                          card.id,
                          status === 'liked' ? 'neutral' : 'liked',
                          status !== 'liked'
                        );
                      }}
                    >
                      <HeartIcon size={19} filled />
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <ExploreFooter mode="coverflow" />
    </main>
  );
};
