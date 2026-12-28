import React, { Suspense, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext';
import { VIEW_VARIANTS } from './utils/motionPresets';
import { MidiProvider } from './context/MidiContext';
import { Navbar } from './components/Navbar';
import { SnackbarNotification } from './components/SnackbarNotification';
import { OfflineIndicator } from './components/OfflineIndicator';
import { LoginPage } from './components/LoginPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MelobookLogo } from './components/MelobookLogo';
import { UpdateBanner } from './components/UpdateBanner';
import { SyncCapBanner } from './components/SyncCapBanner';
import { IOSInstallGuideModal } from './components/IOSInstallGuideModal';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { PendingJoinGroupModal } from './components/PendingJoinGroupModal';
import { EdgeSwipeBack } from './components/EdgeSwipeBack';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { loadFontsForTypography } from './utils/googleFonts';
import { MediaPlayerProvider } from './context/MediaPlayerContext';
import { LocalSyncProvider } from './context/LocalSyncContext';
import { LocalSyncModal } from './components/LocalSyncModal';
import { LinkedBpmConflictModal } from './components/LinkedBpmConflictModal';

const SongList = lazyWithRetry(() => import('./components/SongList').then(m => ({ default: m.SongList })));
const SetlistsView = lazyWithRetry(() => import('./components/SetlistsView').then(m => ({ default: m.SetlistsView })));
const SongReader = lazyWithRetry(() => import('./components/SongReader').then(m => ({ default: m.SongReader })));
const SongEditor = lazyWithRetry(() => import('./components/SongEditor').then(m => ({ default: m.SongEditor })));
const GroupManager = lazyWithRetry(() => import('./components/GroupManager').then(m => ({ default: m.GroupManager })));
const SettingsView = lazyWithRetry(() => import('./components/SettingsView').then(m => ({ default: m.SettingsView })));
const Tuner = lazyWithRetry(() => import('./components/Tuner').then(m => ({ default: m.Tuner })));
const AuthModal = lazyWithRetry(() => import('./components/AuthModal').then(m => ({ default: m.AuthModal })));
const MiniPianoPopup = lazyWithRetry(() => import('./components/MiniPianoPopup').then(m => ({ default: m.MiniPianoPopup })));
const MetronomePopup = lazyWithRetry(() => import('./components/MetronomePopup').then(m => ({ default: m.MetronomePopup })));
const PresentationDisplay = lazyWithRetry(() => import('./components/PresentationDisplay').then(m => ({ default: m.PresentationDisplay })));
const PresentationManager = lazyWithRetry(() => import('./components/PresentationManager').then(m => ({ default: m.PresentationManager })));
const RoadmapView = lazyWithRetry(() => import('./components/RoadmapView').then(m => ({ default: m.RoadmapView })));
const ChangelogView = lazyWithRetry(() => import('./components/ChangelogView').then(m => ({ default: m.ChangelogView })));
const PlanningManager = lazyWithRetry(() => import('./components/PlanningManager').then(m => ({ default: m.PlanningManager })));
const MembersDirectory = lazyWithRetry(() => import('./components/MembersDirectory').then(m => ({ default: m.MembersDirectory })));
const SuperAdminView = lazyWithRetry(() => import('./components/SuperAdminView').then(m => ({ default: m.SuperAdminView })));
const MemberDashboard = lazyWithRetry(() => import('./components/MemberDashboard').then(m => ({ default: m.MemberDashboard })));

const viewVariants = VIEW_VARIANTS;

const ViewLoadingFallback: React.FC = () => (
  <div className="min-h-[60vh] w-full flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-gray-400">
    <div className="p-2.5 rounded-2xl bg-white dark:bg-[#141417] border border-slate-200 dark:border-[#222225] shadow-md">
      <MelobookLogo className="w-8 h-8 animate-pulse" />
    </div>
    <div className="text-xs">Chargement de la vue...</div>
  </div>
);

const AppContent: React.FC = () => {
  const {
    activeTab,
    isGuest,
    isRegieOnly,
    canAccessRepertoire,
    canAccessSetlistsView,
    canAccessPlanning,
    canAccessMembers,
    canAccessStage,
    canAccessProjection,
    canAccessTools,
    canAccessGroupsView,
    canManageSongs,
    canAccessSettings,
    isSuperAdmin,
    isAuthModalOpen,
    isPianoOpen,
    setIsPianoOpen,
    isMetronomeOpen,
    setIsMetronomeOpen,
    isTunerOpen,
    setIsTunerOpen,
    selectedSong,
    displaySettings
  } = useApp();

  useEffect(() => {
    const typo = displaySettings.typography;
    const titleFont = typo.titleFont || 'Outfit';
    const bodyFont = typo.bodyFont || 'Inter';
    loadFontsForTypography(titleFont, bodyFont, typo.customGoogleFonts);
    document.documentElement.style.setProperty('--font-title', `'${titleFont}', sans-serif`);
    document.documentElement.style.setProperty('--font-body', `'${bodyFont}', sans-serif`);
  }, [displaySettings.typography]);

  // Mount tool/auth modals on first open and keep mounted for exit animations
  const [mountedModals, setMountedModals] = useState({
    auth: isAuthModalOpen,
    piano: isPianoOpen,
    metronome: isMetronomeOpen,
    tuner: isTunerOpen
  });

  useEffect(() => {
    setMountedModals((prev) => {
      if (
        (prev.auth || !isAuthModalOpen) &&
        (prev.piano || !isPianoOpen) &&
        (prev.metronome || !isMetronomeOpen) &&
        (prev.tuner || !isTunerOpen)
      ) {
        return prev;
      }
      return {
        auth: prev.auth || isAuthModalOpen,
        piano: prev.piano || isPianoOpen,
        metronome: prev.metronome || isMetronomeOpen,
        tuner: prev.tuner || isTunerOpen
      };
    });
  }, [isAuthModalOpen, isPianoOpen, isMetronomeOpen, isTunerOpen]);

  useEffect(() => {
    if (!canAccessTools) return;
    const handleToolShortcut = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey) return;
      if (!e.altKey && !e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName.toUpperCase();
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return;
      }
      if (document.querySelector('[data-app-select-portal="true"]')) return;
      const key = e.key.toLowerCase();
      if (key === 'm') {
        e.preventDefault();
        setIsPianoOpen(false);
        setIsTunerOpen(false);
        setIsMetronomeOpen(prev => !prev);
      } else if (key === 'p') {
        e.preventDefault();
        setIsMetronomeOpen(false);
        setIsTunerOpen(false);
        setIsPianoOpen(prev => !prev);
      } else if (key === 't') {
        e.preventDefault();
        setIsMetronomeOpen(false);
        setIsPianoOpen(false);
        setIsTunerOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleToolShortcut);
    return () => window.removeEventListener('keydown', handleToolShortcut);
  }, [canAccessTools, setIsMetronomeOpen, setIsPianoOpen, setIsTunerOpen]);

  const renderMainView = () => {
    if (activeTab === 'roadmap') return <RoadmapView />;
    if (activeTab === 'changelog') return <ChangelogView />;
    if (!isGuest && activeTab === 'superadmin' && isSuperAdmin) return <SuperAdminView />;
    if (!isGuest && isRegieOnly) {
      if (activeTab === 'dashboard') return <MemberDashboard />;
      if (activeTab === 'planning') return <PlanningManager />;
      if (activeTab === 'members') return <MembersDirectory />;
      return <PresentationManager />;
    }
    if (!isGuest && activeTab === 'dashboard') return <MemberDashboard />;
    if (activeTab === 'repertoire' && canAccessRepertoire) return <SongList />;
    if (activeTab === 'setlists' && canAccessSetlistsView) return <SetlistsView />;
    if (activeTab === 'planning' && canAccessPlanning) return <PlanningManager />;
    if (activeTab === 'members' && canAccessMembers) return <MembersDirectory />;
    if (activeTab === 'stage' && canAccessStage) return <SongReader />;
    if (activeTab === 'presentation' && canAccessProjection) return <PresentationManager />;
    if (!isGuest && activeTab === 'editor' && canManageSongs) return <SongEditor key={selectedSong?.id || 'new-song'} />;
    if (!isGuest && activeTab === 'groups' && canAccessGroupsView) return <GroupManager />;
    if (!isGuest && activeTab === 'settings' && canAccessSettings) return <SettingsView />;
    if (!isGuest && isSuperAdmin) return <MemberDashboard />;
    if (canAccessRepertoire) return <SongList />;
    if (canAccessSetlistsView) return <SetlistsView />;
    if (canAccessPlanning) return <PlanningManager />;
    return <PresentationManager />;
  };

  const headerShellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = headerShellRef.current;
    if (!el) return;
    const root = document.documentElement;
    const updateOffset = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      if (h > 0) {
        root.style.setProperty('--app-header-offset', `${h}px`);
      }
    };
    updateOffset();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateOffset);
      observer.observe(el);
      return () => {
        observer.disconnect();
        root.style.removeProperty('--app-header-offset');
      };
    }
    window.addEventListener('resize', updateOffset);
    window.addEventListener('orientationchange', updateOffset);
    return () => {
      window.removeEventListener('resize', updateOffset);
      window.removeEventListener('orientationchange', updateOffset);
      root.style.removeProperty('--app-header-offset');
    };
  }, []);

  return (
    <MediaPlayerProvider>
    <div className="min-h-dvh bg-[#F4F6F9] dark:bg-[#0A0A0B] text-slate-900 dark:text-[#E0E0E0] flex flex-col font-sans selection:bg-blue-600/20 dark:selection:bg-blue-600/30 selection:text-blue-900 dark:selection:text-blue-200 transition-colors duration-150">
      <div
        ref={headerShellRef}
        className="fixed top-0 inset-x-0 z-40 no-print pt-[var(--safe-top)] bg-white dark:bg-[#111112] backdrop-blur-md"
      >
        <UpdateBanner />
        <Navbar />
        <SyncCapBanner />
      </div>

      <main className="flex-1 relative overflow-x-hidden pt-[var(--app-header-offset)] pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)]">
        <ErrorBoundary>
          <Suspense fallback={<ViewLoadingFallback />}>
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab === 'roadmap' ? 'roadmap' : activeTab === 'changelog' ? 'changelog' : (!isGuest && isRegieOnly ? (activeTab === 'dashboard' ? 'dashboard' : activeTab === 'planning' ? 'planning' : activeTab === 'members' ? 'members' : 'presentation') : activeTab)}
                variants={viewVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full min-h-full"
              >
                {renderMainView()}
              </motion.div>
            </AnimatePresence>
          </Suspense>
        </ErrorBoundary>
      </main>

      <div className="no-print">
        <Suspense fallback={null}>
          {mountedModals.auth && <AuthModal />}
          {canAccessTools && (
            <>
              {mountedModals.piano && <MiniPianoPopup />}
              {mountedModals.metronome && <MetronomePopup />}
              {mountedModals.tuner && <Tuner />}
            </>
          )}
        </Suspense>
        <SnackbarNotification />
        <OfflineIndicator />
        <LocalSyncModal />
        <IOSInstallGuideModal />
        <PWAInstallBanner />
        <PendingJoinGroupModal />
        <LinkedBpmConflictModal />
        <EdgeSwipeBack />
      </div>
    </div>
    </MediaPlayerProvider>
  );
};

const AppRoot: React.FC = () => {
  const { currentUser, authLoading, needsLibraryOnboarding, needsMemberProfileOnboarding, isGuest } = useApp();

  if (authLoading) {
    return (
      <div className="min-h-dvh w-full bg-[#F4F6F9] dark:bg-[#09090B] text-slate-900 dark:text-[#E0E0E0] flex flex-col items-center justify-center gap-4 pt-[max(1rem,var(--safe-top))] pb-[max(1rem,var(--safe-bottom))] pl-[max(1rem,var(--safe-left))] pr-[max(1rem,var(--safe-right))] transition-colors">
        <div className="p-3 rounded-2xl bg-white dark:bg-[#141417] border border-slate-200 dark:border-[#222225] shadow-xl animate-in fade-in zoom-in-95 duration-200">
          <MelobookLogo className="w-11 h-11 animate-pulse" />
        </div>
        <div className="text-xs text-slate-600 dark:text-gray-400">Chargement de votre espace...</div>
      </div>
    );
  }

  if (!isGuest && (!currentUser || needsLibraryOnboarding || needsMemberProfileOnboarding)) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.18 }}
      >
        <div className="fixed top-0 inset-x-0 z-40 no-print">
          <UpdateBanner includeSafeTop />
        </div>
        <LoginPage />
      </motion.div>
    );
  }

  return <AppContent />;
};

const MotionAppShell: React.FC<{ isPresentation: boolean }> = ({ isPresentation }) => {
  const { stageSettings } = useApp();
  return (
    <MotionConfig reducedMotion={stageSettings.reduceMotion ? 'always' : 'user'}>
      {isPresentation ? (
        <ErrorBoundary>
          <Suspense fallback={<ViewLoadingFallback />}>
            <PresentationDisplay />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <AppRoot />
      )}
    </MotionConfig>
  );
};

export default function App() {
  const isPresentation = typeof window !== 'undefined' && (
    new URLSearchParams(window.location.search).get('mode') === 'presentation' ||
    window.location.hash === '#presentation'
  );

  return (
    <ErrorBoundary>
      <AppProvider>
        <LocalSyncProvider>
          <MidiProvider>
            <MotionAppShell isPresentation={isPresentation} />
          </MidiProvider>
        </LocalSyncProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}
