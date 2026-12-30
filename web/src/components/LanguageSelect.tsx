import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { languages, useI18n, type Locale } from '../i18n';
import { languageName } from '../i18n/locale';
import { useApp } from '../store/useAppStore';
import { CheckIcon } from './Icons';
import './LanguageSelect.css';

const codes = Object.keys(languages) as Locale[];

export function LanguageSelect({ home = false }: { home?: boolean }) {
  const { locale, t } = useI18n();
  const { updateSettings } = useApp();
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const options = useRef<(HTMLButtonElement | null)[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const open = active !== null;
  const label = home ? t('选择语言') : t('语言');

  useLayoutEffect(() => {
    if (active !== null) options.current[active]?.focus();
  }, [active]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setActive(null);
    };
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open]);

  function close() {
    setActive(null);
    trigger.current?.focus({ preventScroll: true });
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Tab' && open) {
      close();
      return;
    }
    if (event.key === 'Escape' && open) {
      event.stopPropagation(); // Keep the enclosing settings dialog open.
      close();
    } else if (event.key === 'ArrowDown') {
      setActive(active === null ? 0 : (active + 1) % codes.length);
    } else if (event.key === 'ArrowUp') {
      setActive(active === null ? codes.length - 1 : (active + codes.length - 1) % codes.length);
    } else if (open && (event.key === 'Home' || event.key === 'End')) {
      setActive(event.key === 'Home' ? 0 : codes.length - 1);
    } else {
      return;
    }
    event.preventDefault();
  }

  return (
    <div ref={root} className={home ? 'language-select language-select-home' : 'language-select'}
      onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        type="button"
        className="language-trigger"
        aria-label={label + ' · ' + languageName(locale, locale)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setActive(open ? null : codes.indexOf(locale))}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.65" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" />
          <ellipse cx="12" cy="12" rx="4.2" ry="9.5" />
          <path d="M2.5 12h19" />
        </svg>
        <span lang={locale}>{languageName(locale, locale)}</span>
        <svg className="language-caret" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="m3 4.5 3 3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div id={menuId} role="menu" aria-label={label} className="language-menu" hidden={!open}>
        {codes.map((code, index) => (
          <button
            key={code}
            ref={node => { options.current[index] = node; }}
            type="button"
            role="menuitemradio"
            aria-checked={code === locale}
            className="language-option"
            lang={locale === 'en' ? 'en' : code}
            tabIndex={-1}
            onClick={() => {
              if (code !== locale) updateSettings({ locale: code });
              close();
            }}
          >
            <span>{languageName(code, locale)}</span>
            {code === locale && <CheckIcon size={15} />}
          </button>
        ))}
      </div>
    </div>
  );
}
