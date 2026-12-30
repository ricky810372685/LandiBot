import { useI18n } from '../i18n';
import { exploreCatalog } from '../data/mockTrips';
import React, { useEffect, useMemo, useState } from 'react';
import { MenuIcon, SkipNextIcon } from '../components/Icons';
import { CardPhoto } from '../components/CardPhoto';
import { useApp } from '../store/useAppStore';
import { computeFullWidthWatermarkSize } from '../utils/watermark';
import './EntranceStackScreen.css';

interface FlyingCardSpec {
  id: string;
  src: string | null;
  title: string;
  objectPosition: string;
  /** Off-screen launch origin (alternating natural directions with 3D tilt, pure GPU scale) */
  startTransform: string;
  /** Settled hand-tossed resting coordinates on the gallery pile */
  restX: number;
  restY: number;
  restRotate: number;
  /** Target slot when fanning seamlessly into the 3D Coverflow */
  fanRole: 'fan-center' | 'fan-p1' | 'fan-p2' | 'fan-fade';
}

const BASE_FLYING_SLOTS: Array<Omit<FlyingCardSpec, 'src' | 'objectPosition' | 'title'>> = [
  {
    id: 'fc-1',
    startTransform: 'translate3d(-760px, -290px, 240px) rotateZ(-26deg) rotateY(24deg) scale(0.84)',
    restX: -48,
    restY: 22,
    restRotate: -9.5,
    fanRole: 'fan-fade',
  },
  {
    id: 'fc-2',
    startTransform: 'translate3d(780px, -240px, 240px) rotateZ(24deg) rotateY(-24deg) scale(0.84)',
    restX: 44,
    restY: 18,
    restRotate: 8.2,
    fanRole: 'fan-fade',
  },
  {
    id: 'fc-3',
    startTransform: 'translate3d(-720px, 360px, 250px) rotateZ(-20deg) rotateX(18deg) scale(0.86)',
    restX: -32,
    restY: 12,
    restRotate: -6.2,
    fanRole: 'fan-fade',
  },
  {
    id: 'fc-4',
    startTransform: 'translate3d(740px, 340px, 260px) rotateZ(21deg) rotateX(-16deg) scale(0.86)',
    restX: 30,
    restY: 8,
    restRotate: 5.5,
    fanRole: 'fan-fade',
  },
  {
    id: 'fc-5',
    startTransform: 'translate3d(-760px, 60px, 260px) rotateZ(-17deg) rotateY(22deg) scale(0.86)',
    restX: -20,
    restY: 4,
    restRotate: -4.1,
    fanRole: 'fan-fade',
  },
  {
    id: 'fc-p2',
    startTransform: 'translate3d(760px, 90px, 270px) rotateZ(18deg) rotateY(-22deg) scale(0.88)',
    restX: 18,
    restY: 0,
    restRotate: 3.4,
    fanRole: 'fan-p2',
  },
  {
    id: 'fc-p1',
    startTransform: 'translate3d(-440px, 520px, 280px) rotateZ(-13deg) rotateX(20deg) scale(0.88)',
    restX: -9,
    restY: -4,
    restRotate: -2.0,
    fanRole: 'fan-p1',
  },
  {
    id: 'fc-center',
    startTransform: 'translate3d(520px, 420px, 300px) rotateZ(14deg) rotateY(-14deg) scale(0.9)',
    restX: 2,
    restY: -7,
    restRotate: 1.1,
    fanRole: 'fan-center',
  },
];

export const EntranceStackScreen: React.FC = () => {
  const { t, city } = useI18n();
  const { activeTrip, settings, setScreen, setMenuOpen } = useApp();
  const [landedCount, setLandedCount] = useState(0);
  const [fanningOut, setFanningOut] = useState(false);
  const [handingOff, setHandingOff] = useState(false);

  // Pull the exact top 3 active-category Coverflow photos & objectPositions so the handoff is 0px-delta identical!
  const flyingCards: FlyingCardSpec[] = useMemo(() => {
    const cat = activeTrip.activeCategory;
    const catCards = exploreCatalog.visible(activeTrip, cat);
    const activeIdx = Math.min(
      activeTrip.activeCardIndexByCategory[cat] ?? 0,
      Math.max(0, catCards.length - 1)
    );
    const nextCards = catCards.slice(activeIdx, activeIdx + 8);
    return BASE_FLYING_SLOTS.flatMap((slot, idx) => {
      const cardIndex = slot.fanRole === 'fan-center' ? 0
        : slot.fanRole === 'fan-p1' ? 1
        : slot.fanRole === 'fan-p2' ? 2 : idx + 3;
      const card = nextCards[cardIndex];
      return card ? [{
        ...slot,
        src: card.photo,
        title: card.title,
        objectPosition: card.photoPosition ?? 'center center',
      }] : [];
    });
  }, [activeTrip.activeCardIndexByCategory, activeTrip.activeCategory, activeTrip.cards]);

  const cityShort = activeTrip.condition.destination.split(/[，,·]/)[0].trim() || '京都';
  const cityWatermark = (activeTrip.condition.destinationEn || cityShort)
    .replace(/\s+/g, '')
    .toUpperCase();
  const watermarkLetters = useMemo(() => Array.from(cityWatermark || 'KYOTO'), [cityWatermark]);
  const watermarkSize = computeFullWidthWatermarkSize(watermarkLetters.length);
  const total = flyingCards.length;
  const available = exploreCatalog.visible(activeTrip, activeTrip.activeCategory).length;

  useEffect(() => {
    if (settings.reducedMotion) {
      setScreen('explore-coverflow');
      return;
    }

    const timers: number[] = [];

    // Fly cards in one by one with organic accelerating-then-poised rhythm
    const delays = [80, 320, 560, 790, 1020, 1250, 1490, 1740];
    delays.slice(0, total).forEach((ms, i) => {
      timers.push(
        window.setTimeout(() => {
          setLandedCount(i + 1);
        }, ms)
      );
    });

    // Fan the top 3 cards on pure GPU transforms into pixel-exact Coverflow slots
    timers.push(
      window.setTimeout(() => {
        setFanningOut(true);
      }, 2360)
    );

    // Once cards settle into exact Coverflow coordinates, dissolve overlay smoothly over pre-mounted Coverflow
    timers.push(
      window.setTimeout(() => {
        setHandingOff(true);
      }, 2980)
    );

    // Unmount invisible overlay cleanly after dissolve finishes
    timers.push(
      window.setTimeout(() => {
        setScreen('explore-coverflow');
      }, 3280)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [settings.reducedMotion, setScreen, total]);

  const handleSkip = () => {
    setHandingOff(true);
    window.setTimeout(() => setScreen('explore-coverflow'), 180);
  };

  return (
    <main className={`es-canvas ${handingOff ? 'handing-off' : ''}`}>
      <header className={`es-top ${fanningOut ? 'fade-out' : ''}`}>
        <button
          type="button"
          className="circle-btn frosted"
          onClick={() => setMenuOpen(true)}
          title={t('我的旅行与设置')}
          aria-label={t('打开全局菜单')}
        >
          <MenuIcon size={15} />
        </button>

        <div className="es-top-right">
          <button
            type="button"
            className="circle-btn frosted"
            onClick={handleSkip}
            title={t('跳过动画')}
            aria-label={t('跳过动画')}
          >
            <SkipNextIcon size={15} />
          </button>
        </div>
      </header>

      <section className="es-center">
        <div
          className={`es-bg-city ${fanningOut ? 'fade-out' : ''}`}
          style={{ fontSize: watermarkSize }}
          aria-hidden="true"
        >
          {watermarkLetters.map((ch, idx) => (
            <span key={idx}>{ch}</span>
          ))}
        </div>

        <div
          className="es-scene"
          onClick={handleSkip}
          title={t('点击直接开始挑选')}
        >
          {flyingCards.map((card, idx) => {
            const hasLanded = idx < landedCount;
            // Base scale 0.705 turns native 448x576 into ~316x406 with pure GPU transform (0 layout reflow!)
            const depthUnderTop = Math.max(0, landedCount - 1 - idx);
            const settledScale = Math.max(0.62, 0.705 - depthUnderTop * 0.013);
            const settledY = card.restY + depthUnderTop * 2.5;
            const settledZ = -depthUnderTop * 16;
            const brightness = Math.max(0.88, 1 - depthUnderTop * 0.02);

            const inlineStyle: React.CSSProperties = hasLanded
              ? {
                  transform: `translate3d(${card.restX}px, ${settledY}px, ${settledZ}px) rotateZ(${card.restRotate}deg) scale(${settledScale})`,
                  opacity: 1,
                  filter: `brightness(${brightness})`,
                  zIndex: idx + 1,
                }
              : {
                  transform: card.startTransform,
                  opacity: 0,
                  filter: 'brightness(1.04)',
                  zIndex: idx + 20,
                  pointerEvents: 'none',
                };

            return (
              <div
                key={card.id}
                className={`es-card ${fanningOut ? card.fanRole : ''}`}
                style={inlineStyle}
              >
                <CardPhoto src={card.src} alt={t(card.title ?? "")} position={card.objectPosition} priority={card.fanRole !== 'fan-fade'} thumbnail={card.fanRole === 'fan-fade'} />
              </div>
            );
          })}
        </div>
      </section>

      <footer className={`es-bottom ${fanningOut ? 'fade-out' : ''}`}>
        <div className="es-city-label">{city(cityShort)}</div>
        <span className="es-count">{total > 0 ? t('{count} 项候选 · 随时开始挑选', { count: available }) : t('当前分类暂无候选 · 可切换分类')}</span>
      </footer>
    </main>
  );
};
