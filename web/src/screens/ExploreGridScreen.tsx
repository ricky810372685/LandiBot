import { useI18n } from '../i18n';
import React, { useLayoutEffect, useRef } from 'react';
import { CardPhoto } from '../components/CardPhoto';
import { EmptyCategory, ExploreFooter } from '../components/ExploreFooter';
import { ExploreHeader } from '../components/ExploreHeader';
import {
  CalendarIcon,
  CloseIcon,
  ExpandIcon,
  HeartIcon,
  UndoIcon,
} from '../components/Icons';
import { exploreCatalog } from '../data/mockTrips';
import { useApp } from '../store/useAppStore';
import './ExploreGridScreen.css';

interface ExploreGridScreenProps {
  onOpenSaved: () => void;
}

export const ExploreGridScreen: React.FC<ExploreGridScreenProps> = ({ onOpenSaved }) => {
  const { t } = useI18n();
  const {
    activeTrip,
    setScreen,
    setActiveCardIndex,
    setCardSelection,
    openDetail,
  } = useApp();

  const cat = activeTrip.activeCategory;
  const cards = exploreCatalog.visible(activeTrip, cat);
  const grid = useRef<HTMLDivElement>(null);
  const index = activeTrip.activeCardIndexByCategory[cat] ?? 0;
  const lastGroup = useRef('');
  useLayoutEffect(() => {
    const group = [activeTrip.id, cat, cards.length].join('/');
    if (group === lastGroup.current) return;
    lastGroup.current = group;
    const item = grid.current?.children[index];
    item?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTrip.id, cat, index, cards.length]);

  return (
    <main className="gr-canvas">
      <ExploreHeader
        mode="grid"
        onToggleMode={() => setScreen('explore-coverflow')}
        onOpenSaved={onOpenSaved}
      />

      <section className="gr-grid-scroll" key={activeTrip.id + cat}>
        {!cards.length && <EmptyCategory />}
        <div className="gr-grid" ref={grid}>
          {cards.map((card, idx) => {
            const status = activeTrip.selections[card.id] ?? 'neutral';
            const isLiked = status === 'liked';
            const isExcluded = status === 'disliked';

            return (
              <article
                key={card.id}
                tabIndex={0}
                className={`gr-card ${isLiked ? 'liked' : ''} ${isExcluded ? 'excluded' : ''}`}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (isExcluded) {
                      setCardSelection(card.id, 'neutral', false);
                    } else {
                      setCardSelection(card.id, isLiked ? 'neutral' : 'liked', false);
                    }
                  }
                }}
                onClick={() => {
                  if (isExcluded) {
                    setCardSelection(card.id, 'neutral', false);
                  } else {
                    setCardSelection(card.id, isLiked ? 'neutral' : 'liked', false);
                  }
                }}
              >
                <CardPhoto src={card.photo} alt={t(card.title ?? "")} position={card.photoPosition}
                  priority={idx < 4} thumbnail
                  fallback={
                    <div className="gr-fallback">
                      <p>{t((card.shortDesc === card.subtitle ? card.story : card.shortDesc) ?? '')}</p>
                    </div>
                  }
                />
                <div className="gr-scrim" />

                {isLiked && (
                  <span className="gr-liked-heart" aria-label={t('已喜欢')} title={t('已喜欢')}>
                    <HeartIcon size={17} filled />
                  </span>
                )}

                {!isExcluded && (
                  <div className="gr-tools">
                    <button
                      type="button"
                      className="gr-t-btn"
                      title={t('查看详情')}
                      aria-label={t('查看 {title} 详情', { title: t(card.title) })}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveCardIndex(cat, idx);
                        openDetail(card.id);
                      }}
                    >
                      <ExpandIcon size={14} />
                    </button>
                    <button
                      type="button"
                      className="gr-t-btn"
                      title={t('不喜欢')}
                      aria-label={t('排除 {title}', { title: t(card.title) })}
                      onClick={(e) => {
                        e.stopPropagation();
                        setCardSelection(card.id, 'disliked', false);
                      }}
                    >
                      <CloseIcon size={14} />
                    </button>
                  </div>
                )}

                {isExcluded && (
                  <button
                    type="button"
                    className="gr-excl-undo"
                    title={t('撤销排除')}
                    aria-label={t('撤销排除 {title}', { title: t(card.title) })}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCardSelection(card.id, 'neutral', false);
                    }}
                  >
                    <UndoIcon size={16} />
                  </button>
                )}

                <div className="gr-bottom">
                  <span className="gr-area">{t(card.area ?? "")}</span>
                  <span className="gr-name">{t(card.title ?? "")}</span>
                  <span className="gr-subtitle">{t(card.subtitle ?? "")}</span>
                  <span className="gr-comparison">{t(card.durationLabel ?? "")} · {t(card.distanceLabel ?? card.priceLabel)}</span>
                  {card.bookingBadge && (
                    <span className="gr-meta-icon">
                      <CalendarIcon size={12} />
                      <span>{t(card.bookingBadge ?? "")}</span>
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <ExploreFooter mode="grid" />
    </main>
  );
};
