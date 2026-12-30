import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../store/useAppStore';
import { cardPhotoUrl } from './CardPhoto';
import './OnboardingModal.css';

const PHOTO = {
  kyoto: cardPhotoUrl('/photos/kyoto-hero.jpg'),
  dolomites: cardPhotoUrl('/photos/dolomites.jpg'),
  bigSur: cardPhotoUrl('/photos/big-sur.jpg'),
  market: cardPhotoUrl('/photos/morning-market.jpg'),
  moss: cardPhotoUrl('/photos/moss-garden.jpg'),
  pottery: cardPhotoUrl('/photos/pottery.jpg'),
  wagashi: cardPhotoUrl('/photos/wagashi.jpg'),
  tea: cardPhotoUrl('/photos/tea-ceremony.jpg'),
};

const HERO_SCENES = [
  {
    place: 'Kyoto · Japan',
    pill: 'Kyoto · 5 days',
    img: PHOTO.kyoto,
    pos: 'center 55%',
    thumbs: [PHOTO.moss, PHOTO.pottery, PHOTO.wagashi],
  },
  {
    place: 'Dolomites · Italy',
    pill: 'Dolomites · 7 days',
    img: PHOTO.dolomites,
    pos: 'center 52%',
    thumbs: [PHOTO.dolomites, PHOTO.bigSur, PHOTO.kyoto],
  },
  {
    place: 'Big Sur · California',
    pill: 'Big Sur · 4 days',
    img: PHOTO.bigSur,
    pos: 'center 48%',
    thumbs: [PHOTO.bigSur, PHOTO.dolomites, PHOTO.market],
  },
] as const;

interface DemoCard {
  id: string;
  time: string;
  title: string;
  pinLabel: string;
  sub: string;
  img: string;
}

const KYOTO_CARDS: readonly DemoCard[] = [
  {
    id: 'market',
    time: '08:30',
    title: 'Higashiyama Market',
    pinLabel: 'Morning Market',
    sub: 'Craft stalls · 60m',
    img: PHOTO.market,
  },
  {
    id: 'moss',
    time: '10:00',
    title: 'Morning Moss Garden',
    pinLabel: 'Moss Garden',
    sub: 'Hidden garden · 60m',
    img: PHOTO.moss,
  },
  {
    id: 'pottery',
    time: '14:00',
    title: 'Kyoto Pottery Studio',
    pinLabel: 'Pottery Studio',
    sub: 'Hands-on clay · 90m',
    img: PHOTO.pottery,
  },
  {
    id: 'wagashi',
    time: '16:30',
    title: 'Wagashi Atelier',
    pinLabel: 'Wagashi Atelier',
    sub: 'Seasonal sweets · 45m',
    img: PHOTO.wagashi,
  },
  {
    id: 'tea',
    time: '15:45',
    title: 'Gion Tea Ceremony',
    pinLabel: 'Tea Ceremony',
    sub: 'Private tatami · 60m',
    img: PHOTO.tea,
  },
];

const SLIDE_COUNT = 5;

interface CursorState {
  left: number;
  top: number;
  visible: boolean;
  tapping: boolean;
}

interface FlyToken {
  id: number;
  img: string;
  go: boolean;
}

interface DropToken {
  id: number;
  img: string;
  left: string;
  top: string;
  opacity: number;
  shrinking: boolean;
}

function measureTargetCenter(
  stageEl: HTMLElement | null,
  targetEl: HTMLElement | null,
  offset = { x: 0, y: 0 }
): { left: number; top: number } | null {
  if (!stageEl || !targetEl) return null;
  const sr = stageEl.getBoundingClientRect();
  const tr = targetEl.getBoundingClientRect();
  const scale = sr.width / 688 || 1;
  return {
    left: (tr.left - sr.left + tr.width / 2) / scale + offset.x,
    top: (tr.top - sr.top + tr.height / 2) / scale + offset.y,
  };
}

const OnboardingDialog: React.FC = () => {
  const { settings, completeOnboarding } = useApp();

  const [slide, setSlide] = useState(0);
  const [exitingLeft, setExitingLeft] = useState<number | null>(null);
  const [scale, setScale] = useState(1);

  // Act 01 state
  const [scene, setScene] = useState(0);
  const [act1Restart, setAct1Restart] = useState<{ startIdx: number; rev: number }>({
    startIdx: 0,
    rev: 0,
  });

  // Act 02 state
  const [cfIdx, setCfIdx] = useState(0);
  const [cfDealing, setCfDealing] = useState(false);
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [skipNudgeId, setSkipNudgeId] = useState<string | null>(null);
  const [pressedAct, setPressedAct] = useState<{ cardId: string; kind: 'no' | 'yes' } | null>(null);
  const [pillBump, setPillBump] = useState(false);
  const [flyTokens, setFlyTokens] = useState<FlyToken[]>([]);
  const [p2Cursor, setP2Cursor] = useState<CursorState>({
    left: 344,
    top: 352,
    visible: false,
    tapping: false,
  });

  // Act 03 state
  const [s3DrawRoute, setS3DrawRoute] = useState(false);
  const [s3Stop0Visible, setS3Stop0Visible] = useState(false);
  const [s3ConnVisible, setS3ConnVisible] = useState(false);
  const [s3Stop1Visible, setS3Stop1Visible] = useState(false);
  const [s3ShowClash, setS3ShowClash] = useState(false);
  const [s3ClashPulse, setS3ClashPulse] = useState(false);
  const [s3Resolved, setS3Resolved] = useState<'tea' | 'pottery' | null>(null);
  const [s3PressedBtn, setS3PressedBtn] = useState<'tea' | 'pottery' | null>(null);
  const [dropTokens, setDropTokens] = useState<DropToken[]>([]);
  const [p3Cursor, setP3Cursor] = useState<CursorState>({
    left: 344,
    top: 352,
    visible: false,
    tapping: false,
  });
  const s3AltRef = useRef(0);

  // Act 04 state
  const [moment, setMoment] = useState(0);
  const [p4PreEnter, setP4PreEnter] = useState(false);
  const [act4Restart, setAct4Restart] = useState<{ startMoment: number; rev: number }>({
    startMoment: 0,
    rev: 0,
  });

  // Act 05 state
  const [p5PreEnter, setP5PreEnter] = useState(false);
  const [mapsKey, setMapsKey] = useState('');
  const [showMapsKey, setShowMapsKey] = useState(false);
  const [inbox, setInbox] = useState(() => settings.emailCompanion.email);

  const backdropRef = useRef<HTMLDivElement>(null);
  const p2StageRef = useRef<HTMLDivElement>(null);
  const p3StageRef = useRef<HTMLDivElement>(null);
  const tokenCounterRef = useRef(1);

  const isReducedMotion = useCallback(() => {
    return (
      settings.reducedMotion ||
      (typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    );
  }, [settings.reducedMotion]);

  const goToSlide = useCallback((next: number) => {
    setSlide((prev) => {
      if (next < 0 || next >= SLIDE_COUNT || next === prev) return prev;
      setExitingLeft(next > prev ? prev : null);
      return next;
    });
  }, []);

  const handleFinish = useCallback(() => {
    completeOnboarding({ mapsKey, inbox });
  }, [completeOnboarding, mapsKey, inbox]);

  const handleSkip = useCallback(() => {
    completeOnboarding();
  }, [completeOnboarding]);

  // Preload onboarding photos cleanly once mounted
  useEffect(() => {
    const imgs = Object.values(PHOTO).map((src) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      return img;
    });
    return () => {
      imgs.forEach((img) => {
        img.onload = null;
        img.onerror = null;
      });
    };
  }, []);

  // Responsive viewport scaling with zero-frame guard
  useEffect(() => {
    const el = backdropRef.current;
    if (!el) return;

    const recalc = () => {
      const rect = el.getBoundingClientRect();
      const vw = rect.width || window.innerWidth || document.documentElement.clientWidth;
      const vh = rect.height || window.innerHeight || document.documentElement.clientHeight;
      if (vw < 120 || vh < 120) return;

      const w = vw - 48;
      const h = vh - 48;
      const maxScale = vw >= 1680 && vh >= 1020 ? 1.14 : 1;
      const next = Math.max(0.35, Math.min(maxScale, w / 760, h / 642));
      setScale(next);
    };

    recalc();
    const raf = window.requestAnimationFrame(recalc);
    window.addEventListener('resize', recalc);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(recalc);
      observer.observe(el);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', recalc);
      observer?.disconnect();
    };
  }, []);

  // Keyboard navigation (Escape skips, Left/Right moves slides when not typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleSkip();
        return;
      }
      if ((e.target as HTMLElement | null)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight') goToSlide(Math.min(SLIDE_COUNT - 1, slide + 1));
      if (e.key === 'ArrowLeft') goToSlide(Math.max(0, slide - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slide, goToSlide, handleSkip]);

  // Act 01 choreography: auto-glide Kyoto -> Dolomites -> Big Sur -> Act 02
  useEffect(() => {
    if (slide !== 0) return;
    let cancelled = false;
    const timers: number[] = [];
    const wait = (ms: number) =>
      new Promise<boolean>((resolve) => {
        const id = window.setTimeout(() => resolve(!cancelled), ms);
        timers.push(id);
      });

    const startIdx = act1Restart.startIdx;
    setScene(startIdx);

    if (!isReducedMotion()) {
      void (async () => {
        const len = HERO_SCENES.length;
        for (let step = 0; step < len; step += 1) {
          const dwell = step === 0 ? 2100 : 1800;
          if (!(await wait(dwell))) return;
          if (step < len - 1) {
            setScene((startIdx + step + 1) % len);
          }
        }
        if (!cancelled) goToSlide(1);
      })();
    }

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [slide, act1Restart, isReducedMotion, goToSlide]);

  // Act 02 choreography: deal -> skip Market -> heart Moss, Pottery, Wagashi -> Act 03
  useEffect(() => {
    if (slide !== 1) return;
    let cancelled = false;
    const timers: number[] = [];
    const wait = (ms: number) =>
      new Promise<boolean>((resolve) => {
        const id = window.setTimeout(() => resolve(!cancelled), ms);
        timers.push(id);
      });
    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
      timers.push(id);
    };

    if (isReducedMotion()) {
      setCfDealing(false);
      setLikedIds(['moss', 'pottery']);
      setCfIdx(2);
      setSkipNudgeId(null);
      setPressedAct(null);
      setFlyTokens([]);
      setP2Cursor({ left: 344, top: 352, visible: false, tapping: false });
      return () => {
        cancelled = true;
        timers.forEach((id) => window.clearTimeout(id));
      };
    }

    const launchFly = (img: string) => {
      const id = tokenCounterRef.current++;
      setFlyTokens((prev) => [...prev, { id, img, go: false }]);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          if (!cancelled) {
            setFlyTokens((prev) => prev.map((t) => (t.id === id ? { ...t, go: true } : t)));
          }
        });
      });
      schedule(() => {
        setFlyTokens((prev) => prev.filter((t) => t.id !== id));
        setPillBump(true);
        schedule(() => setPillBump(false), 240);
      }, 520);
    };

    const moveToSelector = (selector: string) => {
      const stage = p2StageRef.current;
      const target = stage?.querySelector<HTMLElement>(selector) ?? null;
      const pt = measureTargetCenter(stage, target);
      if (pt) {
        setP2Cursor((cur) => ({ ...cur, left: pt.left, top: pt.top, visible: true }));
      }
    };

    setLikedIds([]);
    setCfIdx(0);
    setCfDealing(true);
    setSkipNudgeId(null);
    setPressedAct(null);
    setFlyTokens([]);
    setP2Cursor({ left: 344, top: 352, visible: false, tapping: false });

    void (async () => {
      if (!(await wait(90))) return;
      setCfDealing(false);

      // Beat 1: Dismiss Higashiyama Market
      if (!(await wait(640))) return;
      moveToSelector('[data-ob-no="market"]');

      if (!(await wait(520))) return;
      setP2Cursor((cur) => ({ ...cur, tapping: true }));
      setPressedAct({ cardId: 'market', kind: 'no' });
      setSkipNudgeId('market');

      if (!(await wait(240))) return;
      setP2Cursor((cur) => ({ ...cur, tapping: false }));
      setPressedAct(null);
      setSkipNudgeId(null);
      setCfIdx(1);

      // Beat 2: Heart Morning Moss Garden (#1)
      if (!(await wait(480))) return;
      moveToSelector('[data-ob-yes="moss"]');

      if (!(await wait(500))) return;
      setP2Cursor((cur) => ({ ...cur, tapping: true }));
      setLikedIds(['moss']);
      setPressedAct({ cardId: 'moss', kind: 'yes' });
      launchFly(KYOTO_CARDS[1].img);

      if (!(await wait(320))) return;
      setP2Cursor((cur) => ({ ...cur, tapping: false }));
      setPressedAct(null);
      setCfIdx(2);

      // Beat 3: Heart Kyoto Pottery Studio (#2)
      if (!(await wait(680))) return;
      moveToSelector('[data-ob-yes="pottery"]');
      setP2Cursor((cur) => ({ ...cur, tapping: true }));
      setLikedIds(['moss', 'pottery']);
      setPressedAct({ cardId: 'pottery', kind: 'yes' });
      launchFly(KYOTO_CARDS[2].img);

      if (!(await wait(320))) return;
      setP2Cursor((cur) => ({ ...cur, tapping: false }));
      setPressedAct(null);
      setCfIdx(3);

      // Beat 4: Heart Wagashi Atelier (#3)
      if (!(await wait(680))) return;
      moveToSelector('[data-ob-yes="wagashi"]');
      setP2Cursor((cur) => ({ ...cur, tapping: true }));
      setLikedIds(['moss', 'pottery', 'wagashi']);
      setPressedAct({ cardId: 'wagashi', kind: 'yes' });
      launchFly(KYOTO_CARDS[3].img);

      if (!(await wait(340))) return;
      setP2Cursor((cur) => ({ ...cur, tapping: false, visible: false }));
      setPressedAct(null);

      if (!(await wait(1250))) return;
      if (!cancelled) goToSlide(2);
    })();

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [slide, isReducedMotion, goToSlide]);

  // Act 03 choreography: drop photos -> route -> terracotta clash -> auto-resolve -> Act 04
  useEffect(() => {
    if (slide !== 2) return;
    let cancelled = false;
    const timers: number[] = [];
    const wait = (ms: number) =>
      new Promise<boolean>((resolve) => {
        const id = window.setTimeout(() => resolve(!cancelled), ms);
        timers.push(id);
      });
    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
      timers.push(id);
    };

    if (isReducedMotion()) {
      setS3DrawRoute(true);
      setS3Stop0Visible(true);
      setS3ConnVisible(true);
      setS3Stop1Visible(true);
      setS3ShowClash(true);
      setS3ClashPulse(false);
      setS3Resolved(null);
      setS3PressedBtn(null);
      setDropTokens([]);
      setP3Cursor({ left: 344, top: 352, visible: false, tapping: false });
      return () => {
        cancelled = true;
        timers.forEach((id) => window.clearTimeout(id));
      };
    }

    const targetChoice: 'tea' | 'pottery' = s3AltRef.current % 2 === 0 ? 'tea' : 'pottery';
    s3AltRef.current += 1;

    setS3DrawRoute(false);
    setS3Stop0Visible(false);
    setS3ConnVisible(false);
    setS3Stop1Visible(false);
    setS3ShowClash(false);
    setS3ClashPulse(false);
    setS3Resolved(null);
    setS3PressedBtn(null);
    setP3Cursor({ left: 344, top: 352, visible: false, tapping: false });

    const drops: DropToken[] = [
      { id: tokenCounterRef.current++, img: PHOTO.moss, left: '92%', top: '4%', opacity: 0, shrinking: false },
      { id: tokenCounterRef.current++, img: PHOTO.pottery, left: '92%', top: '4%', opacity: 0, shrinking: false },
    ];
    const dropTargets = [
      { left: `${(92 / 280) * 100}%`, top: `${(92 / 368) * 100}%` },
      { left: `${(132 / 280) * 100}%`, top: `${(192 / 368) * 100}%` },
    ];
    setDropTokens(drops);

    drops.forEach((tok, idx) => {
      schedule(() => {
        setDropTokens((prev) =>
          prev.map((d) =>
            d.id === tok.id
              ? { ...d, opacity: 1, left: dropTargets[idx].left, top: dropTargets[idx].top }
              : d
          )
        );
      }, 40 + idx * 140);
      schedule(() => {
        setDropTokens((prev) =>
          prev.map((d) => (d.id === tok.id ? { ...d, shrinking: true, opacity: 0 } : d))
        );
        schedule(() => {
          setDropTokens((prev) => prev.filter((d) => d.id !== tok.id));
        }, 300);
      }, 500 + idx * 140);
    });

    void (async () => {
      // Beat 2: Draw ink route & cascade timeline stops
      if (!(await wait(380))) return;
      setS3DrawRoute(true);
      if (!(await wait(120))) return;
      setS3Stop0Visible(true);
      if (!(await wait(140))) return;
      setS3ConnVisible(true);
      if (!(await wait(140))) return;
      setS3Stop1Visible(true);

      // Beat 3: Clash appears on map & trade-off card rises
      if (!(await wait(520))) return;
      setS3ShowClash(true);
      if (!(await wait(280))) return;
      setS3ClashPulse(true);

      // Beat 4: Ghost touch-ring glides onto Keep tea / Keep pottery & resolves live
      if (!(await wait(1150))) return;
      const stage = p3StageRef.current;
      const btnEl = stage?.querySelector<HTMLElement>(`[data-ob-cf="${targetChoice}"]`) ?? null;
      const startPt = measureTargetCenter(stage, btnEl, { x: 46, y: 34 });
      const endPt = measureTargetCenter(stage, btnEl);
      if (startPt && endPt) {
        setP3Cursor({ left: startPt.left, top: startPt.top, visible: true, tapping: false });
        if (!(await wait(60))) return;
        setP3Cursor({ left: endPt.left, top: endPt.top, visible: true, tapping: false });

        if (!(await wait(520))) return;
        setP3Cursor((cur) => ({ ...cur, tapping: true }));
        setS3PressedBtn(targetChoice);

        if (!(await wait(240))) return;
        setP3Cursor((cur) => ({ ...cur, tapping: false }));
        setS3PressedBtn(null);
        setS3ClashPulse(false);
        setS3ShowClash(false);
        setS3Resolved(targetChoice);

        if (!(await wait(360))) return;
        setP3Cursor((cur) => ({ ...cur, visible: false }));
      }

      if (!(await wait(1950))) return;
      if (!cancelled) goToSlide(3);
    })();

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [slide, isReducedMotion, goToSlide]);

  // Act 04 choreography: Before trip -> 07:30 Morning -> 13:20 On the way -> Act 05
  useEffect(() => {
    if (slide !== 3) return;
    let cancelled = false;
    const timers: number[] = [];
    const wait = (ms: number) =>
      new Promise<boolean>((resolve) => {
        const id = window.setTimeout(() => resolve(!cancelled), ms);
        timers.push(id);
      });

    const startMoment = act4Restart.startMoment;
    setMoment(startMoment);

    if (isReducedMotion()) {
      setP4PreEnter(false);
      return () => {
        cancelled = true;
        timers.forEach((id) => window.clearTimeout(id));
      };
    }

    setP4PreEnter(true);
    void (async () => {
      if (!(await wait(60))) return;
      setP4PreEnter(false);

      for (let m = startMoment; m < 3; m += 1) {
        setMoment(m);
        const dwell = m === 0 ? 2500 : m === 1 ? 2600 : 2700;
        if (!(await wait(dwell))) return;
      }
      if (!cancelled) goToSlide(4);
    })();

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [slide, act4Restart, isReducedMotion, goToSlide]);

  // Act 05 gentle entrance (stops calmly here — never auto-advances away)
  useEffect(() => {
    if (slide !== 4) return;
    if (isReducedMotion()) {
      setP5PreEnter(false);
      return;
    }
    setP5PreEnter(true);
    const id = window.setTimeout(() => setP5PreEnter(false), 60);
    return () => window.clearTimeout(id);
  }, [slide, isReducedMotion]);

  // Derived Act 02 data
  const likedCards = KYOTO_CARDS.filter((c) => likedIds.includes(c.id));

  // Derived Act 03 data
  const morningStop = KYOTO_CARDS[1];
  const midStop = s3Resolved === 'tea' ? KYOTO_CARDS[4] : KYOTO_CARDS[2];
  const s3IsRes = s3Resolved !== null;
  const ptMorning = { x: 92, y: 92 };
  const ptPottery = { x: 132, y: 192 };
  const ptTea = { x: 198, y: 122 };
  const ptLate = { x: 180, y: 290 };
  const ptMid = s3Resolved === 'tea' ? ptTea : ptPottery;
  const routePts = [ptMorning, ptMid, ptLate];
  const activeLabel = midStop.pinLabel;
  const labelW = Math.min(118, Math.max(82, activeLabel.length * 6.4 + 24));
  const isTeaPin = s3Resolved === 'tea';
  const labelX = isTeaPin
    ? Math.min(268 - labelW, ptMid.x - labelW / 2)
    : Math.min(268 - labelW, ptMid.x + 17);
  const labelY = isTeaPin ? ptMid.y - 38 : ptMid.y - 12;

  // Derived Act 04 photo
  const p4Photo =
    moment === 0
      ? { src: PHOTO.pottery, title: 'Kyoto · 3 days out', sub: 'Ready before takeoff' }
      : moment === 1
      ? { src: PHOTO.kyoto, title: 'Kyoto · Day 3', sub: 'Clear 14°C' }
      : { src: PHOTO.moss, title: 'Higashiyama', sub: 'Live · 13:20' };

  // Derived Act 05 status
  const mapsReady = Boolean(settings.googleMaps.apiKeySet || mapsKey.trim());
  const emailReady = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inbox.trim());

  const slideClass = (idx: number) =>
    `ob-slide${slide === idx ? ' active' : ''}${exitingLeft === idx && slide !== idx ? ' exit-left' : ''}`;

  return (
    <>
      <div className="ob-backdrop-scrim" aria-hidden="true" />
      <div className="ob-backdrop" ref={backdropRef}>
      <div
        className="ob-scale-stage"
        style={{ width: `${760 * scale}px`, height: `${642 * scale}px` }}
      >
        <section
          className="ob-card"
          lang="en"
          role="dialog"
          aria-modal="true"
          aria-label="LandiBot Onboarding"
          style={{ transform: `scale(${scale})` }}
        >
          <header className="ob-card-top">
            <div>
              {slide === 0 ? (
                <span className="ob-card-brand">LANDIBOT</span>
              ) : (
                <button
                  type="button"
                  className="ob-card-back"
                  onClick={() => goToSlide(slide - 1)}
                  aria-label="Previous step"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <line x1="13" y1="8" x2="3.5" y2="8" />
                    <polyline points="7.5,4 3.5,8 7.5,12" />
                  </svg>
                </button>
              )}
            </div>
            <button type="button" className="ob-skip-btn" onClick={handleSkip}>
              Skip
            </button>
          </header>

          <div className="ob-slides" aria-live="polite">
            {/* ====================================================
                01 · SPARK DESIRE
            ==================================================== */}
            <article className={slideClass(0)} aria-hidden={slide !== 0}>
              <div className="ob-slide-head">
                <h1 className="ob-slide-title">What does your perfect trip look like?</h1>
                <p className="ob-slide-claim">You pick. Landi plans.</p>
              </div>
              <div className="ob-stone-stage">
                <div className="ob-stone-inner ob-p1-wrap">
                  <div className="ob-p1-deck">
                    {HERO_SCENES.map((sc, i) => {
                      const len = HERO_SCENES.length;
                      const rel = (i - scene + len) % len;
                      const pos = rel === 0 ? 'pos-center' : rel === 1 ? 'pos-right' : 'pos-left';
                      return (
                        <div
                          key={sc.place}
                          className={`ob-p1-card ${pos}`}
                          onClick={() =>
                            setAct1Restart((prev) => ({ startIdx: i, rev: prev.rev + 1 }))
                          }
                        >
                          <img src={sc.img} alt="" style={{ objectPosition: sc.pos }} />
                          <div className="ob-p1-vignette">
                            <div className="ob-p1-preview-pill">
                              <span className="ob-p1-mini-stack">
                                {sc.thumbs.map((thumb, tIdx) => (
                                  <span key={tIdx}>
                                    <img src={thumb} alt="" />
                                  </span>
                                ))}
                              </span>
                              <span>{sc.pill}</span>
                            </div>
                            <span className="ob-p1-cap-en">{sc.place}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </article>

            {/* ====================================================
                02 · AUTO-DEMO OF SKIPPING & HEARTING
            ==================================================== */}
            <article className={slideClass(1)} aria-hidden={slide !== 1}>
              <div className="ob-slide-head">
                <h1 className="ob-slide-title">Just pick what you love.</h1>
              </div>
              <div className="ob-stone-stage">
                <div className="ob-stone-inner ob-p2-wrap" ref={p2StageRef}>
                  <div className="ob-p2-top-row">
                    <div className="ob-p2-city-meta">
                      <strong>Kyoto</strong>
                      <span>5 days · Sample</span>
                    </div>
                    <div className={`ob-p2-saved${pillBump ? ' bump' : ''}`}>
                      <div className="ob-p2-saved-thumbs">
                        {likedCards.slice(-3).map((c) => (
                          <span key={c.id} className="ob-p2-mini-av">
                            <img src={c.img} alt="" />
                          </span>
                        ))}
                      </div>
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="#141413">
                        <path d="M8 13.7S2.3 10 2.3 5.8A3.05 3.05 0 0 1 8 4.15a3.05 3.05 0 0 1 5.7 1.65C13.7 10 8 13.7 8 13.7z" />
                      </svg>
                      <span>{likedCards.length}</span>
                      <span className="ob-p2-saved-dot" />
                    </div>
                  </div>

                  <div className={`ob-p2-cf${cfDealing ? ' dealing' : ''}`}>
                    {KYOTO_CARDS.map((c, i) => {
                      const len = KYOTO_CARDS.length;
                      const rel = (i - cfIdx + len) % len;
                      const posMap: Record<number, string> = {
                        0: 'pos-0',
                        1: 'pos-r1',
                        2: 'pos-r2',
                        3: 'pos-l2',
                        4: 'pos-l1',
                      };
                      const pos = posMap[rel] ?? 'pos-r2';
                      const isLiked = likedIds.includes(c.id);
                      const isNoPressed = pressedAct?.cardId === c.id && pressedAct.kind === 'no';
                      const isYesPressed = pressedAct?.cardId === c.id && pressedAct.kind === 'yes';

                      return (
                        <div
                          key={c.id}
                          className={`ob-p2-card ${pos}${isLiked ? ' is-liked' : ''}${
                            skipNudgeId === c.id ? ' skip-nudge' : ''
                          }`}
                        >
                          <img src={c.img} alt="" />
                          <span className="ob-p2-pip">
                            <svg width="11" height="11" viewBox="0 0 16 16" fill="#141413">
                              <path d="M8 13.7S2.3 10 2.3 5.8A3.05 3.05 0 0 1 8 4.15a3.05 3.05 0 0 1 5.7 1.65C13.7 10 8 13.7 8 13.7z" />
                            </svg>
                          </span>
                          <div className="ob-p2-overlay">
                            <span
                              className={`ob-p2-act no${isNoPressed ? ' pressed' : ''}`}
                              data-ob-no={c.id}
                            >
                              <svg
                                width="13"
                                height="13"
                                viewBox="0 0 16 16"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                              >
                                <line x1="4" y1="4" x2="12" y2="12" />
                                <line x1="12" y1="4" x2="4" y2="12" />
                              </svg>
                            </span>
                            <div className="ob-p2-meta">
                              <strong>{c.title}</strong>
                              <span>{c.sub}</span>
                            </div>
                            <span
                              className={`ob-p2-act yes${isYesPressed ? ' pressed pop' : ''}`}
                              data-ob-yes={c.id}
                            >
                              <svg
                                width="14"
                                height="14"
                                viewBox="0 0 16 16"
                                fill={isLiked ? '#141413' : 'none'}
                                stroke="#141413"
                                strokeWidth="1.65"
                              >
                                <path d="M8 13.7S2.3 10 2.3 5.8A3.05 3.05 0 0 1 8 4.15a3.05 3.05 0 0 1 5.7 1.65C13.7 10 8 13.7 8 13.7z" />
                              </svg>
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {flyTokens.map((tok) => (
                    <div key={tok.id} className={`ob-fly-x${tok.go ? ' go' : ''}`}>
                      <div className="ob-fly-y">
                        <img src={tok.img} alt="" />
                      </div>
                    </div>
                  ))}

                  <div
                    className={`ob-demo-cursor${p2Cursor.visible ? ' visible' : ''}${
                      p2Cursor.tapping ? ' tapping' : ''
                    }`}
                    style={{ left: `${p2Cursor.left}px`, top: `${p2Cursor.top}px` }}
                    aria-hidden="true"
                  />
                </div>
              </div>
            </article>

            {/* ====================================================
                03 · ASSEMBLE -> LIVE CLASH -> AUTO-RESOLVE
            ==================================================== */}
            <article className={slideClass(2)} aria-hidden={slide !== 2}>
              <div className="ob-slide-head">
                <h1 className="ob-slide-title">Your favorites, turned into a trip.</h1>
              </div>
              <div className="ob-stone-stage">
                <div className="ob-stone-inner ob-p3-grid" ref={p3StageRef}>
                  <div className="ob-p3-left">
                    <div className="ob-p3-day-hdr">
                      <div className="ob-p3-day-title">
                        <strong>Kyoto</strong>
                        <span>Thu, Nov 19</span>
                      </div>
                      <span
                        className={`ob-p3-status-badge${
                          s3IsRes ? ' ok' : s3ShowClash ? ' clash' : ''
                        }`}
                      >
                        <span className="ob-p3-status-dot" />
                        <span>
                          {s3IsRes ? 'Fits cleanly' : s3ShowClash ? '1 timing clash' : 'Routing...'}
                        </span>
                      </span>
                    </div>

                    <div className="ob-p3-stops">
                      <div className={`ob-p3-stop-card${s3Stop0Visible ? '' : ' pre-enter'}`}>
                        <img className="ob-p3-stop-thumb" src={morningStop.img} alt="" />
                        <div className="ob-p3-stop-copy">
                          <strong>{morningStop.title}</strong>
                          <span>{morningStop.sub}</span>
                        </div>
                        <span className="ob-p3-stop-time">{morningStop.time}</span>
                      </div>

                      <div className={`ob-p3-connector${s3ConnVisible ? '' : ' pre-enter'}`}>
                        <span className="ob-p3-connector-bar" />
                        <span>15 min walk</span>
                      </div>

                      <div
                        className={`ob-p3-stop-card focused${
                          s3ShowClash && !s3IsRes ? ' clash-ring' : ''
                        }${s3Stop1Visible ? '' : ' pre-enter'}`}
                      >
                        <img className="ob-p3-stop-thumb" src={midStop.img} alt="" />
                        <div className="ob-p3-stop-copy">
                          <strong>{midStop.title}</strong>
                          <span>{midStop.sub}</span>
                        </div>
                        <span className="ob-p3-stop-time">{midStop.time}</span>
                      </div>
                    </div>

                    <div
                      className={`ob-p3-conflict${!s3ShowClash && !s3IsRes ? ' pre-enter' : ''}`}
                    >
                      <div className="ob-p3-cf-top">
                        <span
                          className={`ob-p3-cf-pill${s3IsRes ? ' resolved' : ''}${
                            s3ClashPulse ? ' pulse' : ''
                          }`}
                        >
                          {!s3IsRes
                            ? '35m transit · 20m late for tea'
                            : s3Resolved === 'tea'
                            ? '✓ Tea kept · fits cleanly'
                            : '✓ Pottery kept · fits cleanly'}
                        </span>
                        <span className="ob-p3-cf-note">
                          {!s3IsRes
                            ? 'Your call'
                            : s3Resolved === 'tea'
                            ? 'Pottery → Backups'
                            : 'Tea → Backups'}
                        </span>
                      </div>
                      <div className="ob-p3-cf-seg" role="radiogroup" aria-label="Conflict trade-off">
                        <button
                          type="button"
                          tabIndex={-1}
                          data-ob-cf="pottery"
                          className={`ob-p3-cf-btn${s3Resolved === 'pottery' ? ' active' : ''}${
                            s3PressedBtn === 'pottery' ? ' pressed' : ''
                          }`}
                        >
                          Keep pottery
                        </button>
                        <button
                          type="button"
                          tabIndex={-1}
                          data-ob-cf="tea"
                          className={`ob-p3-cf-btn${s3Resolved === 'tea' ? ' active' : ''}${
                            s3PressedBtn === 'tea' ? ' pressed' : ''
                          }`}
                        >
                          Keep tea
                        </button>
                        <button type="button" tabIndex={-1} className="ob-p3-cf-btn">
                          Decide for me
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="ob-p3-map">
                    <svg viewBox="0 0 280 368" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                      <rect width="280" height="368" fill="#ECEAE3" />
                      <rect x="148" y="34" width="96" height="86" rx="26" fill="#DFE4DA" />
                      <rect x="138" y="232" width="114" height="106" rx="28" fill="#DFE4DA" />
                      <path
                        d="M 248 0 L 280 0 L 280 368 L 236 368 C 228 286, 250 180, 248 0 Z"
                        fill="#E3E7DE"
                      />
                      <path
                        d="M 46 0 C 42 110, 56 232, 42 368 L 62 368 C 76 232, 62 110, 66 0 Z"
                        fill="#CCD8DF"
                      />
                      <g stroke="#F7F6F1" strokeWidth="2">
                        <line x1="0" y1="62" x2="280" y2="62" />
                        <line x1="0" y1="128" x2="280" y2="128" />
                        <line x1="0" y1="194" x2="280" y2="194" />
                        <line x1="0" y1="264" x2="280" y2="264" />
                        <line x1="0" y1="322" x2="280" y2="322" />
                        <line x1="108" y1="0" x2="108" y2="368" />
                        <line x1="176" y1="0" x2="176" y2="368" />
                        <line x1="238" y1="0" x2="238" y2="368" />
                      </g>
                      <line x1="0" y1="164" x2="280" y2="164" stroke="#FFFFFF" strokeWidth="4.5" />
                      <line x1="138" y1="0" x2="138" y2="368" stroke="#FFFFFF" strokeWidth="4" />
                      <g
                        fill="#91948C"
                        fontSize="9.5"
                        fontFamily="Inter, -apple-system, sans-serif"
                        letterSpacing="0.03em"
                      >
                        <text x="12" y="153">
                          Kamo
                        </text>
                        <text x="184" y="54">
                          Gion
                        </text>
                        <text x="210" y="160">
                          Higashiyama
                        </text>
                        <text x="200" y="308">
                          Kiyomizu
                        </text>
                      </g>

                      {s3DrawRoute && (
                        <g key={`route-${s3Resolved ?? 'clash'}`}>
                          <path
                            className="ob-p3-route-solid"
                            d={`M ${ptMorning.x} ${ptMorning.y} C 118 118, 124 152, ${ptMid.x} ${ptMid.y}`}
                            fill="none"
                            stroke="#141413"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                          <path
                            d={`M ${ptMid.x} ${ptMid.y} C 156 234, 168 262, ${ptLate.x} ${ptLate.y}`}
                            fill="none"
                            stroke="#141413"
                            strokeWidth="1.6"
                            strokeDasharray="4 4"
                            strokeLinecap="round"
                            opacity="0.55"
                          />
                          {s3ShowClash && !s3IsRes && (
                            <>
                              <path
                                className="ob-p3-clash-arc"
                                d={`M ${ptPottery.x} ${ptPottery.y} C 166 176, 184 152, ${ptTea.x} ${ptTea.y}`}
                                fill="none"
                                stroke="#A63A2B"
                                strokeWidth="2"
                                strokeLinecap="round"
                              />
                              <circle cx={ptTea.x} cy={ptTea.y} r="11" fill="#A63A2B" opacity="0.14" />
                              <circle cx={ptTea.x} cy={ptTea.y} r="5.5" fill="#A63A2B" />
                              <g className="ob-p3-pin-pill">
                                <rect
                                  x={ptTea.x - 42}
                                  y={ptTea.y - 32}
                                  width="84"
                                  height="22"
                                  rx="11"
                                  fill="#A63A2B"
                                />
                                <text
                                  x={ptTea.x}
                                  y={ptTea.y - 17.5}
                                  textAnchor="middle"
                                  fill="#FFFFFF"
                                  fontSize="10"
                                  fontWeight="600"
                                  fontFamily="Inter, -apple-system, sans-serif"
                                >
                                  Tea · 20m late
                                </text>
                              </g>
                            </>
                          )}
                          {routePts.map((pt, i) =>
                            i === 1 ? (
                              <g key={i}>
                                <circle
                                  className="ob-p3-halo"
                                  cx={pt.x}
                                  cy={pt.y}
                                  r="14"
                                  fill="#141413"
                                  opacity="0.14"
                                />
                                <circle cx={pt.x} cy={pt.y} r="6.5" fill="#141413" />
                              </g>
                            ) : (
                              <circle
                                key={i}
                                cx={pt.x}
                                cy={pt.y}
                                r="5.5"
                                fill="#FFFFFF"
                                stroke="#141413"
                                strokeWidth="1.7"
                              />
                            )
                          )}
                          <g className="ob-p3-pin-pill">
                            <rect
                              x={labelX}
                              y={labelY}
                              width={labelW}
                              height="24"
                              rx="12"
                              fill="#141413"
                            />
                            <text
                              x={labelX + labelW / 2}
                              y={labelY + 15.5}
                              textAnchor="middle"
                              fill="#FFFFFF"
                              fontSize="10.5"
                              fontWeight="500"
                              fontFamily="Inter, -apple-system, sans-serif"
                            >
                              {activeLabel}
                            </text>
                          </g>
                        </g>
                      )}
                    </svg>

                    {dropTokens.map((tok) => (
                      <div
                        key={tok.id}
                        className={`ob-map-drop-token${tok.shrinking ? ' shrinking' : ''}`}
                        style={{ left: tok.left, top: tok.top, opacity: tok.opacity }}
                      >
                        <img src={tok.img} alt="" />
                      </div>
                    ))}
                  </div>

                  <div
                    className={`ob-demo-cursor${p3Cursor.visible ? ' visible' : ''}${
                      p3Cursor.tapping ? ' tapping' : ''
                    }`}
                    style={{ left: `${p3Cursor.left}px`, top: `${p3Cursor.top}px` }}
                    aria-hidden="true"
                  />
                </div>
              </div>
            </article>

            {/* ====================================================
                04 · 3-CHAPTER WHOLE JOURNEY
            ==================================================== */}
            <article className={slideClass(3)} aria-hidden={slide !== 3}>
              <div className="ob-slide-head">
                <h1 className="ob-slide-title">With you, all the way.</h1>
              </div>
              <div className="ob-stone-stage">
                <div className="ob-p4-stage-bg" aria-hidden="true">
                  <svg viewBox="0 0 688 400" preserveAspectRatio="xMidYMid slice">
                    <path
                      d="M 94 0 C 86 120, 112 250, 92 400 L 122 400 C 142 250, 116 120, 124 0 Z"
                      fill="#CCD8DF"
                      opacity="0.65"
                    />
                    <g stroke="#FFFFFF" strokeWidth="2" opacity="0.7">
                      <line x1="0" y1="96" x2="688" y2="96" />
                      <line x1="0" y1="210" x2="688" y2="210" />
                      <line x1="0" y1="316" x2="688" y2="316" />
                      <line x1="210" y1="0" x2="210" y2="400" />
                      <line x1="480" y1="0" x2="480" y2="400" />
                    </g>
                    <path
                      d="M 106 86 C 188 124, 242 204, 198 312"
                      fill="none"
                      stroke="#141413"
                      strokeWidth="1.6"
                      strokeDasharray="4 5"
                      opacity="0.28"
                    />
                  </svg>
                </div>

                <div className="ob-stone-inner ob-p4-wrap">
                  <div className="ob-p4-arc-nav" role="tablist" aria-label="Journey companion moments">
                    {[
                      { idx: 0, label: 'Before trip' },
                      { idx: 1, label: '07:30 Morning' },
                      { idx: 2, label: '13:20 On the way' },
                    ].map((tab) => (
                      <button
                        key={tab.idx}
                        type="button"
                        role="tab"
                        aria-selected={moment === tab.idx}
                        className={`ob-p4-arc-btn${moment === tab.idx ? ' active' : ''}`}
                        onClick={() =>
                          setAct4Restart((prev) => ({ startMoment: tab.idx, rev: prev.rev + 1 }))
                        }
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className={`ob-split-folio${p4PreEnter ? ' pre-enter' : ''}`}>
                    <div className="ob-split-photo">
                      <img
                        key={p4Photo.src}
                        src={p4Photo.src}
                        alt=""
                        style={{ objectPosition: 'center 50%' }}
                      />
                      <div className="ob-split-photo-veil">
                        <span className="ob-split-photo-title">{p4Photo.title}</span>
                        <span className="ob-split-photo-sub">{p4Photo.sub}</span>
                      </div>
                    </div>

                    <div className="ob-split-body" key={moment}>
                      {moment === 0 && (
                        <>
                          <div>
                            <div className="ob-p4-meta-top">
                              <span className="ob-p4-from">
                                <svg
                                  width="13"
                                  height="13"
                                  viewBox="0 0 16 16"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.6"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <polyline points="3.5,8.5 6.5,11.5 12.5,4.5" />
                                </svg>
                                <span>Pre-trip check</span>
                              </span>
                              <span>Nov 16</span>
                            </div>
                            <div className="ob-p4-greet">Bookings &amp; weather checked.</div>
                            <div className="ob-p4-list">
                              <div className="ob-p4-row" style={{ animationDelay: '40ms' }}>
                                <span className="ob-p4-chk">✓</span>
                                <strong>Kyoto Pottery Studio</strong>
                                <span>Confirmed 14:00</span>
                              </div>
                              <div className="ob-p4-row" style={{ animationDelay: '120ms' }}>
                                <span className="ob-p4-chk">✓</span>
                                <strong>Higashiyama Machiya</strong>
                                <span>Check-in 15:00</span>
                              </div>
                              <div className="ob-p4-row" style={{ animationDelay: '200ms' }}>
                                <span className="ob-p4-chk pending">•</span>
                                <strong>Light showers Thu eve</strong>
                                <span>Pack an umbrella</span>
                              </div>
                            </div>
                          </div>
                          <div className="ob-p4-foot">
                            <span className="ob-p4-status-dot" />
                            <span>One place for bookings &amp; prep</span>
                          </div>
                        </>
                      )}

                      {moment === 1 && (
                        <>
                          <div>
                            <div className="ob-p4-meta-top">
                              <span className="ob-p4-from">
                                <svg
                                  width="13"
                                  height="13"
                                  viewBox="0 0 16 16"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <rect x="2" y="3.5" width="12" height="9" rx="1.8" />
                                  <polyline points="2.5,4.2 8,8.6 13.5,4.2" />
                                </svg>
                                <span>Morning brief</span>
                              </span>
                              <span>07:30 · Kyoto</span>
                            </div>
                            <div className="ob-p4-greet">Good morning. Today is set.</div>
                            <div className="ob-p4-list">
                              {[
                                { t: '10:00', name: 'Morning Moss Garden', h: '12m walk' },
                                { t: '14:00', name: 'Kyoto Pottery Studio', h: 'Buffer kept' },
                                { t: '16:30', name: 'Wagashi Atelier', h: '8m walk' },
                              ].map((r, i) => (
                                <div
                                  key={r.t}
                                  className="ob-p4-row"
                                  style={{ animationDelay: `${40 + i * 80}ms` }}
                                >
                                  <time>{r.t}</time>
                                  <strong>{r.name}</strong>
                                  <span>{r.h}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div className="ob-p4-foot">
                            <span className="ob-p4-status-dot" />
                            <span>Quiet unless plans shift</span>
                          </div>
                        </>
                      )}

                      {moment === 2 && (
                        <>
                          <div>
                            <div className="ob-p4-meta-top">
                              <span className="ob-p4-from">
                                <svg
                                  width="13"
                                  height="13"
                                  viewBox="0 0 16 16"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                >
                                  <circle cx="8" cy="8" r="6" />
                                  <polyline points="8,4.8 8,8.2 10.4,9.6" />
                                </svg>
                                <span>Time to head out</span>
                              </span>
                              <span>13:20 · Kyoto</span>
                            </div>
                            <div className="ob-p4-greet">Leave in 15 min for Pottery Studio.</div>
                            <div className="ob-p4-live-card">
                              <div className="ob-p4-live-top">
                                <span className="ob-p4-live-dest">Kyoto Pottery Studio</span>
                                <span className="ob-p4-live-eta">7m buffer</span>
                              </div>
                              <div className="ob-p4-live-route">
                                <span>13:35</span>
                                <span className="ob-p4-live-line" />
                                <span>18 min walk · via Ninenzaka</span>
                                <span className="ob-p4-live-line" />
                                <span>13:53</span>
                              </div>
                            </div>
                          </div>
                          <div className="ob-p4-foot">
                            <span className="ob-p4-status-dot" />
                            <span>No delays along your route</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </article>

            {/* ====================================================
                05 · CONNECT MAPS & EMAIL (OPTIONAL GLOBAL SETUP)
            ==================================================== */}
            <article className={slideClass(4)} aria-hidden={slide !== 4}>
              <div className="ob-slide-head">
                <h1 className="ob-slide-title">Connect Maps &amp; email.</h1>
                <p className="ob-slide-claim">Change anytime in Settings</p>
              </div>
              <div className="ob-stone-stage">
                <div className={`ob-p5-canvas${p5PreEnter ? ' pre-enter' : ''}`}>
                  <div className="ob-p5-stack">
                    <section
                      className={`ob-p5-card${mapsReady ? ' ready' : ''}`}
                      aria-label="Google Maps API"
                    >
                      <div className="ob-p5-head">
                        <div className="ob-p5-id">
                          <span className="ob-p5-ico" aria-hidden="true">
                            <svg
                              width="15"
                              height="15"
                              viewBox="0 0 16 16"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M8 14s4.5-4.1 4.5-7.6A4.5 4.5 0 1 0 3.5 6.4C3.5 9.9 8 14 8 14z" />
                              <circle cx="8" cy="6.3" r="1.4" />
                            </svg>
                          </span>
                          <div className="ob-p5-copy">
                            <label className="ob-p5-title" htmlFor="ob-maps-key">
                              Google Maps API
                            </label>
                            <span className="ob-p5-desc">
                              Live maps, opening hours &amp; transit times
                            </span>
                          </div>
                        </div>
                        <span className="ob-p5-status">
                          <i />
                          <span>{mapsKey.trim() ? 'Ready to save' : mapsReady ? 'Saved' : 'Optional'}</span>
                        </span>
                      </div>

                      <div className="ob-p5-inp-wrap">
                        <input
                          id="ob-maps-key"
                          type={showMapsKey ? 'text' : 'password'}
                          className="ob-p5-inp has-eye"
                          value={mapsKey}
                          onChange={(e) => setMapsKey(e.target.value)}
                          placeholder={settings.googleMaps.apiKeySet ? "Saved · leave blank to keep" : "Paste API key (AIzaSy...)"}
                          autoComplete="off"
                        />
                        <button
                          type="button"
                          className="ob-p5-eye"
                          onClick={() => setShowMapsKey((v) => !v)}
                          aria-label={showMapsKey ? 'Hide API key' : 'Show API key'}
                        >
                          <svg
                            width="15"
                            height="15"
                            viewBox="0 0 16 16"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M1.5 8s2.4-4 6.5-4 6.5 4 6.5 4-2.4 4-6.5 4-6.5-4-6.5-4z" />
                            <circle cx="8" cy="8" r="1.8" />
                          </svg>
                        </button>
                      </div>
                    </section>

                    <section
                      className={`ob-p5-card${emailReady ? ' ready' : ''}`}
                      aria-label="Email companion"
                    >
                      <div className="ob-p5-head">
                        <div className="ob-p5-id">
                          <span className="ob-p5-ico" aria-hidden="true">
                            <svg
                              width="15"
                              height="15"
                              viewBox="0 0 16 16"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <rect x="2" y="3.5" width="12" height="9" rx="1.8" />
                              <polyline points="2.5,4.2 8,8.6 13.5,4.2" />
                            </svg>
                          </span>
                          <div className="ob-p5-copy">
                            <label className="ob-p5-title" htmlFor="ob-email-inbox">
                              Email companion
                            </label>
                            <span className="ob-p5-desc">Morning briefs &amp; timing nudges</span>
                          </div>
                        </div>
                        <span className="ob-p5-status">
                          <i />
                          <span>{emailReady ? 'Saved' : 'Optional'}</span>
                        </span>
                      </div>

                      <input
                        id="ob-email-inbox"
                        type="email"
                        className="ob-p5-inp"
                        value={inbox}
                        onChange={(e) => setInbox(e.target.value)}
                        placeholder="you@example.com"
                        autoComplete="off"
                      />
                    </section>
                  </div>
                </div>
              </div>
            </article>
          </div>

          <nav className="ob-pagination" aria-label="Onboarding steps">
            {[0, 1, 2, 3, 4].map((idx) => (
              <button
                key={idx}
                type="button"
                className={`ob-dot${slide === idx ? ' active' : ''}`}
                aria-label={`Step ${idx + 1}`}
                aria-current={slide === idx ? 'step' : undefined}
                onClick={() => goToSlide(idx)}
              />
            ))}
          </nav>

          <button
            type="button"
            className="ob-cta-btn"
            onClick={() => {
              if (slide < SLIDE_COUNT - 1) goToSlide(slide + 1);
              else handleFinish();
            }}
          >
            {slide === SLIDE_COUNT - 1 ? 'Start my trip →' : 'Continue'}
          </button>
        </section>
      </div>
    </div>
    </>
  );
};

export const OnboardingModal: React.FC = () => {
  const { onboardingOpen } = useApp();
  if (!onboardingOpen) return null;
  return <OnboardingDialog />;
};
