import { useI18n } from '../i18n';
import React, { useEffect, useState } from 'react';
import { useApp } from '../store/useAppStore';
import { formatFromJpy } from '../utils/currency';
import { formatBookingMoney } from '../utils/parseReceipt';
import { CheckIcon, CloseIcon, ExternalIcon, PlusIcon } from './Icons';
import './FloatingPopovers.css';

interface BookingsPrepPopoverProps {
  open: boolean;
  onClose: () => void;
}

const STATUS_LABEL: Record<string, string> = {
  to_book: '待预订',
  pending_confirm: '待核对',
  booked: '已预订',
  cancelled: '已取消',
  rebook_needed: '需重订',
};

export const BookingsPrepPopover: React.FC<BookingsPrepPopoverProps> = ({ open, onClose }) => {
  const { locale, t, bookingText, dateLabel } = useI18n();
  const { activeTrip, settings, openOrderVerify, togglePrepItem } = useApp();
  const [tab, setTab] = useState<'bookings' | 'prep' | 'budget'>('bookings');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const { bookings, prepItems, budget } = activeTrip;

  return (
    <>
      <div className="fp-overlay" onClick={onClose} aria-hidden="true" />
      <aside className="fp-sheet" role="dialog" aria-label={t("预订、行前准备与预算")}>
        <div className="fp-head">
          <div>
            <h2 className="fp-title">{t("预订、准备与预算")}</h2>
            <p className="fp-sub">{t("轻量汇总 · 随时核对凭据")}</p>
          </div>
          <button type="button" className="circle-btn sm" onClick={onClose} aria-label={t("关闭")}>
            <CloseIcon size={14} />
          </button>
        </div>

        <div className="fp-tabs" role="tablist">
          <button
            type="button"
            className={`fp-tab ${tab === 'bookings' ? 'on' : ''}`}
            onClick={() => setTab('bookings')}
          >
            {t('预订（{count}）', { count: bookings.length })}
          </button>
          <button
            type="button"
            className={`fp-tab ${tab === 'prep' ? 'on' : ''}`}
            onClick={() => setTab('prep')}
          >
            {t('准备（{count}）', { count: prepItems.filter((p) => !p.done).length })}
          </button>
          <button
            type="button"
            className={`fp-tab ${tab === 'budget' ? 'on' : ''}`}
            onClick={() => setTab('budget')}
          >{t("预算")}</button>
        </div>

        {tab === 'bookings' && (
          <>
            <div className="fp-list">
              {bookings.map((bk) => (
                <div key={bk.id} className="fp-card">
                  <div className="fp-card-top">
                    <div>
                      <div className="fp-card-name">{bookingText(bk, 'title')}</div>
                      <div className="fp-card-meta">
                        {dateLabel(bk.dateLabel)} · {bookingText(bk, 'timeSlot')}
                      </div>
                    </div>
                    <span className={`fp-badge ${bk.status}`}>
                      {t(STATUS_LABEL[bk.status] ?? bk.status)}
                    </span>
                  </div>
                  <div className="fp-card-foot">
                    <span>
                      {formatBookingMoney(
                        bk.amountValue,
                        bk.amountCurrency,
                        bk.amountJpy,
                        settings.currency, locale
                      ) ?? t('费用待核实')}
                    </span>
                    <button
                      type="button"
                      className="fp-action-link"
                      onClick={() => {
                        onClose();
                        openOrderVerify(bk.id);
                      }}
                    >
                      <span>
                        {t(bk.status === 'to_book'
                          ? '前往预约'
                          : bk.status === 'cancelled'
                          ? '重新预约'
                          : bk.verified
                          ? '查看凭据'
                          : '核对订单')}
                      </span>
                      <ExternalIcon size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="fp-full-btn"
              onClick={() => {
                onClose();
                openOrderVerify('new-import');
              }}
            >
              <PlusIcon size={12} />
              <span>{t("导入已有订单 / 邮件凭据")}</span>
            </button>
          </>
        )}

        {tab === 'prep' && (
          <div className="fp-list">
            {prepItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className="fp-prep-row"
                onClick={() => togglePrepItem(item.id)}
                aria-pressed={item.done}
              >
                <span className={`fp-check ${item.done ? 'done' : ''}`}>
                  {item.done && <CheckIcon size={11} />}
                </span>
                <div>
                  <div className={`fp-prep-txt ${item.done ? 'done' : ''}`}>{t(item.label)}</div>
                  <div className="fp-prep-due">{t(item.dueHint)}</div>
                </div>
              </button>
            ))}
          </div>
        )}

        {tab === 'budget' && (
          <div className="fp-list">
            <div className="fp-budget-grid">
              <div className="fp-b-box">
                <span className="fp-b-label">{t("已支付（已核对）")}</span>
                <span className="fp-b-val">
                  {formatFromJpy(budget.paidAmount, settings.currency, locale)}
                </span>
              </div>
              <div className="fp-b-box">
                <span className="fp-b-label">{t("已确认待付")}</span>
                <span className="fp-b-val">
                  {formatFromJpy(budget.confirmedDueAmount, settings.currency, locale)}
                </span>
              </div>
              <div className="fp-b-box">
                <span className="fp-b-label">{t("其余估算")}</span>
                <span className="fp-b-val">
                  {formatFromJpy(budget.estimatedAmount, settings.currency, locale)}
                </span>
              </div>
              <div className="fp-b-box">
                <span className="fp-b-label">{t("价格未知项")}</span>
                <span className="fp-b-val">{t('{count} 项', { count: budget.unknownItemsCount })}</span>
              </div>
            </div>
            <div className="fp-b-note">{t("价格未知或尚未核对的餐厅/体验单独计入“未知项”，不会按 0 元计入总计。")}</div>
          </div>
        )}
      </aside>
    </>
  );
};
