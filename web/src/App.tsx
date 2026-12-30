import { createI18n } from './i18n/format';
import { normalizeLocale } from './i18n/locale';
import React, { useLayoutEffect, useState } from 'react';
import { BookingsPrepPopover } from './components/BookingsPrepPopover';
import { CardDetailModal } from './components/CardDetailModal';
import { ConfirmAndEmailModal } from './components/ConfirmAndEmailModal';
import { GlobalMenuPopover } from './components/GlobalMenuPopover';
import { OnboardingModal } from './components/OnboardingModal';
import { OrderVerifyModal } from './components/OrderVerifyModal';
import { SavedAlternativesPopover } from './components/SavedAlternativesPopover';
import { AiWaitingScreen } from './screens/AiWaitingScreen';
import { ConflictScreen } from './screens/ConflictScreen';
import { EntranceStackScreen } from './screens/EntranceStackScreen';
import { ExploreCoverflowScreen } from './screens/ExploreCoverflowScreen';
import { ExploreGridScreen } from './screens/ExploreGridScreen';
import { ItineraryScreen } from './screens/ItineraryScreen';
import { NewTripScreen } from './screens/NewTripScreen';
import { PlanningTransitionScreen } from './screens/PlanningTransitionScreen';
import { AppProvider, useApp } from './store/useAppStore';

const AppShell: React.FC = () => {
  const { screen, toastMessage, i18n } = useApp();
  useLayoutEffect(() => {
    document.documentElement.lang = i18n.locale;
    document.title = 'LandiBot — ' + i18n.t('旅行规划');
  }, [i18n]);
  const [itineraryPopover, setItineraryPopover] = useState<
    'none' | 'bookings' | 'saved' | 'confirm'
  >('none');
  const [exploreSavedOpen, setExploreSavedOpen] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<{
    dayIndex: number;
    visitId: string;
    stopTitle: string;
  } | null>(null);
  const [addDayTarget, setAddDayTarget] = useState<{
    dayIndex: number;
    dateLabel: string;
  } | null>(null);

  const renderScreen = () => {
    switch (screen) {
      case 'new-trip':
        return <NewTripScreen />;
      case 'ai-waiting':
        return <AiWaitingScreen />;
      case 'entrance-stack':
      case 'explore-coverflow':
        return (
          <>
            {/* Keep Coverflow mounted at stable tree slot so EntranceStack dissolves seamlessly with 0 DOM rebuild */}
            <ExploreCoverflowScreen onOpenSaved={() => setExploreSavedOpen(true)} />
            {screen === 'entrance-stack' && <EntranceStackScreen />}
          </>
        );
      case 'explore-grid':
        return <ExploreGridScreen onOpenSaved={() => setExploreSavedOpen(true)} />;
      case 'conflict':
        return <ConflictScreen />;
      case 'planning-transition':
        return <PlanningTransitionScreen />;
      case 'itinerary':
        return (
          <ItineraryScreen
            activePopover={itineraryPopover}
            onTogglePopover={(pop) => {
              setReplaceTarget(null);
              setAddDayTarget(null);
              setItineraryPopover(pop);
            }}
            onStartReplace={(target) => {
              setAddDayTarget(null);
              setReplaceTarget(target);
              setItineraryPopover('saved');
            }}
            onStartAddToDay={(target) => {
              setReplaceTarget(null);
              setAddDayTarget(target);
              setItineraryPopover('saved');
            }}
          />
        );
      default:
        return <NewTripScreen />;
    }
  };

  const savedOpen =
    (screen === 'itinerary' && itineraryPopover === 'saved') ||
    ((screen === 'explore-coverflow' || screen === 'explore-grid') && exploreSavedOpen);

  return (
    <>
      {renderScreen()}

      {/* Unified Top-Left Global Menu (Screen 11: Trips + New Trip + Settings) */}
      <GlobalMenuPopover />

      {/* Blurred-Backdrop Expanded Card Detail (Screen 05) */}
      <CardDetailModal />

      {/* Lightweight In-Place Popovers & Modals */}
      <BookingsPrepPopover
        open={screen === 'itinerary' && itineraryPopover === 'bookings'}
        onClose={() => setItineraryPopover('none')}
      />

      <SavedAlternativesPopover
        open={savedOpen}
        replaceTarget={replaceTarget}
        addDayTarget={addDayTarget}
        onClose={() => {
          setReplaceTarget(null);
          setAddDayTarget(null);
          setItineraryPopover('none');
          setExploreSavedOpen(false);
        }}
      />

      <ConfirmAndEmailModal
        open={screen === 'itinerary' && itineraryPopover === 'confirm'}
        onClose={() => setItineraryPopover('none')}
      />

      <OrderVerifyModal />

      {/* First-Run Onboarding Modal (Blurred Live Home Backdrop) */}
      <OnboardingModal />

      {toastMessage && (
        <div className="landi-toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </>
  );
};

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('[LandiBot] Render boundary caught error:', error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      const { t } = createI18n(normalizeLocale(document.documentElement.lang));
      return (
        <main
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 14,
            background: '#F9F8F6',
            color: '#141413',
            padding: 32,
            textAlign: 'center',
          }}
        >
          <p style={{ fontSize: 16, fontWeight: 500, margin: 0 }}>{t('页面状态需要刷新同步')}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              height: 38,
              padding: '0 20px',
              borderRadius: 999,
              background: '#141413',
              color: '#FFFFFF',
              fontSize: 13,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            {t('刷新页面')}
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => (
  <AppErrorBoundary>
    <AppProvider>
      <AppShell />
    </AppProvider>
  </AppErrorBoundary>
);

export default App;
