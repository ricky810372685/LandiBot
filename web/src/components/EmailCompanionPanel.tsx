import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useApp } from '../store/useAppStore';
import { useI18n } from '../i18n';
import { apiRoot, isBackendConnected } from '../services/api';
import { createMailClient, mailConfig, timeZones, validTimeZone, type MailPreview, type MailStatus } from '../services/mail';
import './EmailCompanionPanel.css';
import type { EmailCompanionSettings } from '../types/landi';

const mail = createMailClient(apiRoot);
type Draft = EmailCompanionSettings & {clearSmtpPass?: boolean; clearResendApiKey?: boolean};

export function EmailCompanionPanel() {
  const {activeTrip, settings, applyMailStatus} = useApp();
  const {locale, t, tripName} = useI18n();
  const [status, setStatus] = useState<MailStatus | null>(null);
  const [draft, setDraft] = useState<Draft>(() => ({...settings.emailCompanion, smtpPass: '', resendApiKey: ''}));
  const [preview, setPreview] = useState<MailPreview | null>(null);
  const [zone, setZone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const lock = useRef(false);
  const mountedTrip = useRef(activeTrip.id);
  const zoneList = useId();
  mountedTrip.current = activeTrip.id;
  const tripId = activeTrip.id;
  const accept = useCallback((next: MailStatus) => {
    if (mountedTrip.current !== tripId) return;
    setPreview(null);
    setStatus(next);
    applyMailStatus(tripId, next.emailCompanion);
  }, [applyMailStatus, tripId]);

  const refresh = useCallback(async () => {
    const next = await mail.status(tripId);
    accept(next);
    return next;
  }, [tripId, accept]);

  useEffect(() => {
    let cancelled = false;
    setStatus(null); setCode(''); setMessage(''); setCooldown(0);
    setDraft({...settings.emailCompanion, smtpPass: '', resendApiKey: ''});
    setZone('');
    if (isBackendConnected) {
      setBusy(true);
      void mail.status(tripId).then(next => {
        if (cancelled) return;
        accept(next); setDraft({...next.emailCompanion, smtpPass: '', resendApiKey: ''}); setZone(next.timeZone || '');
      }).catch(() => { if (!cancelled) { setFailure(true); setMessage('本地服务未连接，请启动服务后刷新'); } })
        .finally(() => {if (!cancelled) setBusy(false);});
    }
    return () => {cancelled = true;};
    // Load a fresh authoritative subscription when the trip changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, accept]);

  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown(c => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const change = (patch: Partial<Draft>) => { setPreview(null); setDraft(d => ({...d, ...patch})); };
  const verified = Boolean(status?.emailCompanion.verified && status.emailCompanion.email === draft.email.trim());
  const configured = draft.provider === 'smtp'
    ? Boolean(draft.smtpHost && draft.smtpUser && (draft.smtpPass || status?.emailCompanion.smtpPassSet) && !draft.clearSmtpPass)
    : Boolean(draft.senderEmail && (draft.resendApiKey || status?.emailCompanion.resendApiKeySet) && !draft.clearResendApiKey);

  async function run(task: () => Promise<void>, success: string) {
    if (lock.current || busy || !isBackendConnected) return;
    lock.current = true; setBusy(true); setFailure(false); setMessage('');
    try {
      await task();
      if (mountedTrip.current === tripId) setMessage(success);
    } catch (error) {
      if (mountedTrip.current === tripId) {
        setFailure(true);
        setMessage(error instanceof Error && !(error instanceof TypeError) && error.name !== 'TimeoutError' && error.name !== 'AbortError' ? error.message : '请求结果未确认，请刷新状态，勿盲目重发');
        // A timeout can occur after the server accepted the request. Do not replay it.
        await refresh().catch(() => {});
      }
    } finally {lock.current = false; setBusy(false);}
  }
  async function save() {
    const baseline = status?.emailCompanion;
    const smtpChanged = baseline && ['smtpHost', 'smtpPort', 'smtpUser'].some(key => draft[key as keyof Draft] !== baseline[key as keyof EmailCompanionSettings]);
    if (draft.provider === 'smtp' && smtpChanged && baseline.smtpPassSet && !draft.smtpPass.trim() && !draft.clearSmtpPass) {
      throw new Error(t('更改 SMTP 主机、端口或账号后请重新输入密码'));
    }
    await mail.config(tripId, mailConfig(draft));
    const next = await refresh();
    if (mountedTrip.current === tripId) setDraft({...next.emailCompanion, smtpPass: '', resendApiKey: ''});
  }
  const disabled = busy || !isBackendConnected || !status;
  const label = !isBackendConnected ? '本地服务未连接，请启动服务后刷新' : !status ? '状态待刷新'
    : status.emailCompanion.paused ? '已暂停' : status.emailCompanion.enabled ? '运行中'
    : status.emailCompanion.verified ? '已验证' : '待验证';
  return <div className="gm-form mail-panel" aria-busy={busy}>
    <p className="fp-sub">{t('当前旅行：{trip}', {trip: tripName(activeTrip)})} · {t(label)}</p>
    <p className="fp-sub">{t('仅本地旅行服务在线时才会发送。邮件受理不代表送达或已读。')}</p>
    <p className="fp-sub">{t('收件地址和提醒类型由所有旅行共用。更换地址会关闭所有旅行的邮件。')}</p>
    <p className="fp-sub">{t('暂停或关闭后停止后续提醒；已经提交的邮件仍可能送达。')}</p>
    {message && <p role={failure ? 'alert' : 'status'}>{t(message)}</p>}
    <button type="button" className="gm-btn-sec" disabled={busy || !isBackendConnected}
      onClick={() => void run(async () => {const next = await refresh(); setZone(next.timeZone || ''); setDraft({...next.emailCompanion, smtpPass: '', resendApiKey: ''});}, '状态已刷新')}>{t('刷新状态')}</button>
    <fieldset disabled={disabled} style={{border: 0, padding: 0, margin: 0}}>
      <label className="gm-form-label">{t('收件邮箱')}
        <input className="gm-input-full" type="email" autoComplete="email" value={draft.email} onChange={e => {change({email: e.target.value}); setCode('');}} />
      </label>
      <p className="fp-sub">{t(verified ? '已验证' : '更换地址需重新验证')}</p>
      <label className="gm-form-label">{t('发信通道')}
        <select className="gm-input-full" value={draft.provider} onChange={e => change({provider: e.target.value as Draft['provider']})}>
          <option value="smtp">SMTP</option><option value="resend">Resend</option>
        </select>
      </label>
      {draft.provider === 'smtp' ? <>
        <label>{t('SMTP 主机')}<input className="gm-input-full" value={draft.smtpHost} onChange={e => change({smtpHost: e.target.value})}/></label>
        <label>{t('SMTP 端口')}<input className="gm-input-full" inputMode="numeric" value={draft.smtpPort} onChange={e => change({smtpPort: e.target.value})}/></label>
        <label>{t('发件账号（如 bot@domain.com）')}<input className="gm-input-full" value={draft.smtpUser} onChange={e => change({smtpUser: e.target.value})}/></label>
        <label>{t(status?.emailCompanion.smtpPassSet ? '密码已保存，留空保留' : '应用专用密码 / SMTP 授权码')}
          <input className="gm-input-full" type="password" autoComplete="new-password" value={draft.smtpPass} onChange={e => change({smtpPass: e.target.value, clearSmtpPass: false})}/>
        </label>
        <label><input type="checkbox" checked={Boolean(draft.clearSmtpPass)} onChange={e => change({clearSmtpPass: e.target.checked, smtpPass: ''})}/>{t('删除已保存密码')}</label>
      </> : <>
        <label>{t(status?.emailCompanion.resendApiKeySet ? '密钥已保存，留空保留' : 'API 密钥')}<input className="gm-input-full" type="password" autoComplete="new-password" value={draft.resendApiKey} onChange={e => change({resendApiKey: e.target.value, clearResendApiKey: false})}/></label>
        <label><input type="checkbox" checked={Boolean(draft.clearResendApiKey)} onChange={e => change({clearResendApiKey: e.target.checked, resendApiKey: ''})}/>{t('删除已保存密钥')}</label>
      </>}
      <label>{t('发件人地址（SMTP 留空使用发件账号）')}<input className="gm-input-full" type="email" value={draft.senderEmail} onChange={e => change({senderEmail: e.target.value})}/></label>
      <p className="fp-sub">{t(configured ? '发信通道已配置' : '待配置：请填写发信通道和凭证')}</p>
      <div className="gm-chips-grid">{([['morningBrief','早安概览'],['transitReminder','出发提醒'],['diningReminder','用餐建议'],['importantAlerts','重要更新']] as const).map(([key,text]) =>
        <label key={key}><input type="checkbox" checked={draft[key]} onChange={e => change({[key]: e.target.checked})}/>{t(text)}</label>)}</div>
      <button type="button" className="gm-btn-sec" onClick={() => void run(save, '配置已保存')}>{t('保存配置')}</button>
      <button type="button" className="gm-btn-sec" disabled={!configured || cooldown > 0 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())}
        onClick={() => void run(async () => {await save(); await mail.requestCode(tripId, draft.email.trim()); await refresh(); setCooldown(60);}, '验证码请求已受理，请查收邮箱')}>{t(cooldown ? '请稍后重发' : '发验证码')}</button>
      {status?.codePending && status.emailCompanion.email === draft.email.trim() && <label>{t('请输入收到的验证码')}<input className="gm-input-full" value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={6} onChange={e => setCode(e.target.value)}/>
        <button type="button" className="gm-btn-sec" disabled={!/^\d{6}$/.test(code)} onClick={() => void run(async () => {await mail.verify(tripId, draft.email.trim(), code); await refresh(); setCode('');}, '收件邮箱已验证')}>{t('验证')}</button></label>}
      <button type="button" className="gm-btn-sec" disabled={!verified || !configured} onClick={() => void run(async () => {await save(); await mail.test(tripId, draft.email.trim()); await refresh();}, '测试邮件请求已受理，请查看投递记录')}>{t('发送测试信')}</button>
      <label>{t('发送时区（IANA，可搜索）')}<input className="gm-input-full" list={zoneList} value={zone} placeholder="Asia/Tokyo" onChange={e => {setPreview(null); setZone(e.target.value);}} /></label>
      <datalist id={zoneList}>{timeZones().map(value => <option key={value} value={value}/>)}</datalist>
      {zone && !validTimeZone(zone) && <p role="alert">{t('请选择有效的 IANA 时区')}</p>}
      <button type="button" className="gm-btn-sec" disabled={!validTimeZone(zone)}
        onClick={() => void run(async () => {setPreview(await mail.preview(tripId, zone));}, '')}>
        {t('预览已保存的提醒')}
      </button>
      {preview && <div className="mail-preview">
        <p className="fp-sub">V{preview.version} · {zone}</p>
        {preview.previews.length === 0 && <p>{t('暂无后续提醒')}</p>}
        {preview.previews.map(item => <details key={item.kind}>
          <summary>{new Date(item.due).toLocaleString(settings.locale, {timeZone:zone})} · {item.subject}</summary>
          <p>{item.text}</p>
        </details>)}
      </div>}
      <button type="button" className="gm-btn-pri" disabled={!verified || !configured || !validTimeZone(zone)} onClick={() => void run(async () => {
        await save(); await mail.subscription(tripId, draft.email.trim(), 'enable', zone); await refresh();
      }, '当前旅行邮件陪伴已启用')}>{t(status?.emailCompanion.paused ? '恢复当前旅行' : '启用当前旅行')}</button>
    </fieldset>
    <div className="gm-form-actions">
      <button type="button" className="gm-btn-sec" disabled={disabled || !status?.emailCompanion.enabled || status.emailCompanion.paused} onClick={() => void run(async () => {await mail.subscription(tripId, status!.emailCompanion.email, 'pause', status!.timeZone); await refresh();}, '已暂停邮件陪伴')}>{t('暂停陪伴')}</button>
      <button type="button" className="gm-btn-sec" disabled={disabled || !(status?.emailCompanion.enabled || status?.emailCompanion.paused)} onClick={() => void run(async () => {await mail.subscription(tripId, status!.emailCompanion.email, 'disable', status!.timeZone); await refresh();}, '已关闭邮件陪伴')}>{t('关闭陪伴')}</button>
    </div>
    <p className="fp-sub">{t('最近检查：{time}', {time: status?.lastCheckAt ? new Date(status.lastCheckAt).toLocaleString(locale) : t('暂无')})}</p>
    <h3>{t('投递记录')}</h3>
    {!status?.deliveries.length && <p className="fp-sub">{t('暂无投递记录')}</p>}
    <ul>{status?.deliveries.map((delivery, index) => <li key={`${delivery.at}-${index}`}>
      {t(({morningBrief:'早安概览',transitReminder:'出发提醒',diningReminder:'用餐建议',importantAlerts:'重要更新',test:'发送测试信',verification:'验证'} as Record<string,string>)[delivery.kind] || delivery.kind)} · {t(({accepted:'已受理',failed:'发送失败',unknown:'结果未知，请先刷新记录',sending:'发送中'} as const)[delivery.status])} · {new Date(delivery.at).toLocaleString(locale)}
      {delivery.reason && <span> · {t(delivery.reason)}</span>}
    </li>)}</ul>
  </div>;
}
