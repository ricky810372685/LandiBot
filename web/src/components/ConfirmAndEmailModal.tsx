import { useI18n } from '../i18n';
import React, { useEffect } from 'react';
import { useApp } from '../store/useAppStore';
import { EmailCompanionPanel } from './EmailCompanionPanel';
import { CloseIcon } from './Icons';
import './FloatingPopovers.css';

interface ConfirmAndEmailModalProps {
  open: boolean;
  onClose: () => void;
}

export const ConfirmAndEmailModal: React.FC<ConfirmAndEmailModalProps> = ({ open, onClose }) => {
  const { t, days, tripName, tripRange } = useI18n();
  const { activeTrip, confirmActiveItinerary } = useApp();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isConfirmed = activeTrip.itineraryVersion === 'active';

  return (
    <div
      className="md-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t("确认行程与邮件陪伴")}
    >
      <div className="md-box narrow mail-modal" onClick={(e) => e.stopPropagation()}>
        <div className="fp-head">
          <div>
            <h2 className="fp-title">
              {t(isConfirmed ? '行中邮件陪伴' : '确认行程版本')}
            </h2>
            <p className="fp-sub">
              {t(isConfirmed
                ? '仅发送必要节点提醒，随时可一键暂停或关闭'
                : '确认后将设为当前生效行程；之后修改会安全生成新草案')}
            </p>
          </div>
          <button type="button" className="circle-btn sm" onClick={onClose} aria-label={t("关闭")}>
            <CloseIcon size={14} />
          </button>
        </div>

        {!isConfirmed ? (
          <>
            <div className="fp-card">
              <div className="fp-card-name">
                {tripName(activeTrip)} · {tripRange(activeTrip)}
              </div>
              <div className="fp-card-meta">
                {t('{days} · {count} 站 · 核对后可随时回退或继续调整', { days: days(activeTrip.itineraryDays.length), count: activeTrip.itineraryDays.reduce((sum, day) => sum + day.stops.length, 0) })}
              </div>
            </div>

            <div className="md-foot">
              <span className="fp-sub">{t("不会自动下单或修改外部预订")}</span>
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" className="it-btn-subtle" onClick={onClose}>{t("稍后确认")}</button>
                <button
                  type="button"
                  className="it-btn-dark"
                  onClick={() => confirmActiveItinerary()}
                >{t("设为当前生效")}</button>
              </div>
            </div>
          </>
        ) : (
          <>
            <EmailCompanionPanel key={activeTrip.id} />
            <div className="md-foot"><button type="button" className="it-btn-subtle" onClick={onClose}>{t('完成')}</button></div>
          </>
        )}
      </div>
    </div>
  );
};
