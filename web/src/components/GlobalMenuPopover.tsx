import { useI18n } from '../i18n';
import { languageName } from '../i18n/locale';
import { EmailCompanionPanel } from './EmailCompanionPanel';
import { LanguageSelect } from './LanguageSelect';
import { cardPhotoUrl } from './CardPhoto';
import React, { useEffect, useRef, useState } from 'react';
import { isBackendConnected, landiApi } from '../services/api';
import { useApp } from '../store/useAppStore';
import { CURRENCY_LIST, inferCurrencyFromOrigin } from '../utils/currency';
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronRightIcon,
  CloseIcon,
  MailIcon,
  PinIcon,
  PlusIcon,
  SettingsIcon,
  TrashIcon,
} from './Icons';
import './GlobalMenuPopover.css';

type MenuView = 'trips' | 'settings' | 'email-config' | 'maps-config';

export const GlobalMenuPopover: React.FC = () => {
  const {
    trips,
    activeTrip,
    menuOpen,
    setMenuOpen,
    switchTrip,
    deleteTrip,
    startNewTripFlow,
    settings,
    updateSettings,
    saveGoogleMapsSettings,
    openOnboarding,
    resetDemo,
    showToast,
  } = useApp();

  const { locale, t, tripName, tripSummary } = useI18n();
  const [view, setView] = useState<MenuView>('trips');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);


  // Google Maps secret visibility & live test state
  const [showMapsKey, setShowMapsKey] = useState(false);
  const [testingMaps, setTestingMaps] = useState(false);
  const mapsLock = useRef(false);
  const [mapsDraft, setMapsDraft] = useState(settings.googleMaps);
  const [mapsKey, setMapsKey] = useState('');
  const [clearMapsKey, setClearMapsKey] = useState(false);
  useEffect(() => {
    if (view === 'maps-config') {
      setMapsDraft(settings.googleMaps); setMapsKey(''); setClearMapsKey(false);
    }
  }, [view, menuOpen]);

  // Currency selector state
  const [currencyOpen, setCurrencyOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) {
      setView('trips');
      setConfirmDeleteId(null);
      setMapsKey('');
      setCurrencyOpen(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen, setMenuOpen]);

  if (!menuOpen) return null;

  const activeTrips = trips.filter((t) => t.status !== 'past');
  const pastTrips = trips.filter((t) => t.status === 'past');

  const ec = settings.emailCompanion;
  const gm = view === 'maps-config' ? mapsDraft : settings.googleMaps;

  const emailStatusLabel = !ec.verified
    ? '待验证'
    : ec.enabled && !ec.paused
    ? '运行中'
    : ec.paused
    ? '已暂停'
    : '已验证';

  const emailStatusTone =
    ec.verified && ec.enabled && !ec.paused ? 'ok' : !ec.verified ? 'warn' : '';

  const mapsStatusLabel = !(gm.apiKeySet || gm.apiKey.trim())
    ? '未配置'
    : gm.connected
    ? '已连接'
    : '待校验';

  return (
    <>
      <div className="gm-overlay" onClick={() => setMenuOpen(false)} aria-hidden="true" />

      <button
        type="button"
        className="circle-btn sm active-dark gm-anchor"
        onClick={() => setMenuOpen(false)}
        title={t('关闭菜单') + ' (Esc)'}
        aria-label={t('关闭菜单')}
      >
        <CloseIcon size={15} />
      </button>

      <aside className="gm-sheet" role="dialog" aria-label={t('我的旅行与设置')}>
        {view === 'trips' && (
          <>
            <div className="gm-head">
              <span className="gm-brand">LANDIBOT</span>
              <button type="button" className="gm-new-btn" onClick={startNewTripFlow}>
                <PlusIcon size={12} />
                <span>{t('新旅行')}</span>
              </button>
            </div>

            <div className="gm-scroll-area">
            <div className="gm-group">
              <span className="gm-group-label">{t('进行中与规划中')}</span>
              {activeTrips.map((trip) => {
                const isCurrent = trip.id === activeTrip.id;
                const isConfirming = confirmDeleteId === trip.id;
                const badge =
                  trip.status === 'draft'
                    ? '草案'
                    : trip.status === 'confirmed'
                    ? '已生效'
                    : null;
                return (
                  <div key={trip.id} className={`gm-trip ${isCurrent ? 'current' : ''}`}>
                    <button
                      type="button"
                      className="gm-trip-main"
                      onClick={() => switchTrip(trip.id)}
                    >
                      <div className="gm-thumb">
                        {trip.coverPhoto ? <img src={cardPhotoUrl(trip.coverPhoto, true)} loading="lazy" alt="" /> : <span>{tripName(trip).slice(0, 2)}</span>}
                      </div>
                      <div className="gm-info">
                        <div className="gm-title-row">
                          <span className="gm-name">{tripName(trip)}</span>
                          {badge && <span className="gm-pill">{t(badge)}</span>}
                        </div>
                        <span className="gm-sub">{tripSummary(trip)}</span>
                      </div>
                    </button>
                    {isConfirming ? (
                      <div className="gm-confirm-bar">
                        <button
                          type="button"
                          className="gm-confirm-cancel"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          {t('取消')}
                        </button>
                        <button
                          type="button"
                          className="gm-confirm-del"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            deleteTrip(trip.id);
                          }}
                        >
                          {t('删除')}
                        </button>
                      </div>
                    ) : (
                      <div className="gm-right" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="gm-del-btn"
                          title={t('删除 {name}', { name: tripName(trip) })}
                          aria-label={t('删除 {name}', { name: tripName(trip) })}
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(trip.id);
                          }}
                        >
                          <TrashIcon size={13} />
                        </button>
                        {isCurrent ? <span className="gm-dot" /> : <ChevronRightIcon />}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {pastTrips.length > 0 && (
              <div className="gm-group">
                <span className="gm-group-label">{t('过去的旅行')}</span>
                {pastTrips.map((trip) => {
                  const isCurrent = trip.id === activeTrip.id;
                  const isConfirming = confirmDeleteId === trip.id;
                  return (
                    <div
                      key={trip.id}
                      className={`gm-trip past ${isCurrent ? 'current' : ''}`}
                    >
                      <button
                        type="button"
                        className="gm-trip-main"
                        onClick={() => switchTrip(trip.id)}
                      >
                        <div className="gm-thumb">
                          {trip.coverPhoto ? <img src={cardPhotoUrl(trip.coverPhoto, true)} loading="lazy" alt="" /> : <span>{tripName(trip).slice(0, 2)}</span>}
                        </div>
                        <div className="gm-info">
                          <div className="gm-title-row">
                            <span className="gm-name">{tripName(trip)}</span>
                          </div>
                          <span className="gm-sub">{tripSummary(trip)}</span>
                        </div>
                      </button>
                      {isConfirming ? (
                        <div className="gm-confirm-bar">
                          <button
                            type="button"
                            className="gm-confirm-cancel"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            {t('取消')}
                          </button>
                          <button
                            type="button"
                            className="gm-confirm-del"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              deleteTrip(trip.id);
                            }}
                          >
                            {t('删除')}
                          </button>
                        </div>
                      ) : (
                        <div className="gm-right" style={{ gap: 6 }}>
                          <button
                            type="button"
                            className="gm-del-btn"
                            title={t('删除 {name}', { name: tripName(trip) })}
                            aria-label={t('删除 {name}', { name: tripName(trip) })}
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(trip.id);
                            }}
                          >
                            <TrashIcon size={13} />
                          </button>
                          {isCurrent ? <span className="gm-dot" /> : <ChevronRightIcon />}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            </div>

            <div className="gm-footer-sticky">
              <div className="gm-divider" />

              <button
                type="button"
                className="gm-settings-row"
                onClick={() => setView('settings')}
              >
                <div className="gm-set-left">
                  <span className="gm-set-icon">
                    <SettingsIcon size={15} />
                  </span>
                  <div className="gm-set-text">
                    <span className="gm-set-title">{t('设置')}</span>
                    <span className="gm-set-sub">{t('偏好 · 邮件配置 · 地图 API')}</span>
                  </div>
                </div>
                <div className="gm-set-right">
                  <ChevronRightIcon />
                </div>
              </button>
            </div>
          </>
        )}

        {view === 'settings' && (
          <>
            <div className="gm-head">
              <button
                type="button"
                className="gm-back-btn"
                onClick={() => setView('trips')}
              >
                <ArrowLeftIcon size={14} />
                <span>{t('设置')}</span>
              </button>
            </div>

            <div className="gm-set-section gm-scroll-area">
              <div className="gm-field">
                <span className="gm-field-label"><span>{t('语言')}</span></span>
                <LanguageSelect />
              </div>

              <div className="gm-field">
                <div className="gm-field-label">
                  <span>{t('默认出发地')}</span>
                </div>
                <input
                  className="gm-input-sm"
                  aria-label={t('默认出发地')}
                  value={settings.defaultOrigin === '旧金山' ? t(settings.defaultOrigin) : settings.defaultOrigin}
                  onChange={(e) => updateSettings({ defaultOrigin: e.target.value })}
                />
              </div>

              <div className="gm-field">
                <div className="gm-field-label">
                  <span>{t('结算币种')}</span>
                </div>
                <button
                  type="button"
                  className={`gm-cur-trigger ${currencyOpen ? 'open' : ''}`}
                  onClick={() => setCurrencyOpen((v) => !v)}
                  aria-expanded={currencyOpen}
                >
                  <span>{settings.currency}</span>
                  <svg
                    className="gm-cur-caret"
                    width="11"
                    height="11"
                    viewBox="0 0 12 12"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M3 4.5L6 7.5L9 4.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>

              {currencyOpen && (
                <div className="gm-cur-panel">
                  <div className="gm-cur-grid">
                    {CURRENCY_LIST.map((opt) => {
                      const isSelected = settings.currency === opt.code;
                      const originCur = inferCurrencyFromOrigin(settings.defaultOrigin);
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          className={`gm-cur-opt ${isSelected ? 'on' : ''}`}
                          onClick={() => {
                            updateSettings({
                              currency: opt.code,
                              currencyAutoSync: originCur === opt.code,
                            });
                            setCurrencyOpen(false);
                          }}
                        >
                          {opt.code}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="gm-divider" />

              <button
                type="button"
                className="gm-nav-row"
                onClick={() => setView('email-config')}
              >
                <div className="gm-nav-left">
                  <span className="gm-set-icon">
                    <MailIcon size={14} />
                  </span>
                  <div className="gm-field-label">
                    <span>{t('邮件陪伴')}</span>
                    <span>{ec.email || t('未绑定收件地址')}</span>
                  </div>
                </div>
                <div className="gm-nav-right">
                  <span className={`gm-status-tag ${emailStatusTone}`}>
                    {t(emailStatusLabel)}
                  </span>
                  <ChevronRightIcon />
                </div>
              </button>

              <button
                type="button"
                className="gm-nav-row"
                onClick={() => setView('maps-config')}
              >
                <div className="gm-nav-left">
                  <span className="gm-set-icon">
                    <PinIcon size={15} />
                  </span>
                  <div className="gm-field-label">
                    <span>Google Maps API</span>
                    <span>{t('地图渲染 · 营业时间 · 交通耗时')}</span>
                  </div>
                </div>
                <div className="gm-nav-right">
                  <span className={`gm-status-tag ${gm.connected ? 'ok' : ''}`}>
                    {t(mapsStatusLabel)}
                  </span>
                  <ChevronRightIcon />
                </div>
              </button>

              <div className="gm-divider" />

              <button type="button" className="gm-reset-link" onClick={openOnboarding}>
                {t('查看新手引导')}
              </button>

              <button type="button" className="gm-reset-link" onClick={resetDemo}>
                {t('重置演示行程数据')}
              </button>
            </div>
          </>
        )}

        {view === 'email-config' && (
          <>
            <div className="gm-head">
              <button
                type="button"
                className="gm-back-btn"
                onClick={() => setView('settings')}
              >
                <ArrowLeftIcon size={14} />
                <span>{t('邮件陪伴配置')}</span>
              </button>
              <span className={`gm-status-tag ${emailStatusTone}`}>{t(emailStatusLabel)}</span>
            </div>

            <div className="gm-scroll-area"><EmailCompanionPanel key={activeTrip.id} /></div>
          </>
        )}

        {view === 'maps-config' && (
          <>
            <div className="gm-head">
              <button
                type="button"
                className="gm-back-btn"
                onClick={() => setView('settings')}
              >
                <ArrowLeftIcon size={14} />
                <span>Google Maps API</span>
              </button>
              <span className={`gm-status-tag ${gm.connected ? 'ok' : ''}`}>
                {t(mapsStatusLabel)}
              </span>
            </div>

            <div className="gm-form gm-scroll-area">
              <div className="gm-form-group">
                <div className="gm-form-label">
                  <span>{t('API 密钥')}</span>
                  <span className="gm-form-label-sub">{t('密钥仅在保存时提交；留空保留，离线仅存内存')}</span>
                </div>
                <div className="gm-input-row">
                  <input
                    className="gm-input-full"
                    type={showMapsKey ? 'text' : 'password'}
                    value={mapsKey}
                    onChange={(e) => {setMapsKey(e.target.value); setClearMapsKey(false); setMapsDraft({...gm, connected: false});}}
                    autoComplete="new-password"
                    placeholder={t(gm.apiKeySet ? '密钥已保存，留空保留' : 'API 密钥')}
                  />
                  <button
                    type="button"
                    className="gm-inline-btn"
                    onClick={() => setShowMapsKey((v) => !v)}
                  >
                    {t(showMapsKey ? '隐藏' : '显示')}
                  </button>
                </div>
              </div>

              <label><input type="checkbox" checked={clearMapsKey} onChange={e => {setClearMapsKey(e.target.checked); setMapsKey('');}} />{t('删除已保存密钥')}</label>
              <div className="gm-form-group">
                <div className="gm-form-label">
                  <span>{t('启用服务能力')}</span>
                </div>
                {(
                  [
                    ['enableMapsJs', 'Maps JavaScript API', '交互式行程地图与站点标注'],
                    ['enablePlaces', 'Places API', '真实营业时间、分店地址与照片校验'],
                    ['enableRoutes', 'Routes API', '门到门步行与公共交通耗时计算'],
                  ] as const
                ).map(([key, name, desc]) => {
                  const on = gm[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`gm-cap-row ${on ? 'on' : ''}`}
                      onClick={() =>
                        setMapsDraft({ ...gm, [key]: !on })
                      }
                    >
                      <div className="gm-field-label">
                        <span>{name}</span>
                        <span>{t(desc)}</span>
                      </div>
                      <span className={`gm-cap-check ${on ? 'on' : ''}`}>
                        {on && <CheckIcon size={10} />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="gm-field">
                <div className="gm-field-label">
                  <span>{t('地图标注语言')}</span>
                </div>
                <div className="gm-seg-pair">
                  <button
                    type="button"
                    className={gm.language === 'zh-CN' ? 'on' : ''}
                    onClick={() =>
                      setMapsDraft({ ...gm, language: 'zh-CN' })
                    }
                  >
                    {languageName('zh-CN', locale)}
                  </button>
                  <button
                    type="button"
                    className={gm.language === 'en' ? 'on' : ''}
                    onClick={() =>
                      setMapsDraft({ ...gm, language: 'en' })
                    }
                  >
                    {languageName('en', locale)}
                  </button>
                </div>
              </div>

              <p className="fp-sub">{t('先保存密钥，再测试连接；测试需要本地服务在线')}</p>
              <div className="gm-form-actions">
                <button
                  type="button"
                  className="gm-btn-sec"
                  disabled={testingMaps || !isBackendConnected || Boolean(mapsKey.trim())}
                  onClick={async () => {
                    if (mapsLock.current) return;
                    const key = '';
                    if ((!key && !gm.apiKeySet && !gm.apiKey) || clearMapsKey) {
                      showToast('请先输入 Google Maps API Key');
                      return;
                    }
                    mapsLock.current = true; setTestingMaps(true);
                    try {
                      const res = await landiApi.testGoogleMaps(key);
                      setMapsDraft({ ...gm, connected: res.ok });
                      showToast(res.message.startsWith('校验未通过') ? '测试请求失败，请检查本地服务状态' : res.message);
                    } catch {
                      setMapsDraft({ ...gm, connected: false });
                      showToast('测试请求失败，请检查本地服务状态');
                    } finally {
                      mapsLock.current = false; setTestingMaps(false);
                    }
                  }}
                >
                  {t(testingMaps ? '校验中...' : '测试连接')}
                </button>
                <button
                  type="button"
                  className="gm-btn-pri"
                  disabled={testingMaps}
                  onClick={async () => {
                    if (mapsLock.current) return;
                    mapsLock.current = true; setTestingMaps(true);
                    try {
                      await saveGoogleMapsSettings({ ...gm, apiKey: mapsKey.trim(), clearApiKey: clearMapsKey, connected: !clearMapsKey && gm.connected });
                      setMapsKey('');
                      showToast(clearMapsKey ? '已清除 API Key' : 'Google Maps API 配置已保存');
                      setView('settings');
                    } catch { showToast('测试请求失败，请检查本地服务状态'); }
                    finally { mapsLock.current = false; setTestingMaps(false); }
                  }}
                >
                  {t('保存配置')}
                </button>
              </div>
            </div>
          </>
        )}
      </aside>
    </>
  );
};
