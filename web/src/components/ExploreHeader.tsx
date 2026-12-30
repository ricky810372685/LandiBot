import { useI18n } from '../i18n';
import React from 'react';
import { CATEGORIES, exploreCatalog } from '../data/mockTrips';
import { currentDiscovery } from '../data/discovery';
import { isKyotoDestination } from '../data/exploreCatalog';
import { useApp } from '../store/useAppStore';
import { CoverflowIcon, GridIcon, HeartIcon, MenuIcon } from './Icons';

interface ExploreHeaderProps {
  mode: 'coverflow' | 'grid';
  onToggleMode: () => void;
  onOpenSaved?: () => void;
}

export const ExploreHeader: React.FC<ExploreHeaderProps> = ({
  mode,
  onToggleMode,
  onOpenSaved,
}) => {
  const { t, days, city } = useI18n();
  const { activeTrip, setActiveCategory, setMenuOpen, togglePlaces, placeError, searchingPlaces,
    photoStatus, retryPlacePhotos } = useApp();
  const discovery = currentDiscovery(activeTrip);
  const live = discovery?.mode === 'places';

  const cityShort = activeTrip.condition.destination.split(/[，,·]/)[0];
  const likedCount = Object.values(activeTrip.selections).filter((s) => s === 'liked').length;

  return (
    <>
    <header className="ex-top">
      <div className="ex-top-left">
        <button
          type="button"
          className="circle-btn"
          onClick={() => setMenuOpen(true)}
          title={t('我的旅行与设置')}
          aria-label={t('打开全局菜单')}
        >
          <MenuIcon size={15} />
        </button>
        <span className="ex-trip-name">
          {city(cityShort)}
          <span className="ex-trip-days">{days(activeTrip.condition.days)}</span>
        </span>
      </div>

      <nav className="ex-cats" aria-label={t('探索分类')}>
        {CATEGORIES.map((cat) => {
          const isActive = activeTrip.activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              className={`ex-cat-btn ${isActive ? 'active' : ''}`}
              aria-pressed={isActive}
              onClick={() => setActiveCategory(cat.id)}
            >
              {t(cat.label)}<span className="ex-cat-count">{exploreCatalog.visible(activeTrip, cat.id).length}</span>
            </button>
          );
        })}
      </nav>

      <div className="ex-top-right">
        <button
          type="button"
          className={`ex-saved-badge ${likedCount > 0 ? 'has-liked' : ''}`}
          onClick={onOpenSaved}
          title={likedCount > 0 ? t('已收藏 {count} 项', { count: likedCount }) : t('已选收藏')}
          aria-label={likedCount > 0 ? t('查看已收藏的 {count} 项', { count: likedCount }) : t('查看已选收藏')}
        >
          <span className="ex-saved-heart">
            <HeartIcon size={likedCount > 0 ? 14 : 15} filled={likedCount > 0} />
          </span>
          {likedCount > 0 && <span>{likedCount}</span>}
        </button>

        <button
          type="button"
          className="circle-btn"
          onClick={onToggleMode}
          title={mode === 'coverflow' ? t('网格视图') : t('沉浸视图')}
          aria-label={mode === 'coverflow' ? t('切换到网格视图') : t('切换到沉浸视图')}
        >
          {mode === 'coverflow' ? <GridIcon size={15} /> : <CoverflowIcon size={15} />}
        </button>
      </div>
    </header>
    <div className="ex-discovery">
      <div className="ex-decks">
        <button type="button" aria-pressed={live} disabled={searchingPlaces}
          onClick={() => { if (!live) togglePlaces(); }}>
          {searchingPlaces ? t('查找中…') : placeError ? t('重试查询') : discovery ? t('当地地点') : t('查找当地地点')}
        </button>
        <button type="button" aria-pressed={!live} onClick={() => { if (live) togglePlaces(); }}>
          {isKyotoDestination(activeTrip.condition.destination) ? t('精选灵感') : t('旅行灵感')}
        </button>
      </div>
      {live && <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">{t('© OpenStreetMap 贡献者')}</a>}
      {live && photoStatus === 'loading' && <span role="status">{t('正在匹配照片')}</span>}
      {live && photoStatus === 'cooldown' && <span role="status">{t('配图稍后自动继续')}</span>}
      {live && photoStatus === 'error' && <button type="button" onClick={retryPlacePhotos}>{t('重试配图')}</button>}
      {!live && placeError && <span role="status">{t(placeError)}</span>}
      {!live && discovery && <span>{t('已找到 {count} 个当地地点', { count: discovery.cardIds?.length ?? activeTrip.cards.filter((c) => c.id.startsWith('osm-')).length })}</span>}
    </div>
    </>
  );
};
