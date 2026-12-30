import { useI18n } from '../i18n';
import { exploreCatalog } from '../data/mockTrips';
import React, { useEffect, useMemo, useState } from 'react';
import { ClockIcon, MenuIcon } from '../components/Icons';
import { preloadCardPhotos } from '../components/CardPhoto';
import { useApp } from '../store/useAppStore';
import { computeFullWidthWatermarkSize } from '../utils/watermark';
import './AiWaitingScreen.css';

export const AiWaitingScreen: React.FC = () => {
  const { t, days, guests, city } = useI18n();
  const { activeTrip, pendingCondition, settings, exploreJob, searchingPlaces, placeError, submitNewTrip, setScreen, setMenuOpen, showToast } = useApp();

  const condition = pendingCondition ?? activeTrip.condition;
  const cityShort = condition.destination.split(/[，,·]/)[0].trim() || '京都';
  const rawWatermark = (condition.destinationEn || cityShort)
    .replace(/\s+/g, '')
    .toUpperCase();
  const letters = useMemo(() => Array.from(rawWatermark || 'KYOTO'), [rawWatermark]);

  // -1 = initial, 0..letters.length-1 = actively illuminating each letter, letters.length = exhaling to watermark
  const [activeIdx, setActiveIdx] = useState(0);
  const [exhaling, setExhaling] = useState(false);
  const [animReady, setAnimReady] = useState(false);

  useEffect(() => {
    if (settings.reducedMotion) {
      setAnimReady(true);
      return;
    }

    const timers: number[] = [];
    // Total letter-by-letter illumination spans ~1.85s regardless of word length
    const stepMs = Math.max(190, Math.min(360, Math.round(1750 / Math.max(1, letters.length))));

    letters.forEach((_, idx) => {
      if (idx === 0) return;
      timers.push(
        window.setTimeout(() => {
          setActiveIdx(idx);
        }, idx * stepMs)
      );
    });

    const exhaleAt = letters.length * stepMs + 140;
    timers.push(
      window.setTimeout(() => {
        setExhaling(true);
      }, exhaleAt)
    );

    timers.push(
      window.setTimeout(() => {
        setAnimReady(true);
      }, exhaleAt + 380)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [letters, settings.reducedMotion]);

  useEffect(() => {
    if (!animReady) return;
    if (exploreJob.phase !== 'ready' || searchingPlaces) return;
    setScreen(settings.reducedMotion ? 'explore-coverflow' : 'entrance-stack');
  }, [animReady, exploreJob.phase, searchingPlaces, setScreen, settings.reducedMotion]);

  useEffect(() => {
    if (exploreJob.phase !== 'ready') return;
    const cards = exploreCatalog.visible(activeTrip, activeTrip.activeCategory);
    const index = Math.max(0, activeTrip.activeCardIndexByCategory[activeTrip.activeCategory] ?? 0);
    return preloadCardPhotos(cards.slice(index, index + 3).map((card) => card.photo));
  }, [activeTrip.cards, activeTrip.activeCategory, activeTrip.activeCardIndexByCategory, exploreJob.phase]);

  const whisper = exploreJob.phase === 'error'
    ? exploreJob.errorMessage ?? t('获取候选失败，请返回重试')
    : exploreJob.stageMessage ?? (exploreJob.phase === 'ready' ? t('首批候选已就绪') : t('正在准备候选'));
  const canEnter = exploreJob.phase === 'ready';

  const fontSize = computeFullWidthWatermarkSize(letters.length);

  return (
    <main className="aw-canvas">
      <header className="aw-top">
        <button
          type="button"
          className="circle-btn frosted"
          onClick={() => setMenuOpen(true)}
          title={t('我的旅行与设置')}
          aria-label={t('打开全局菜单')}
        >
          <MenuIcon size={15} />
        </button>
        <span />
      </header>

      <section
        className="aw-center"
        onClick={() => {
          if (canEnter) setScreen(settings.reducedMotion ? 'explore-coverflow' : 'entrance-stack');
        }}
        title={canEnter ? t('点击立即进入') : undefined}
        style={{ cursor: canEnter ? 'pointer' : 'default' }}
      >
        <div className={`aw-mist-aura ${exhaling ? 'exhaling' : ''}`} />

        <div
          className={`aw-kinetic-word ${exhaling ? 'exhaling' : ''}`}
          style={{ fontSize }}
          aria-label={rawWatermark}
        >
          {letters.map((ch, idx) => {
            const stateClass =
              idx < activeIdx ? 'done' : idx === activeIdx ? 'active' : '';
            return (
              <span key={`${ch}-${idx}`} className={`aw-letter ${stateClass}`}>
                {ch}
              </span>
            );
          })}
        </div>

        <div className={`aw-sub-caption ${exhaling ? 'exhaling' : ''}`}>
          <span className="aw-sub-city">{city(cityShort)}</span>
          <span className="aw-sub-sep" />
          <span>
            {days(condition.days)} · {guests(condition.guests)}
          </span>
        </div>
      </section>

      <footer className="aw-bottom">
        <div className="aw-spacer" />

        <div className="aw-status" role={exploreJob.phase === 'error' ? 'alert' : 'status'}>
          <span className="aw-whisper">{searchingPlaces ? t('正在查找{city}的当地地点', { city: city(cityShort) }) : t(placeError ?? whisper)}</span>
          {exploreJob.phase === 'error' && <button type="button" className="aw-later-pill"
            onClick={() => pendingCondition ? submitNewTrip(pendingCondition) : setScreen('new-trip')}>{t('重新加载')}</button>}
          {canEnter && <button type="button" className="aw-later-pill" onClick={() => setScreen('explore-coverflow')}>{searchingPlaces ? t('先看旅行灵感') : t('开始挑选')}</button>}
        </div>

        <div className="aw-later-wrap">
          <button
            type="button"
            className="aw-later-pill"
            onClick={() => {
              showToast(t('可从旅行列表切换，当前请求仍会继续'));
              setMenuOpen(true);
            }}
          >
            <ClockIcon size={13} />
            <span>{t('稍后回来')}</span>
          </button>
        </div>
      </footer>
    </main>
  );
};
