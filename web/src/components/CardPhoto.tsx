import { useI18n } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import './CardPhoto.css';

const LOCAL_PHOTOS = new Set([
  'big-sur', 'dolomites', 'evening-garden', 'indigo-dye', 'kyoto-hero',
  'morning-market', 'moss-garden', 'pottery', 'tea-ceremony', 'utah', 'wagashi', 'woodblock',
]);

export function cardPhotoUrl(src: string, thumbnail = false): string {
  const catalog = src.match(/^\/photos\/(?:kyoto|cities)\/([a-z0-9-]+)\.webp$/);
  if (thumbnail && catalog) return `/photos/optimized/${catalog[1]}-sm.webp`;
  const match = src.match(/^\/photos\/([a-z-]+)\.jpg(?:\?.*)?$/);
  return match && LOCAL_PHOTOS.has(match[1])
    ? `/photos/optimized/${match[1]}${thumbnail ? '-sm' : ''}.webp`
    : src;
}

/** Warm only the first visible cards. Browsing never waits for the full catalog. */
export function preloadCardPhotos(sources: Array<string | null | undefined>): () => void {
  const images = [...new Set(sources.filter((src): src is string => Boolean(src)))].slice(0, 3)
    .map((src) => {
      const image = new Image();
      image.decoding = 'async';
      image.src = cardPhotoUrl(src);
      return image;
    });
  return () => images.forEach((image) => { image.onload = null; image.onerror = null; });
}

interface CardPhotoProps {
  src: string | null;
  alt: string;
  position?: string;
  priority?: boolean;
  thumbnail?: boolean;
  fallback?: React.ReactNode;
}

function PhotoAttempt({ src, alt, position, priority = false, thumbnail = false, fallback }: CardPhotoProps) {
  const { t } = useI18n();
  const optimized = src ? cardPhotoUrl(src, thumbnail) : null;
  const [url, setUrl] = useState(optimized);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>(src ? 'loading' : 'failed');
  const [attempt, setAttempt] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(priority);

  useEffect(() => {
    if (!url || state !== 'loading') return;
    if (priority || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '400px' });
    if (host.current) observer.observe(host.current);
    return () => observer.disconnect();
  }, [priority, state, url]);

  useEffect(() => {
    if (!url || !visible || state !== 'loading') return;
    const timeout = window.setTimeout(() => {
      if (src && url !== src) setUrl(src);
      else setState('failed');
    }, 8000);
    return () => window.clearTimeout(timeout);
  }, [url, src, state, attempt, visible]);

  const fail = () => {
    if (src && url !== src) setUrl(src);
    else setState('failed');
  };

  return (
    <div ref={host} className={`card-photo card-photo-${state}${thumbnail ? ' card-photo-thumbnail' : ''}`} aria-busy={state === 'loading'}>
      {state !== 'ready' && (
        <div className="card-photo-fallback">
          {fallback ?? <div className="card-photo-caption"><span>{alt}</span><small>{state === 'loading' ? t('照片加载中') : t('暂无实景照片')}</small></div>}
          {src && state === 'failed' && (
            <button type="button" className="card-photo-retry" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => {
              event.stopPropagation();
              setAttempt((value) => value + 1);
              setUrl(optimized);
              setState('loading');
            }}>{t('重试照片')}</button>
          )}
        </div>
      )}
      {url && state !== 'failed' && <img
        referrerPolicy="no-referrer"
        key={`${url}-${attempt}`}
        className={state === 'ready' ? 'card-photo-ready' : 'card-photo-pending'}
        src={url}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        style={{ objectPosition: position ?? 'center center' }}
        onLoad={(event) => {
          if (event.currentTarget.naturalWidth > 0) setState('ready');
          else fail();
        }}
        onError={fail}
      />}
    </div>
  );
}

export const CardPhoto: React.FC<CardPhotoProps> = (props) => (
  <PhotoAttempt key={`${props.src ?? ''}-${Boolean(props.thumbnail)}`} {...props} />
);
