import { useI18n } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { CardPhoto } from './CardPhoto';
import './BatchOrbitOverlay.css';

interface BatchOrbitOverlayProps {
  open: boolean;
  categoryLabel: string;
  photos: string[];
  onComplete: () => void;
}

export const BatchOrbitOverlay: React.FC<BatchOrbitOverlayProps> = ({
  open,
  categoryLabel,
  photos,
  onComplete,
}) => {
  const { t } = useI18n();
  const [phase, setPhase] = useState<'idle' | 'orbiting' | 'converge' | 'exiting'>('idle');
  // Freeze the available orbiting photos when the animation opens so they never flicker mid-spin
  const [ringPhotos, setRingPhotos] = useState<string[]>([]);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!open) {
      setPhase('idle');
      return;
    }

    setRingPhotos([...new Set(photos.filter(Boolean))].slice(0, 8));

    const raf = window.requestAnimationFrame(() => {
      setPhase('orbiting');
    });

    const tConverge = window.setTimeout(() => {
      setPhase('converge');
    }, 980);

    const tExit = window.setTimeout(() => {
      setPhase('exiting');
    }, 1300);

    const tDone = window.setTimeout(() => {
      onCompleteRef.current();
    }, 1560);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(tConverge);
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
    };
  }, [open]);

  if (!open) return null;

  const radius = phase === 'orbiting' ? 304 : phase === 'converge' ? 92 : 42;

  return (
    <div
      className={`bo-overlay ${phase === 'exiting' ? 'exiting' : ''}`}
      aria-live="polite"
      aria-label={t('正在为{category}添加候选', { category: t(categoryLabel) })}
    >
      <div className="editorial-grain" />
      <div
        className={`bo-guide-circle ${
          phase === 'converge' || phase === 'exiting' ? 'converge' : ''
        }`}
      />

      <div
        className={`bo-ring ${
          phase === 'orbiting'
            ? 'orbiting'
            : phase === 'converge' || phase === 'exiting'
            ? 'converge'
            : ''
        }`}
      >
        {ringPhotos.map((src, idx) => {
          const deg = idx * (360 / Math.max(1, ringPhotos.length));
          const cardTransform = `rotate(${deg}deg) translateY(-${radius}px) rotate(${
            phase === 'orbiting' ? 6 : 0
          }deg) scale(${phase === 'orbiting' ? 1 : phase === 'converge' ? 0.65 : 0.45})`;

          return (
            <div
              key={`${idx}-${src}`}
              className={`bo-card ${phase === 'orbiting' ? 'visible' : ''} ${
                phase === 'converge' || phase === 'exiting' ? 'converge' : ''
              }`}
              style={{
                transform: cardTransform,
                transitionDelay: phase === 'orbiting' ? `${idx * 26}ms` : '0ms',
              }}
            >
              <CardPhoto src={src} alt={t(categoryLabel)} thumbnail priority />
            </div>
          );
        })}
      </div>

      <div
        className={`bo-center-label ${
          phase === 'converge' || phase === 'exiting' ? 'converge' : ''
        }`}
      >
        <div className="bo-cat-title">{t(categoryLabel)}</div>
        <div className="bo-sub">{t('正在添加候选')}</div>
      </div>
    </div>
  );
};
