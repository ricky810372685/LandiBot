import { useI18n } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { landiApi } from '../services/api';
import { useApp } from '../store/useAppStore';
import { CurrencyCode, getCurrencyOption } from '../utils/currency';
import {
  formatBookingMoney,
  formatDateIsoToLabel,
  parseReceiptInput,
} from '../utils/parseReceipt';
import { ArrowLeftIcon, CloseIcon, ExternalIcon, PlusIcon, TrashIcon } from './Icons';
import { SingleDatePicker } from './SingleDatePicker';
import './FloatingPopovers.css';

function extractIsoFromLabel(label: string): string {
  const m = label.match(/(20\d{2})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '2026-11-19';
}

export const OrderVerifyModal: React.FC = () => {
  const {
    activeTrip,
    screen,
    settings,
    verifyingBookingId,
    pendingBookings,
    openOrderVerify,
    saveVerifiedBooking,
    cancelTripBooking,
    importNewReceipt,
    savePendingBooking,
    removePendingBooking,
    showToast,
  } = useApp();

  const { locale, t, bookingText, bookingTitle, dateLabel, guests } = useI18n();
  const isListView = verifyingBookingId === 'new-list';
  const isNew = verifyingBookingId === 'new-import';

  const existingPending =
    !isNew && !isListView
      ? pendingBookings.find((b) => b.id === verifyingBookingId)
      : undefined;
  const existingTripBooking =
    !isNew && !isListView && !existingPending
      ? activeTrip.bookings.find((b) => b.id === verifyingBookingId)
      : undefined;
  const existing = existingPending ?? existingTripBooking;

  const [step, setStep] = useState<'guide' | 'input' | 'review'>('input');
  const [inputTab, setInputTab] = useState<'paste' | 'manual'>('paste');
  const [parsing, setParsing] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const [rawText, setRawText] = useState('');
  const [uploadedFile, setUploadedFile] = useState<File | undefined>(undefined);
  const [uploadedFileName, setUploadedFileName] = useState<string | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [orderCode, setOrderCode] = useState('');
  const [title, setTitle] = useState('');
  const [branchName, setBranchName] = useState('');
  const [dateIso, setDateIso] = useState('2026-11-19');
  const [endDateIso, setEndDateIso] = useState<string | undefined>(undefined);
  const [timeSlot, setTimeSlot] = useState('');
  const [timezone, setTimezone] = useState('Asia/Tokyo (JST)');
  const [parsedAmount, setParsedAmount] = useState<number | undefined>(undefined);
  const [parsedCurrency, setParsedCurrency] = useState<CurrencyCode>(settings.currency);

  useEffect(() => {
    if (!verifyingBookingId || isListView) return;
    setParsing(false);
    setConfirmCancel(false);

    if (existing) {
      if (
        (existing.status === 'to_book' || existing.status === 'cancelled') &&
        screen !== 'conflict'
      ) {
        // Unbooked stop ("前往预约"): open clean booking guide first, never fake an existing receipt!
        setStep('guide');
        setInputTab('paste');
        setRawText('');
        setUploadedFile(undefined);
        setUploadedFileName(undefined);
        setOrderCode('');
        setTitle(existing.title);
        setBranchName(existing.branchName);
        setDateIso(extractIsoFromLabel(existing.dateLabel));
        setEndDateIso(
          existing.endDateLabel ? extractIsoFromLabel(existing.endDateLabel) : undefined
        );
        setTimeSlot(existing.timeSlot);
        setTimezone(existing.timezone || 'Asia/Tokyo (JST)');
        setParsedAmount(undefined);
        setParsedCurrency(settings.currency);
        return;
      }

      setStep('review');
      setRawText(existing.rawReceiptText || '');
      setUploadedFile(undefined);
      setUploadedFileName(existing.uploadedFileName);
      setOrderCode(existing.orderCode);
      setTitle(existing.title);
      setBranchName(existing.branchName);
      setDateIso(extractIsoFromLabel(existing.dateLabel));
      setEndDateIso(
        existing.endDateLabel ? extractIsoFromLabel(existing.endDateLabel) : undefined
      );
      setTimeSlot(existing.timeSlot);
      setTimezone(existing.timezone || 'Asia/Tokyo (JST)');
      if (existing.amountValue !== undefined) {
        setParsedAmount(existing.amountValue);
        setParsedCurrency(existing.amountCurrency ?? settings.currency);
      } else if (existing.amountJpy !== undefined) {
        setParsedAmount(existing.amountJpy);
        setParsedCurrency('JPY');
      } else {
        setParsedAmount(undefined);
        setParsedCurrency(settings.currency);
      }
    } else {
      setStep('input');
      setInputTab('paste');
      setRawText('');
      setUploadedFile(undefined);
      setUploadedFileName(undefined);
      setOrderCode('');
      setTitle('');
      setBranchName('');
      setDateIso('2026-11-19');
      setEndDateIso(undefined);
      setTimeSlot('');
      setTimezone('Asia/Tokyo (JST)');
      setParsedAmount(undefined);
      setParsedCurrency(settings.currency);
    }
  }, [existing, isListView, settings.currency, verifyingBookingId]);

  if (!verifyingBookingId) return null;

  const canBackToList = screen === 'new-trip' && pendingBookings.length > 0;

  // ==================== 1. LIST VIEW (Pre-trip Added Bookings) ====================
  if (isListView) {
    return (
      <div
        className="md-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={t("已有预订列表")}
      >
        <div className="md-box narrow">
          <div className="fp-head">
            <div>
              <h2 className="fp-title">{t('预订（{count}）', { count: pendingBookings.length })}</h2>
              <p className="fp-sub">{t("开始规划后将按这些时间与地点固定安排")}</p>
            </div>
            <button
              type="button"
              className="circle-btn sm"
              onClick={() => openOrderVerify(null)}
              aria-label={t("关闭")}
            >
              <CloseIcon size={14} />
            </button>
          </div>

          <div className="md-bk-list">
            {pendingBookings.length === 0 ? (
              <div className="md-bk-empty">{t("还没有添加预订，可导入航班、住宿或餐厅确认单")}</div>
            ) : (
              pendingBookings.map((bk) => {
                const money = formatBookingMoney(
                  bk.amountValue,
                  bk.amountCurrency,
                  bk.amountJpy,
                  settings.currency, locale
                );
                return (
                  <div key={bk.id} className="md-bk-row">
                    <div className="md-bk-main">
                      <div className="md-bk-top">
                        <span className="md-bk-name">{bookingText(bk, 'title')}</span>
                      </div>
                      <div className="md-bk-meta">
                        <span>
                          {bk.endDateLabel
                            ? `${dateLabel(bk.dateLabel)} – ${dateLabel(bk.endDateLabel)}${
                                bk.timeSlot ? ` · ${bookingText(bk, 'timeSlot')}` : ''
                              }`
                            : `${dateLabel(bk.dateLabel)}${bk.timeSlot ? ` · ${bookingText(bk, 'timeSlot')}` : ''}`}
                        </span>
                        {bk.branchName && (
                          <>
                            <span>·</span>
                            <span>{bookingText(bk, 'branchName')}</span>
                          </>
                        )}
                        {money && (
                          <>
                            <span>·</span>
                            <span>{money}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="md-bk-acts">
                      <button
                        type="button"
                        className="md-bk-edit"
                        onClick={() => openOrderVerify(bk.id)}
                      >{t("编辑")}</button>
                      <button
                        type="button"
                        className="md-bk-del"
                        title={t("删除")}
                        aria-label={t('删除 {title}', { title: bookingText(bk, 'title') })}
                        onClick={() => removePendingBooking(bk.id)}
                      >
                        <TrashIcon size={13} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="md-foot">
            <button
              type="button"
              className="md-add-more-btn"
              onClick={() => openOrderVerify('new-import')}
            >
              <PlusIcon size={13} />
              <span>{t("继续添加")}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== PARSE HANDLER (Step 1 -> Step 2) ====================
  const handleRunParse = async () => {
    if (!rawText.trim() && !uploadedFileName) return;
    setParsing(true);
    try {
      const { parsed } = await landiApi.parseReceipt({
        rawText,
        file: uploadedFile,
        fileName: uploadedFileName,
        defaultCurrency: settings.currency,
        tripDestination: activeTrip.condition.destination,
      });
      setOrderCode(parsed.orderCode);
      setTitle(parsed.title);
      setBranchName(parsed.branchName);
      setDateIso(parsed.dateIso);
      setEndDateIso(parsed.endDateIso);
      setTimeSlot(parsed.timeSlot);
      setTimezone(parsed.timezone);
      setParsedAmount(parsed.amount);
      setParsedCurrency(parsed.currency ?? settings.currency);
      setStep('review');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '凭据识别失败，请重试或切换手动填写';
      showToast(t(msg));
    } finally {
      setParsing(false);
    }
  };

  // ==================== SAVE HANDLER (Manual OR Review) ====================
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const curOpt = getCurrencyOption(parsedCurrency);
    const approxJpy =
      parsedAmount !== undefined ? Math.round(parsedAmount / curOpt.ratePerJpy) : undefined;

    // Infer category silently behind the scenes for AI scheduling
    const inferred = parseReceiptInput(
      `${title} ${branchName} ${rawText}`,
      uploadedFileName,
      parsedCurrency
    );

    const cleanDateLabel = formatDateIsoToLabel(dateIso);
    const cleanEndDateLabel =
      endDateIso && endDateIso > dateIso ? formatDateIsoToLabel(endDateIso) : undefined;

    const payload = {
      orderCode: orderCode || `#BK-${Math.floor(7000 + Math.random() * 2000)}`,
      category: inferred.category,
      title: title.trim() || '已预订项目',
      branchName: branchName.trim(),
      dateLabel: cleanDateLabel,
      endDateLabel: cleanEndDateLabel,
      timeSlot: timeSlot.trim() || '14:00',
      timezone,
      guests: activeTrip.condition.guests || 2,
      status: 'booked' as const,
      amountJpy: approxJpy,
      amountPaidJpy: approxJpy,
      amountValue: parsedAmount,
      amountCurrency: parsedAmount !== undefined ? parsedCurrency : undefined,
      rawReceiptText: rawText.trim(),
      uploadedFileName,
      verified: true,
    };

    if (existingPending) {
      savePendingBooking({ ...existingPending, ...payload });
    } else if (existingTripBooking) {
      saveVerifiedBooking({ ...existingTripBooking, ...payload });
    } else {
      importNewReceipt(payload);
    }
  };

  const renderStructuredFields = () => (
    <div className="md-form">
      <div>
        <label className="md-label">{t("名称")}</label>
        <input
          className="md-input"
          value={existing && title === existing.title ? bookingText(existing, 'title') : bookingTitle(title)}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t("例如：JL001 航班 / 东山町家民宿 / 餐厅预约")}
          required
        />
      </div>

      <div>
        <label className="md-label">{t("地点 / 门店")}</label>
        <input
          className="md-input"
          value={existing && branchName === existing.branchName ? bookingText(existing, 'branchName') : branchName}
          onChange={(e) => setBranchName(e.target.value)}
          placeholder={t("例如：东山区二年坂分店（选填）")}
        />
      </div>

      <div className="md-field-grid">
        <div>
          <label className="md-label">{t("日期")}</label>
          <SingleDatePicker
            value={dateIso}
            endValue={endDateIso}
            ariaLabel={t("选择日期")}
            onChange={(start, end) => {
              setDateIso(start);
              setEndDateIso(end);
            }}
          />
        </div>
        <div>
          <label className="md-label">{t("时间")}</label>
          <input
            className="md-input"
            value={existing && timeSlot === existing.timeSlot ? bookingText(existing, 'timeSlot') : timeSlot}
            onChange={(e) => setTimeSlot(e.target.value)}
            placeholder={t("例如 15:45–17:00")}
          />
        </div>
      </div>
    </div>
  );

  // ==================== 1.5. BOOKING GUIDE VIEW (For unbooked "前往预约" stops) ====================
  if (step === 'guide' && existingTripBooking) {
    const linkedCard = existingTripBooking.cardId
      ? activeTrip.cards.find((c) => c.id === existingTripBooking.cardId)
      : undefined;

    return (
      <div
        className="md-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={t('前往预约 {title}', { title: bookingText(existingTripBooking, 'title') })}
      >
        <div className="md-box narrow">
          <div className="fp-head">
            <div>
              <h2 className="fp-title">{bookingText(existingTripBooking, 'title')}</h2>
              <p className="fp-sub">
                {t(linkedCard?.scheduleLabel || '需前往官方渠道完成预约，订好后可回填凭据锁定时间')}
              </p>
            </div>
            <button
              type="button"
              className="circle-btn sm"
              onClick={() => openOrderVerify(null)}
              aria-label={t("关闭")}
            >
              <CloseIcon size={14} />
            </button>
          </div>

          <div className="md-guide-card">
            <div className="md-guide-row">
              <span className="md-guide-k">{t("推荐日期")}</span>
              <span className="md-guide-v">{dateLabel(existingTripBooking.dateLabel)}</span>
            </div>
            <div className="md-guide-row">
              <span className="md-guide-k">{t("推荐场次")}</span>
              <span className="md-guide-v">{bookingText(existingTripBooking, 'timeSlot')}</span>
            </div>
            <div className="md-guide-row">
              <span className="md-guide-k">{t("门店 / 地点")}</span>
              <span className="md-guide-v">{bookingText(existingTripBooking, 'branchName')}</span>
            </div>
            <div className="md-guide-row">
              <span className="md-guide-k">{t("同行人数")}</span>
              <span className="md-guide-v">{guests(existingTripBooking.guests)}</span>
            </div>
            {linkedCard?.priceLabel && (
              <div className="md-guide-row">
                <span className="md-guide-k">{t("参考费用")}</span>
                <span className="md-guide-v">{t(linkedCard.priceLabel)}</span>
              </div>
            )}
          </div>

          <div className="md-foot">
            <button
              type="button"
              className="md-add-more-btn"
              onClick={() => {
                setInputTab('paste');
                setStep('input');
              }}
            >
              <span>{t("我已订好，录入订单")}</span>
            </button>
            <button
              type="button"
              className="it-btn-dark"
              onClick={() => {
                if (existingTripBooking.bookingUrl) {
                  window.open(existingTripBooking.bookingUrl, '_blank', 'noopener,noreferrer');
                }
                showToast(t('已打开「{title}」预约页，订好后可回填订单', { title: bookingText(existingTripBooking, 'title') }));
              }}
            >
              <span>{t("前往官网预约")}</span>
              <ExternalIcon size={13} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== 2. INPUT VIEW (Step 1: Paste/Upload OR Manual) ====================
  if (step === 'input') {
    const canBackToGuide = Boolean(
      existingTripBooking &&
        (existingTripBooking.status === 'to_book' || existingTripBooking.status === 'cancelled')
    );
    return (
      <div
        className="md-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={t("添加预订")}
      >
        <div className="md-box narrow">
          <div className="fp-head">
            <div>
              {canBackToGuide ? (
                <button
                  type="button"
                  className="md-back-link"
                  onClick={() => setStep('guide')}
                >
                  <ArrowLeftIcon size={13} />
                  <span>{t("返回预约指引")}</span>
                </button>
              ) : canBackToList ? (
                <button
                  type="button"
                  className="md-back-link"
                  onClick={() => openOrderVerify('new-list')}
                >
                  <ArrowLeftIcon size={13} />
                  <span>{t('预订（{count}）', { count: pendingBookings.length })}</span>
                </button>
              ) : null}
              <h2 className="fp-title">
                {canBackToGuide ? t('录入「{title}」订单', { title: existingTripBooking ? bookingText(existingTripBooking, 'title') : '' }) : t('添加预订')}
              </h2>
            </div>
            <button
              type="button"
              className="circle-btn sm"
              onClick={() => openOrderVerify(null)}
              aria-label={t("关闭")}
            >
              <CloseIcon size={14} />
            </button>
          </div>

          <div className="md-mode-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={inputTab === 'paste'}
              className={`md-mode-tab ${inputTab === 'paste' ? 'on' : ''}`}
              onClick={() => setInputTab('paste')}
            >{t("粘贴或上传凭据")}</button>
            <button
              type="button"
              role="tab"
              aria-selected={inputTab === 'manual'}
              className={`md-mode-tab ${inputTab === 'manual' ? 'on' : ''}`}
              onClick={() => setInputTab('manual')}
            >{t("手动填写")}</button>
          </div>

          {inputTab === 'paste' ? (
            <div className="md-tab-pane">
              <div className="md-paste-area">
                <textarea
                  className="md-textarea lg"
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={t("直接粘贴确认邮件、航班/酒店或餐厅订单内容...")}
                />

                <div className="md-upload-bar">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setUploadedFile(file);
                        setUploadedFileName(file.name);
                      }
                      e.target.value = '';
                    }}
                  />
                  {uploadedFileName ? (
                    <span className="md-file-chip">
                      <span>{uploadedFileName}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadedFile(undefined);
                          setUploadedFileName(undefined);
                        }}
                        aria-label={t("移除文件")}
                      >
                        ×
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="md-upload-btn"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <PlusIcon size={12} />
                      <span>{t("上传订单截图或 PDF")}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="md-foot end">
                <button
                  type="button"
                  className="it-btn-dark"
                  disabled={parsing || (!rawText.trim() && !uploadedFileName)}
                  onClick={handleRunParse}
                >
                  {t(parsing ? '识别中…' : '识别订单')}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSave} className="md-tab-pane">
              <div className="md-manual-body">{renderStructuredFields()}</div>
              <div className="md-foot end">
                <button type="submit" className="it-btn-dark">{t("加入行程")}</button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ==================== 3. REVIEW / EDIT VIEW ====================
  const hasSourceRef = Boolean(rawText.trim() || uploadedFileName);

  return (
    <div
      className="md-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t("确认预订信息")}
    >
      <form
        className={`md-box ${hasSourceRef ? '' : 'narrow'}`}
        onSubmit={handleSave}
      >
        <div className="fp-head">
          <div>
            {isNew && (
              <button
                type="button"
                className="md-back-link"
                onClick={() => setStep('input')}
              >
                <ArrowLeftIcon size={13} />
                <span>{t("重新粘贴或上传")}</span>
              </button>
            )}
            <h2 className="fp-title">
              {t(existing ? '编辑预订' : '确认识别结果')}
            </h2>
            {!existing && <p className="fp-sub">{t("核对日期、时间与地点无误后即可加入")}</p>}
          </div>
          <button
            type="button"
            className="circle-btn sm"
            onClick={() => openOrderVerify(null)}
            aria-label={t("关闭")}
          >
            <CloseIcon size={14} />
          </button>
        </div>

        {hasSourceRef ? (
          <div className="md-split">
            <div className="md-raw-box">
              <label className="md-label">{t("原始凭据对照")}</label>
              {uploadedFileName && (
                <div className="md-file-chip readonly">{uploadedFileName}</div>
              )}
              <div className="md-raw-preview">
                {rawText.trim() || t('已上传图片 / PDF 订单凭据')}
              </div>
            </div>
            {renderStructuredFields()}
          </div>
        ) : (
          renderStructuredFields()
        )}

        <div className={`md-foot ${existingTripBooking ? '' : 'end'}`}>
          {existingTripBooking && (
            confirmCancel ? (
              <div className="md-cancel-confirm">
                <span>{t("确认取消此预订？")}</span>
                <button
                  type="button"
                  className="md-cancel-no"
                  onClick={() => setConfirmCancel(false)}
                >{t("暂不")}</button>
                <button
                  type="button"
                  className="md-cancel-yes"
                  onClick={() => cancelTripBooking(existingTripBooking.id)}
                >{t("确认取消")}</button>
              </div>
            ) : (
              <button
                type="button"
                className="md-cancel-bk-btn"
                onClick={() => setConfirmCancel(true)}
              >{t("取消预订")}</button>
            )
          )}
          <button type="submit" className="it-btn-dark">
            {t(existing ? '保存修改' : '加入行程')}
          </button>
        </div>
      </form>
    </div>
  );
};
