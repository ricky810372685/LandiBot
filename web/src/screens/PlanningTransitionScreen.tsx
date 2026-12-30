import { useI18n } from '../i18n';
import React, { useEffect, useMemo, useState } from 'react';
import { ClockIcon, MenuIcon } from '../components/Icons';
import { useApp } from '../store/useAppStore';
import { computeFullWidthWatermarkSize } from '../utils/watermark';
import './PlanningTransitionScreen.css';

const WHISPERS = [
  '正在串联每日顺路动线',
  '正在校验交通与场次',
  '行程草案已编排完成',
];

export const PlanningTransitionScreen: React.FC = () => {
  const { t, city, days, dateLabel } = useI18n();
  const { activeTrip, settings, planJob, setScreen, setMenuOpen, showToast } = useApp();
  const [phase, setPhase] = useState(0);
  const [animDone, setAnimDone] = useState(false);

  const cityShort = activeTrip.condition.destination.split(/[，,·]/)[0].trim() || '京都';
  const cityWatermark = (activeTrip.condition.destinationEn || cityShort)
    .replace(/\s+/g, '')
    .toUpperCase();
  const watermarkLetters = useMemo(() => Array.from(cityWatermark || 'KYOTO'), [cityWatermark]);
  const watermarkSize = computeFullWidthWatermarkSize(watermarkLetters.length);
  const likedCount = Object.values(activeTrip.selections).filter((s) => s === 'liked').length;

  const hasUnresolvedConflict =
    Boolean(activeTrip.conflict) &&
    !activeTrip.conflict?.resolvedChoiceId &&
    (activeTrip.conflict?.kind !== undefined ||
      (activeTrip.selections['exp-pottery'] === 'liked' &&
        activeTrip.selections['exp-tea'] === 'liked'));

  const finishTransition = () => {
    if (planJob.phase === 'running' || planJob.phase === 'error') return;
    setScreen(hasUnresolvedConflict ? 'conflict' : 'itinerary');
  };

  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase(1), 820);
    const t2 = window.setTimeout(() => setPhase(2), 1750);
    const t3 = window.setTimeout(
      () => {
        setAnimDone(true);
      },
      settings.reducedMotion ? 850 : 2550
    );

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [settings.reducedMotion]);

  useEffect(() => {
    if (!animDone) return;
    if (planJob.phase === 'running' || planJob.phase === 'error') return;
    setScreen(hasUnresolvedConflict ? 'conflict' : 'itinerary');
  }, [animDone, hasUnresolvedConflict, planJob.phase, setScreen]);

  return (
    <main className="pt-canvas">
      <header className="pt-top">
        <div className="pt-top-left">
          <button
            type="button"
            className="circle-btn frosted"
            onClick={() => setMenuOpen(true)}
            title={t('我的旅行与设置')}
            aria-label={t('打开全局菜单')}
          >
            <MenuIcon size={15} />
          </button>
          <span className="pt-trip-label">
            {city(cityShort)}
            <span>
              {days(activeTrip.condition.days)} · {t('{count} 项收藏', { count: likedCount })}
            </span>
          </span>
        </div>
        <span />
      </header>

      <section className="pt-center">
        <div className="pt-map-canvas" onClick={finishTransition} title={t('点击立即查看')}>
          <div className="pt-city-ghost" style={{ fontSize: watermarkSize }} aria-hidden="true">
            {watermarkLetters.map((ch, idx) => (
              <span key={idx}>{ch}</span>
            ))}
          </div>

          <svg className="pt-route-svg" viewBox="0 0 1220 540" fill="none">
            <defs>
              <radialGradient id="ptPulseGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#161513" stopOpacity="0.16" />
                <stop offset="55%" stopColor="#161513" stopOpacity="0.05" />
                <stop offset="100%" stopColor="#161513" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="ptFadeGrid" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#161513" stopOpacity="0" />
                <stop offset="18%" stopColor="#161513" stopOpacity="0.045" />
                <stop offset="82%" stopColor="#161513" stopOpacity="0.045" />
                <stop offset="100%" stopColor="#161513" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Meridian architectural grid */}
            <g stroke="url(#ptFadeGrid)" strokeWidth="1">
              <line x1="60" y1="110" x2="1160" y2="110" />
              <line x1="60" y1="210" x2="1160" y2="210" />
              <line x1="60" y1="310" x2="1160" y2="310" />
              <line x1="60" y1="410" x2="1160" y2="410" />
            </g>

            {/* Organic river & contour curves */}
            <path d="M 140 480 C 260 390, 340 160, 480 80" stroke="rgba(22,21,19,0.05)" strokeWidth="1.2" />
            <path d="M 790 490 C 860 350, 910 200, 1020 70" stroke="rgba(22,21,19,0.045)" strokeWidth="1.2" />
            <circle cx="640" cy="272" r="195" stroke="rgba(22,21,19,0.045)" strokeWidth="1" strokeDasharray="2 8" />
            <circle cx="640" cy="272" r="295" stroke="rgba(22,21,19,0.032)" strokeWidth="1" />

            {/* Breathing halo around validating midpoint */}
            <circle cx="640" cy="272" r="92" fill="url(#ptPulseGlow)" className="pt-pulse-circle" />
            <circle cx="640" cy="272" r="46" stroke="rgba(22,21,19,0.16)" strokeWidth="1" />
            <circle cx="640" cy="272" r="24" stroke="rgba(22,21,19,0.28)" strokeWidth="1.2" />

            {/* Full dashed guide route */}
            <path
              d="M 135 318 C 220 318, 265 206, 368 206 C 470 206, 530 272, 640 272 C 725 272, 760 175, 865 186 C 960 196, 995 318, 1095 286"
              stroke="rgba(22,21,19,0.18)"
              strokeWidth="1.4"
              strokeDasharray="4 7"
              strokeLinecap="round"
            />

            {/* Animated sumi ink path drawing cleanly */}
            <path
              className="pt-ink-path"
              d="M 135 318 C 220 318, 265 206, 368 206 C 470 206, 530 272, 640 272 C 725 272, 760 175, 865 186 C 960 196, 995 318, 1095 286"
              stroke="#161513"
              strokeWidth="1.8"
              strokeLinecap="round"
            />

            {/* Alternative branch evaluation whisper */}
            <path
              d="M 520 248 C 562 320, 600 356, 676 364"
              stroke="rgba(22,21,19,0.16)"
              strokeWidth="1.1"
              strokeDasharray="3 5"
            />
            <circle cx="676" cy="364" r="3.5" fill="#FAF9F6" stroke="rgba(22,21,19,0.34)" strokeWidth="1.3" />

            {/* 5 pure geometric day nodes */}
            <circle cx="135" cy="318" r="10" fill="rgba(22,21,19,0.06)" />
            <circle cx="135" cy="318" r="4.5" fill="#161513" />

            <circle cx="368" cy="206" r="10" fill="rgba(22,21,19,0.06)" />
            <circle cx="368" cy="206" r="4.5" fill="#161513" />

            <circle cx="520" cy="248" r="3.2" fill="#161513" />

            <circle cx="640" cy="272" r="7.5" fill="#161513" />
            <circle cx="640" cy="272" r="2.5" fill="#FAF9F6" />

            <circle
              cx="865"
              cy="186"
              r="5"
              fill={phase >= 2 ? '#161513' : '#FAF9F6'}
              stroke="rgba(22,21,19,0.34)"
              strokeWidth="1.5"
            />
            <circle
              cx="1095"
              cy="286"
              r="5"
              fill={phase >= 2 ? '#161513' : '#FAF9F6'}
              stroke="rgba(22,21,19,0.28)"
              strokeWidth="1.5"
            />
          </svg>

          <div className="pt-node-label" style={{ left: '9.2%', top: 344 }}>
            <span className="pt-nl-date">{dateLabel('11月17日')}</span>
            <span className="pt-nl-name">{t('白川 · 池庭')}</span>
          </div>

          <div className="pt-node-label" style={{ left: '28.3%', top: 132 }}>
            <span className="pt-nl-date">{dateLabel('11月18日')}</span>
            <span className="pt-nl-name">{t('早市 · 版画')}</span>
          </div>

          <div
            className="pt-node-label active"
            style={{ left: '50%', top: 168, transform: 'translateX(-50%)', alignItems: 'center', textAlign: 'center' }}
          >
            <span className="pt-nl-date">{dateLabel('11月19日')}</span>
            <span className="pt-nl-name">{t('东山 · 祇园')}</span>
            <span className="pt-nl-time">{t('陶艺 · 清水寺')}</span>
          </div>

          <div className={`pt-node-label ${phase < 2 ? 'muted' : ''}`} style={{ left: '69.2%', top: 118 }}>
            <span className="pt-nl-date">{dateLabel('11月20日')}</span>
            <span className="pt-nl-name">{t('苔庭 · 和菓子')}</span>
          </div>

          <div className={`pt-node-label ${phase < 2 ? 'muted' : ''}`} style={{ left: '87.5%', top: 312 }}>
            <span className="pt-nl-date">{dateLabel('11月21日')}</span>
            <span className="pt-nl-name">{t('寺町 · 返程')}</span>
          </div>
        </div>
      </section>

      <footer className="pt-bottom">
        <div className="pt-spacer" />

        <span className="pt-whisper">
          {t(planJob.phase === 'error'
            ? planJob.errorMessage ?? '行程编排失败，请返回重试'
            : planJob.phase === 'running' && planJob.stageMessage
            ? planJob.stageMessage
            : WHISPERS[phase])}
        </span>

        <div className="pt-later-wrap">
          <button
            type="button"
            className="pt-later-pill"
            onClick={() => {
              showToast(t('后台继续排程，随时可从左上角返回'));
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
