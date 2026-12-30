import { useI18n } from '../i18n';
import React, { useEffect } from 'react';
import { useApp } from '../store/useAppStore';
import { photoCredits } from '../data/photoCredits';
import {
  CalendarIcon,
  ClockIcon,
  CloseIcon,
  HeartIcon,
  PinIcon,
  SparkleIcon,
  VerifiedIcon,
  YenIcon,
} from './Icons';
import { CardPhoto } from './CardPhoto';
import './CardDetailModal.css';

export const CardDetailModal: React.FC = () => {
  const { t, dateLabel } = useI18n();
  const { activeTrip, screen, detailCardId, openDetail, setCardSelection } = useApp();

  useEffect(() => {
    if (!detailCardId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openDetail(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailCardId, openDetail]);

  if (!detailCardId) return null;

  const card = activeTrip.cards.find((c) => c.id === detailCardId);
  if (!card) return null;

  const status = activeTrip.selections[card.id] ?? 'neutral';
  const showTriageActions = screen === 'explore-coverflow' || screen === 'explore-grid';
  const credit = card.photoCredit ?? (card.photo === `/photos/kyoto/${card.id}.webp` || card.photo === `/photos/cities/${card.id}.webp`
    ? photoCredits[card.id] : undefined);
  const photoLabel = card.photoCredit ? t('摄影') : card.id === 'idea-stay-apartment' ? t('厨房布局示意图')
    : card.category === 'stays' ? t('街区参考图')
    : card.category === 'events' ? t('活动场地')
    : card.kind === 'experience' ? t('主题参考图') : t('摄影');

  return (
    <div
      className="cd-backdrop"
      onClick={() => openDetail(null)}
      role="dialog"
      aria-modal="true"
      aria-label={t(card.title ?? "")}
    >
      <article className="cd-card" onClick={(e) => e.stopPropagation()}>
        {/* Left: Pure Single Full-Bleed Photograph (or clean text fallback) */}
        <div className="cd-photo-pane">
          <CardPhoto
            src={card.photo}
            alt={t(card.title ?? "")}
            position={card.photoPosition}
            priority
            fallback={
              <div className="cd-photo-fallback">
                <span className="cd-fb-top">{t(card.area ?? "")}</span>
                <div className="cd-fb-center">
                  <h2>{t(card.title ?? "")}</h2>
                  <p>{t(card.shortDesc ?? "")}</p>
                </div>
                <span className="cd-fb-foot">{t(card.availabilityNote ?? "")}</span>
              </div>
            }
          />
        </div>

        {/* Right: Place Introduction + Structured Details + Symmetrical Dislike (left) & Like (right) */}
        <div className="cd-detail-pane">
          <div className="cd-scroll-body">
            <div className="cd-head">
              <div>
                <h1 className="cd-title">{t(card.title ?? "")}</h1>
                <p className="cd-sub">{t(card.subtitle ?? "")}</p>
              </div>
              <button
                type="button"
                className="cd-close"
                onClick={() => openDetail(null)}
                title={t('关闭 (Esc)')}
                aria-label={t('关闭详情')}
              >
                <CloseIcon size={15} />
              </button>
            </div>

            {card.kind === 'experience' && (
              <div className="cd-exp-tag">
                <SparkleIcon size={13} />
                <span>{t('体验卡 · {hint}', { hint: t(card.branchOrShopHint ?? '规划时匹配具体店铺') })}</span>
              </div>
            )}

            <p className="cd-story">{t(card.story ?? card.shortDesc)}</p>

            {credit && <p className="cd-photo-credit">
              {photoLabel} <a href={credit.source} target="_blank" rel="noreferrer">{credit.author}</a>
              {' · '}<a href={credit.licenseUrl} target="_blank" rel="noreferrer">{credit.license}</a>
              {!card.photoCredit && t(' · 已缩放转码')}
            </p>}

            <div className="cd-divider" />

            <div className="cd-specs">
              <div className="cd-row">
                <span className="cd-k">
                  <PinIcon size={14} />
                  <span>{t('区域')}</span>
                </span>
                <span className="cd-v">{t(card.area ?? "")}</span>
              </div>
              <div className="cd-row">
                <span className="cd-k">
                  <ClockIcon size={14} />
                  <span>{t('时长')}</span>
                </span>
                <span className="cd-v">{t(card.durationLabel ?? "")}</span>
              </div>
              <div className="cd-row">
                <span className="cd-k">
                  <CalendarIcon size={14} />
                  <span>{t('场次')}</span>
                </span>
                <span className="cd-v">{t(card.scheduleLabel ?? "")}</span>
              </div>
              <div className="cd-row">
                <span className="cd-k">
                  <YenIcon size={14} />
                  <span>{t('参考价')}</span>
                </span>
                <span className="cd-v">{t(card.priceLabel ?? "")}</span>
              </div>
              <div className="cd-row">
                <span className="cd-k">
                  <VerifiedIcon size={14} />
                  <span>{t('来源')}</span>
                </span>
                <span className="cd-v muted">
                  {card.sourceUrl?.startsWith('https://www.openstreetmap.org/')
                    ? <><a href={card.sourceUrl} target="_blank" rel="noreferrer">{t('查看 OpenStreetMap 地点')}</a>
                      {' · '}<a href="https://open-meteo.com/en/docs/geocoding-api" target="_blank" rel="noreferrer">Open-Meteo / GeoNames</a>
                      {t(' · 读取于 {date}', { date: dateLabel(card.verifiedAt) })}</>
                    : <>{t(card.sourceName ?? "")}{card.verifiedAt ? ` · ${dateLabel(card.verifiedAt)}` : ''}</>}
                </span>
              </div>
            </div>
          </div>

          {showTriageActions ? (
            <div className="cd-foot">
              <button
                type="button"
                className={`cd-btn-x ${status === 'disliked' ? 'selected' : ''}`}
                title={status === 'disliked' ? t('撤销不喜欢') : t('不喜欢')}
                aria-label={t('不喜欢')}
                onClick={() => {
                  setCardSelection(card.id, status === 'disliked' ? 'neutral' : 'disliked', false);
                  openDetail(null);
                }}
              >
                <CloseIcon size={19} />
              </button>

              <span className="cd-source-foot">{t(card.availabilityNote ?? "")}</span>

              <button
                type="button"
                className={`cd-btn-h ${status === 'liked' ? 'liked' : ''}`}
                title={status === 'liked' ? t('取消喜欢') : t('喜欢')}
                aria-label={t('喜欢')}
                onClick={() => {
                  setCardSelection(card.id, status === 'liked' ? 'neutral' : 'liked', false);
                  openDetail(null);
                }}
              >
                <HeartIcon size={19} filled />
              </button>
            </div>
          ) : card.availabilityNote ? (
            <div className="cd-foot" style={{ justifyContent: 'center' }}>
              <span className="cd-source-foot">{t(card.availabilityNote ?? "")}</span>
            </div>
          ) : null}
        </div>
      </article>
    </div>
  );
};
