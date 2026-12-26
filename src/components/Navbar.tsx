import React, { useState, useRef, useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { NAV_SPRING, POPOVER_MOTION } from '../utils/motionPresets';
import { useApp } from '../context/AppContext';
import { AppSelect } from './AppSelect';
import { NotificationsBellPanel } from './NotificationsBellPanel';
import { useModalEscape } from '../hooks/useModalEscape';
import { 
  Music2, 
  ListMusic, 
  Users, 
  Library,
  Download, 
  WifiOff, 
  Wifi, 
  User as UserIcon, 
  ChevronDown, 
  ChevronRight,
  ShieldCheck, 
  LogIn, 
  LogOut, 
  Plus, 
  Menu, 
  X, 
  Sliders,
  Check,
  CheckCircle2,
  Gauge,
  RefreshCw,
  AlertCircle,
  Cloud,
  Piano,
  Tv,
  Map as RoadmapIcon,
  CalendarCheck2,
  Sparkles,
  LayoutDashboard,
  Edit3
} from 'lucide-react';
import { MelobookLogo } from './MelobookLogo';
import { MetronomeIcon } from './MetronomeIcon';
import { UserAvatar } from '../utils/avatarPresets';
import { metronomeAudio } from '../utils/metronomeAudio';
import { formatAccessSummary } from '../utils/accessUtils';
import { formatMemberDisplayName } from '../utils/memberNameUtils';
import { DesktopNavItemId, MenuItemId } from '../types';
import { sanitizeNavigationMenuConfig } from '../utils/navigationMenuUtils';

export const Navbar: React.FC = () => {
  const { 
    activeTab, 
    setActiveTab, 
    currentUser, 
    isGuest,
    exitGuestMode,
    currentGroup, 
    groups, 
    switchGroup, 
    isOffline, 
    canInstallPWA, 
    promptInstall, 
    handleSignOut,
    syncStatus,
    syncNow,
    isPianoOpen,
    setIsPianoOpen,
    isMetronomeOpen,
    setIsMetronomeOpen,
    isTunerOpen,
    setIsTunerOpen,
    effectiveAccesses,
    isRegieOnly,
    canAccessRepertoire,
    canAccessSetlistsView,
    canAccessPlanning,
    canAccessMembers,
    canAccessProjection,
    canAccessTools,
    canAccessGroupsView,
    canAccessSettings,
    isSuperAdmin,
    isUpdateAvailable,
    isApplyingUpdate,
    isCheckingUpdate,
    appBuildInfo,
    checkForManualUpdate,
    applyAppUpdate,
    unreadNotificationsCount,
    selectedSetlist,
    setlists,
    songs,
    activeSetlistIndex,
    setActiveSetlistIndex,
    isLiveSetlistOpen,
    setIsLiveSetlistOpen,
    setIsLiveAddSongModalOpen,
    updateStageSettings,
    canManageSongs,
    navigationMenuConfig
  } = useApp();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMetronomeActive, setIsMetronomeActive] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return metronomeAudio.subscribeState(s => {
      setIsMetronomeActive(s.isPlaying);
    });
  }, []);

  useModalEscape(isMobileMenuOpen, () => setIsMobileMenuOpen(false));

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest?.('[data-app-select-portal="true"]')) return;
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(event.target as Node)) {
        setIsMobileMenuOpen(false);
      }
    };
    if (isMobileMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMobileMenuOpen]);

  const handleNavClick = (tab: any) => {
    if (activeTab !== 'editor') {
      setIsLiveAddSongModalOpen(false);
      setIsLiveSetlistOpen(false);
    }
    setActiveTab(tab);
    setIsMobileMenuOpen(false);
  };

  const liveSetlist = useMemo(
    () => (isLiveSetlistOpen && selectedSetlist
      ? (setlists.find(s => s.id === selectedSetlist.id) || selectedSetlist)
      : null),
    [isLiveSetlistOpen, selectedSetlist, setlists]
  );

  const liveSongs = useMemo(() => {
    if (!liveSetlist) return [];
    return liveSetlist.songIds
      .map(id => songs.find(s => s.id === id))
      .filter((s): s is typeof songs[0] => s !== undefined);
  }, [liveSetlist, songs]);

  const isLiveHeaderActive = Boolean(isLiveSetlistOpen && liveSetlist && liveSongs.length > 0 && activeTab !== 'editor');
  const safeLiveIndex = Math.max(0, Math.min(activeSetlistIndex, Math.max(0, liveSongs.length - 1)));
  const nextLiveSong = safeLiveIndex < liveSongs.length - 1 ? liveSongs[safeLiveIndex + 1] : null;

  const handleLiveNext = () => {
    if (safeLiveIndex < liveSongs.length - 1) {
      setActiveSetlistIndex(safeLiveIndex + 1);
      updateStageSettings({ isAutoScrolling: false });
    }
  };

  const handleCloseLive = () => {
    setIsLiveAddSongModalOpen(false);
    setIsLiveSetlistOpen(false);
  };

  const activePageTitle = (() => {
    if (isRegieOnly && activeTab !== 'dashboard' && activeTab !== 'planning' && activeTab !== 'members' && activeTab !== 'roadmap' && activeTab !== 'changelog') {
      return 'Projections';
    }
    switch (activeTab) {
      case 'dashboard': return 'Mon espace';
      case 'repertoire': return 'Répertoire';
      case 'setlists': return 'Setlists';
      case 'planning': return 'Planning';
      case 'presentation': return isRegieOnly ? 'Projections' : 'Projection';
      case 'members': return 'Membres';
      case 'groups': return 'Espaces';
      case 'stage': return 'Mode Scène';
      case 'editor': return 'Éditeur';
      case 'settings': return 'Réglages';
      case 'roadmap': return 'Roadmap & Bugs';
      case 'changelog': return 'Nouveautés';
      case 'superadmin': return 'Admin Suprême';
      case 'tuner': return 'Accordeur';
      default: return 'Melobook';
    }
  })();

  const isSecondaryNavPage =
    activeTab === 'settings' ||
    activeTab === 'roadmap' ||
    activeTab === 'changelog' ||
    activeTab === 'superadmin' ||
    activeTab === 'editor' ||
    activeTab === 'stage' ||
    activeTab === 'tuner';

  const renderSecondaryPageIcon = () => {
    switch (activeTab) {
      case 'settings':
        return <Sliders className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />;
      case 'roadmap':
        return <RoadmapIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'changelog':
        return <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'superadmin':
        return <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />;
      case 'editor':
        return <Edit3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'tuner':
        return <Gauge className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'stage':
      default:
        return <Music2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
    }
  };

  const formatLastSync = (date: Date | null) => {
    if (!date) return 'Jamais';
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
    if (diffSec < 15) return "À l'instant";
    if (diffSec < 60) return `Il y a ${diffSec}s`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `Il y a ${diffMin} min`;
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return `Aujourd'hui à ${hours}:${minutes}`;
  };

  const syncConfig = {
    synced: {
      label: 'Synchronisé',
      colorBadge: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500/40 text-emerald-700 dark:text-emerald-300',
      dotColor: 'bg-emerald-400',
      icon: Check,
      spin: false,
      title: 'Données synchronisées'
    },
    syncing: {
      label: 'Synchronisation...',
      colorBadge: 'bg-blue-50 dark:bg-blue-950/60 border-blue-500/40 text-blue-700 dark:text-blue-300',
      dotColor: 'bg-blue-400',
      icon: RefreshCw,
      spin: true,
      title: 'Synchronisation en cours'
    },
    offline: {
      label: 'Hors-ligne',
      colorBadge: 'bg-amber-50 dark:bg-amber-950/60 border-amber-500/40 text-amber-700 dark:text-amber-300',
      dotColor: 'bg-amber-400',
      icon: WifiOff,
      spin: false,
      title: 'Mode hors-ligne actif'
    },
    error: {
      label: 'Erreur',
      colorBadge: 'bg-rose-50 dark:bg-rose-950/60 border-rose-500/40 text-rose-700 dark:text-rose-300',
      dotColor: 'bg-rose-500',
      icon: AlertCircle,
      spin: false,
      title: 'Erreur de synchronisation'
    }
  }[syncStatus] || {
    label: 'Synchronisé',
    colorBadge: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500/40 text-emerald-700 dark:text-emerald-300',
    dotColor: 'bg-emerald-400',
    icon: Check,
    spin: false,
    title: 'Données synchronisées'
  };

  const SyncIconComponent = syncConfig.icon;

  const resolvedMenuConfig = useMemo(
    () => sanitizeNavigationMenuConfig(navigationMenuConfig),
    [navigationMenuConfig]
  );

  const isDesktopTabVisible = (tabId: DesktopNavItemId): boolean => {
    switch (tabId) {
      case 'dashboard': return !isGuest;
      case 'repertoire': return canAccessRepertoire;
      case 'setlists': return canAccessSetlistsView && !isRegieOnly;
      case 'planning': return canAccessPlanning;
      case 'presentation': return canAccessProjection;
      case 'members': return canAccessMembers;
      case 'groups': return canAccessGroupsView;
      default: return false;
    }
  };

  const renderDesktopTab = (tabId: DesktopNavItemId) => {
    if (!isDesktopTabVisible(tabId)) return null;
    const isActive = activeTab === tabId;
    const baseCls = `relative z-10 flex items-center gap-1.5 px-2 lg:px-2.5 xl:px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
      isActive
        ? 'text-slate-900 dark:text-white border-slate-300 dark:border-[#333]'
        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white bg-white/50 dark:bg-[#141418]/70 border-slate-200/80 dark:border-[#24242C] hover:bg-white dark:hover:bg-[#17171A] hover:border-slate-300 dark:hover:border-[#343440]'
    }`;

    const activePill = isActive ? (
      <motion.span
        layoutId="active-nav-indicator"
        className="absolute inset-0 bg-[#EDF1F5] dark:bg-[#1C1C1E] rounded-md -z-10 shadow-sm"
        transition={NAV_SPRING}
      />
    ) : null;

    switch (tabId) {
      case 'dashboard':
        return (
          <button key={tabId} type="button" onClick={() => handleNavClick('dashboard')} className={baseCls}>
            {activePill}
            <LayoutDashboard className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Mon espace</span>
            {unreadNotificationsCount > 0 && (
              <span className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400">
                {unreadNotificationsCount}
              </span>
            )}
          </button>
        );
      case 'repertoire':
        return (
          <button key={tabId} type="button" onClick={() => handleNavClick('repertoire')} className={baseCls}>
            {activePill}
            <Music2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Répertoire</span>
          </button>
        );
      case 'setlists':
        return (
          <button key={tabId} type="button" onClick={() => handleNavClick('setlists')} className={baseCls}>
            {activePill}
            <ListMusic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Setlists</span>
          </button>
        );
      case 'planning':
        return (
          <button key={tabId} type="button" onClick={() => handleNavClick('planning')} className={baseCls}>
            {activePill}
            <CalendarCheck2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Planning</span>
          </button>
        );
      case 'presentation':
        return (
          <button key={tabId} type="button" onClick={() => handleNavClick('presentation')} className={baseCls}>
            {activePill}
            <Tv className={`w-3.5 h-3.5 shrink-0 ${isRegieOnly ? 'text-cyan-700 dark:text-cyan-400' : 'text-blue-600 dark:text-blue-400'}`} />
            <span>{isRegieOnly ? 'Projections' : 'Projection'}</span>
          </button>
        );
      case 'members':
        return (
          <button key={tabId} type="button" onClick={() => handleNavClick('members')} className={baseCls}>
            {activePill}
            <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Membres</span>
          </button>
        );
      case 'groups':
        return (
          <button key={tabId} type="button" onClick={() => handleNavClick('groups')} className={baseCls}>
            {activePill}
            <Library className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Espaces</span>
          </button>
        );
      default:
        return null;
    }
  };

  const isMenuItemVisible = (itemId: MenuItemId): boolean => {
    switch (itemId) {
      case 'dashboard': return !isGuest;
      case 'repertoire': return canAccessRepertoire;
      case 'setlists': return canAccessSetlistsView && !isRegieOnly;
      case 'planning': return canAccessPlanning;
      case 'presentation': return canAccessProjection;
      case 'library_switcher': return !isGuest && (isRegieOnly || isSuperAdmin) && groups.length > 1;
      case 'members': return canAccessMembers;
      case 'groups': return canAccessGroupsView;
      case 'superadmin': return !isGuest && isSuperAdmin;
      case 'metronome':
      case 'piano':
      case 'tuner':
        return canAccessTools;
      case 'settings': return canAccessSettings;
      case 'roadmap':
      case 'changelog':
        return true;
      case 'install_pwa': return canInstallPWA;
      default: return false;
    }
  };

  const getDropdownItemClass = (isActive: boolean, accent: 'blue' | 'amber' | 'purple' = 'blue') => {
    const activeText =
      accent === 'amber'
        ? 'text-amber-800 dark:text-amber-300 border-amber-400/70 dark:border-amber-500/50 bg-amber-50 dark:bg-amber-950/40'
        : accent === 'purple'
          ? 'text-purple-800 dark:text-purple-300 border-purple-400/70 dark:border-purple-500/50 bg-purple-50 dark:bg-purple-950/40'
          : 'text-blue-700 dark:text-blue-300 border-blue-400/70 dark:border-blue-500/50 bg-blue-50 dark:bg-blue-950/40';
    const focusRing =
      accent === 'amber'
        ? 'focus-visible:ring-amber-500/60'
        : accent === 'purple'
          ? 'focus-visible:ring-purple-500/60'
          : 'focus-visible:ring-blue-500/60';

    return `w-full min-h-[44px] sm:min-h-0 text-left px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 ${focusRing} cursor-pointer ${
      isActive
        ? `${activeText} font-semibold shadow-2xs`
        : 'bg-white dark:bg-[#141418] border-slate-200/90 dark:border-[#262630] text-slate-800 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#1C1C22] hover:border-slate-300 dark:hover:border-[#343442] hover:text-slate-900 dark:hover:text-white'
    }`;
  };

  const renderDropdownMenuItem = (itemId: MenuItemId) => {
    if (!isMenuItemVisible(itemId)) return null;

    switch (itemId) {
      case 'dashboard':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className={getDropdownItemClass(activeTab === 'dashboard')}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <LayoutDashboard className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Mon espace</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              {unreadNotificationsCount > 0 && (
                <span className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400">
                  {unreadNotificationsCount}
                </span>
              )}
              {activeTab === 'dashboard' && <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
            </span>
          </button>
        );
      case 'repertoire':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => handleNavClick('repertoire')}
            className={getDropdownItemClass(activeTab === 'repertoire')}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Music2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Répertoire</span>
            </span>
            {activeTab === 'repertoire' && <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />}
          </button>
        );
      case 'setlists':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => handleNavClick('setlists')}
            className={getDropdownItemClass(activeTab === 'setlists')}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <ListMusic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Setlists</span>
            </span>
            {activeTab === 'setlists' && <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />}
          </button>
        );
      case 'planning':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => handleNavClick('planning')}
            className={getDropdownItemClass(activeTab === 'planning')}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <CalendarCheck2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Planning</span>
            </span>
            {activeTab === 'planning' && <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />}
          </button>
        );
      case 'presentation':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => handleNavClick('presentation')}
            className={getDropdownItemClass(activeTab === 'presentation')}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Tv className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">{isRegieOnly ? 'Projections' : 'Mode Projection'}</span>
            </span>
            {activeTab === 'presentation' && <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />}
          </button>
        );
      case 'library_switcher':
        return (
          <div key={itemId} className="px-1 py-1 space-y-1">
            <div className="px-1.5 text-[10px] font-semibold text-slate-500 dark:text-gray-400">
              Espace actif
            </div>
            <AppSelect
              ariaLabel="Changer d'espace"
              value={currentGroup?.id || ''}
              onChange={(val) => {
                if (val) switchGroup(val);
                setIsMobileMenuOpen(false);
              }}
              options={groups.map(g => ({ value: g.id, label: g.name }))}
              triggerClassName="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-medium"
            />
          </div>
        );
      case 'members':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => handleNavClick('members')}
            className={getDropdownItemClass(activeTab === 'members')}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Membres</span>
            </span>
            {activeTab === 'members' && <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />}
          </button>
        );
      case 'groups':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => handleNavClick('groups')}
            className={getDropdownItemClass(activeTab === 'groups')}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Library className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Espaces</span>
            </span>
            {activeTab === 'groups' && <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />}
          </button>
        );
      case 'superadmin':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => handleNavClick('superadmin')}
            className={getDropdownItemClass(activeTab === 'superadmin', 'amber')}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">Admin Suprême</span>
            </span>
            {activeTab === 'superadmin' && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />}
          </button>
        );
      case 'metronome':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => {
              setIsMetronomeOpen(true);
              setIsMobileMenuOpen(false);
            }}
            className={getDropdownItemClass(isMetronomeOpen)}
            title="Métronome universel autonome — Indépendant des chants et du mode scène"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <MetronomeIcon className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Métronome</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              {isMetronomeActive && (
                <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                  En cours
                </span>
              )}
              {isMetronomeOpen && <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
            </span>
          </button>
        );
      case 'piano':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => {
              setIsPianoOpen(true);
              setIsMobileMenuOpen(false);
            }}
            className={getDropdownItemClass(isPianoOpen)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Piano className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Mini clavier</span>
            </span>
            {isPianoOpen && <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />}
          </button>
        );
      case 'tuner':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => {
              setIsTunerOpen(true);
              setIsMobileMenuOpen(false);
            }}
            className={getDropdownItemClass(isTunerOpen)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Gauge className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Accordeur</span>
            </span>
            {isTunerOpen && <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />}
          </button>
        );
      case 'settings':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => handleNavClick('settings')}
            className={getDropdownItemClass(activeTab === 'settings', 'purple')}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Sliders className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
              <span className="truncate">Réglages</span>
            </span>
            {activeTab === 'settings' && <span className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />}
          </button>
        );
      case 'roadmap':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => handleNavClick('roadmap')}
            className={getDropdownItemClass(activeTab === 'roadmap')}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <RoadmapIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Roadmap &amp; Bugs</span>
            </span>
            {activeTab === 'roadmap' && <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />}
          </button>
        );
      case 'changelog':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => handleNavClick('changelog')}
            className={getDropdownItemClass(activeTab === 'changelog')}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Nouveautés &amp; Mises à jour</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              {isUpdateAvailable && (
                <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                  MàJ
                </span>
              )}
              {activeTab === 'changelog' && <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
            </span>
          </button>
        );
      case 'install_pwa':
        return (
          <button
            key={itemId}
            type="button"
            onClick={() => {
              promptInstall();
              setIsMobileMenuOpen(false);
            }}
            className="w-full min-h-[44px] sm:min-h-0 text-left px-2.5 py-2 rounded-lg border border-blue-500/35 bg-blue-50 dark:bg-blue-950/35 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-semibold flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Installer l'application</span>
          </button>
        );
      default:
        return null;
    }
  };

  return (
    <>
    <header className="no-print bg-white/95 dark:bg-[#111112]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#222224] text-slate-900 dark:text-[#E0E0E0] select-none">
      <div className="max-w-7xl mx-auto pl-[max(0.625rem,var(--safe-left))] pr-[max(0.625rem,var(--safe-right))] sm:px-6">
        <div className={`relative flex items-center justify-between gap-2 transition-[height] duration-150 ${isLiveHeaderActive ? 'h-12 sm:h-11' : 'h-14 sm:h-16'}`}>
          
          {/* Logo */}
          <div className="flex items-center shrink-0 z-10">
            <button 
              type="button"
              onClick={() => handleNavClick(!isGuest && isSuperAdmin ? 'dashboard' : (isRegieOnly ? 'presentation' : 'repertoire'))}
              className={`flex items-center gap-2 cursor-pointer group rounded-xl sm:rounded-lg border border-slate-200/80 dark:border-[#262630] hover:bg-slate-200/70 dark:hover:bg-[#1A1A1C] hover:border-slate-300 dark:hover:border-[#343440] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 shrink-0 ${isLiveHeaderActive ? 'p-1 sm:p-0.5' : 'p-1'}`}
              title={!isGuest && isSuperAdmin ? 'Mon espace' : (isRegieOnly ? 'Projections' : 'Répertoire')}
              aria-label={!isGuest && isSuperAdmin ? 'Accueil Mon espace' : (isRegieOnly ? 'Accueil Projections' : 'Accueil Répertoire')}
            >
              <MelobookLogo className={`transition-transform group-hover:scale-105 ${isLiveHeaderActive ? 'w-7 h-7' : 'w-8 h-8 sm:w-11 sm:h-11'}`} />
            </button>
          </div>

          {/* Zone centrale : titre compact Live, titre de page (mobile) ou Onglets (desktop) */}
          <div className="flex-1 min-w-0 flex items-center justify-center pointer-events-auto z-10">
            {isLiveHeaderActive && liveSetlist ? (
              <div className="flex items-center gap-1.5 min-w-0 max-w-full px-1">
                <ListMusic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="text-xs sm:text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  Mode Live
                </span>
              </div>
            ) : (
              <>
                {/* Version mobile (< md) : titre de la page active */}
                <div className="flex md:hidden items-center justify-center min-w-0 max-w-full px-1">
                  <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
                    {activePageTitle}
                  </span>
                </div>

                {/* Version Tablette / Laptop / Desktop (>= md) */}
                <nav className="hidden md:flex items-center gap-0.5 lg:gap-1 bg-[#F4F6F9] dark:bg-[#0A0A0B] p-1 rounded-lg border border-slate-200 dark:border-[#222224] relative shadow-xs max-w-full overflow-x-auto scrollbar-none">
                  {resolvedMenuConfig.desktopNavOrder.map(renderDesktopTab)}

                  {isSecondaryNavPage && (
                    <div
                      aria-current="page"
                      className="relative z-10 flex items-center gap-1.5 px-2 lg:px-2.5 xl:px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 text-slate-900 dark:text-white"
                    >
                      <motion.span
                        layoutId="active-nav-indicator"
                        className="absolute inset-0 bg-[#EDF1F5] dark:bg-[#1C1C1E] rounded-md border border-slate-300 dark:border-[#333] -z-10 shadow-sm"
                        transition={NAV_SPRING}
                      />
                      {renderSecondaryPageIcon()}
                      <span>{activePageTitle}</span>
                    </div>
                  )}
                </nav>
              </>
            )}
          </div>

          {/* Outils d'action */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0 z-10">
            {isLiveHeaderActive && (
              <>
                {canManageSongs && (
                  <button
                    type="button"
                    onClick={() => setIsLiveAddSongModalOpen(true)}
                    className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-md bg-blue-600/15 hover:bg-blue-600/25 text-blue-700 dark:text-blue-400 border border-blue-500/35 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all flex items-center justify-center cursor-pointer"
                    title="Ajouter rapidement une chanson à cette setlist"
                    aria-label="Ajouter une chanson à la setlist"
                  >
                    <Plus className="w-4 h-4 stroke-[2.25]" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCloseLive}
                  className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-rose-500/15 text-slate-700 dark:text-gray-300 hover:text-rose-700 dark:hover:text-rose-300 border border-slate-300 dark:border-[#333] hover:border-rose-500/40 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 transition-all flex items-center justify-center cursor-pointer"
                  title="Quitter le mode Live"
                  aria-label="Quitter le mode Live"
                >
                  <X className="w-4 h-4" />
                </button>
              </>
            )}
            {isGuest && (
              <div className="flex items-center gap-1.5">
                <span className="hidden lg:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-500/30 text-cyan-700 dark:text-cyan-300 text-[10px] font-semibold">
                  Visiteur · Lecture seule
                </span>
                <button
                  type="button"
                  onClick={exitGuestMode}
                  className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#333] text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-colors cursor-pointer"
                  title="Quitter le mode invité et se connecter"
                >
                  <LogIn className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Se connecter</span>
                </button>
              </div>
            )}

            {/* Bouton d'installation PWA */}
            {canInstallPWA && (
              <button
                type="button"
                onClick={promptInstall}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white font-semibold text-xs shadow-sm transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 whitespace-nowrap shrink-0 cursor-pointer"
                title="Installer la PWA sur votre appareil"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Installer</span>
              </button>
            )}

            {/* Bouton de mise à jour rapide dans la barre du haut si une nouvelle version est prête */}
            {isUpdateAvailable && (
              <button
                type="button"
                onClick={() => applyAppUpdate()}
                disabled={isApplyingUpdate}
                className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl sm:rounded-md bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white font-semibold text-xs shadow-sm transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer disabled:opacity-75 whitespace-nowrap shrink-0"
                title="Nouvelle version disponible — Cliquer pour actualiser"
                aria-label="Mettre à jour l'application"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isApplyingUpdate ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">
                  {isApplyingUpdate ? 'Mise à jour...' : 'Mettre à jour'}
                </span>
              </button>
            )}

            {!isGuest && isSuperAdmin && (
              <button
                type="button"
                onClick={() => handleNavClick('superadmin')}
                className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 transition-colors cursor-pointer ${
                  activeTab === 'superadmin'
                    ? 'bg-amber-500/15 border-amber-500/45 text-amber-800 dark:text-amber-300'
                    : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-800 dark:text-gray-200 border-slate-300 dark:border-[#333]'
                }`}
                title="Espace Admin Suprême"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span className="hidden lg:inline">Admin Suprême</span>
              </button>
            )}

            {/* Panneau global de notifications & rappels */}
            <NotificationsBellPanel />

            {/* Hamburger Dropdown Menu (accessible mobile et desktop) */}
            <div className="relative" ref={mobileMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(!isMobileMenuOpen);
                }}
                aria-expanded={isMobileMenuOpen}
                aria-haspopup="menu"
                className="relative w-11 h-11 sm:w-9 sm:h-9 rounded-xl sm:rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#333] transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 flex items-center justify-center cursor-pointer"
                aria-label={isMobileMenuOpen ? "Fermer le menu" : "Menu"}
                title="Menu"
              >
                {isMobileMenuOpen ? (
                  <X className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                ) : (
                  <Menu className="w-4 h-4 text-slate-800 dark:text-gray-200" />
                )}

                {/* Pastille discrète de synchronisation sur le bouton menu en mobile */}
                <span className="absolute -bottom-0.5 -right-0.5 flex h-2.5 w-2.5 pointer-events-none">
                  {syncStatus === 'syncing' && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                  )}
                  <span className={`relative inline-flex rounded-full h-2.5 w-2.5 border-2 border-slate-200 dark:border-[#111112] ${syncConfig.dotColor}`}></span>
                </span>
              </button>

              <AnimatePresence>
                {isMobileMenuOpen && (
                  <motion.div
                    initial={POPOVER_MOTION.initial}
                    animate={POPOVER_MOTION.animate}
                    exit={POPOVER_MOTION.exit}
                    transition={POPOVER_MOTION.transition}
                    style={{ transformOrigin: 'top right' }}
                    className="absolute right-0 mt-2 w-64 max-h-[calc(100dvh-var(--app-header-offset)-var(--safe-bottom)-0.75rem)] overflow-y-auto bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl shadow-2xl py-2 z-50 text-xs divide-y divide-slate-200 dark:divide-[#222224]"
                  >
                  {/* En-tête profil compact */}
                  <div className="px-3 py-2 bg-slate-50 dark:bg-[#141417] flex items-center justify-between gap-2.5">
                    {/* Infos utilisateur */}
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {/* Avatar initiales avec pastille de synchronisation */}
                      <div className="relative w-7 h-7 rounded-full shrink-0 shadow-xs">
                        <UserAvatar
                          displayName={currentUser ? formatMemberDisplayName(currentUser) : undefined}
                          sizeClass="w-7 h-7 text-xs"
                          iconClass="w-3.5 h-3.5"
                          fallbackClassName="bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-slate-900 dark:text-white"
                        />
                        <span className="absolute -bottom-0.5 -right-0.5 flex h-2 w-2 pointer-events-none z-10">
                          {syncStatus === 'syncing' && (
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                          )}
                          <span className={`relative inline-flex rounded-full h-2 w-2 border border-slate-200 dark:border-[#141417] ${syncConfig.dotColor}`}></span>
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate text-xs leading-tight">
                            {currentUser ? formatMemberDisplayName(currentUser) : isGuest ? 'Visiteur (Lecture seule)' : 'Non connecté'}
                          </p>
                        </div>
                        <p className="text-[10px] text-slate-600 dark:text-gray-400 truncate leading-tight">
                          {currentUser
                            ? `${formatAccessSummary(effectiveAccesses)}${currentGroup?.name ? ` · ${currentGroup.name}` : ''}`
                            : isGuest
                            ? (currentGroup?.name || 'Consultation seule')
                            : 'Mode visiteur — lecture seule'}
                        </p>
                      </div>
                    </div>

                    {/* Actions d'icônes compactes : Sync, Déconnexion */}
                    <div className="flex items-center gap-1 shrink-0">
                      {!isGuest && (
                        <button
                          type="button"
                          disabled={syncStatus === 'syncing' || isOffline}
                          onClick={async (e) => {
                            e.stopPropagation();
                            await syncNow();
                          }}
                          className={`w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-md border inline-flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer ${
                            syncStatus === 'syncing' 
                              ? 'bg-blue-600/20 text-blue-700 dark:text-blue-400 border-blue-500/45' 
                              : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white border-slate-300 dark:border-[#333]'
                          }`}
                          title={isOffline ? "Hors-ligne" : syncStatus === 'syncing' ? "Synchronisation..." : `Synchroniser — ${syncConfig.label}`}
                          aria-label="Synchroniser"
                        >
                          <SyncIconComponent className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${syncConfig.spin ? 'animate-spin text-blue-600 dark:text-blue-400' : ''}`} />
                        </button>
                      )}

                      {currentUser && (
                        <button
                          type="button"
                          onClick={() => {
                            handleSignOut();
                            setIsMobileMenuOpen(false);
                          }}
                          className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-md bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/35 inline-flex items-center justify-center active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 transition-all cursor-pointer"
                          title="Déconnexion"
                          aria-label="Déconnexion"
                        >
                          <LogOut className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                      )}

                      {isGuest && (
                        <button
                          type="button"
                          onClick={() => {
                            exitGuestMode();
                            setIsMobileMenuOpen(false);
                          }}
                          className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-md bg-blue-600/20 hover:bg-blue-600/30 text-blue-700 dark:text-blue-300 border border-blue-500/40 inline-flex items-center justify-center active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer"
                          title="Se connecter / Quitter le mode invité"
                          aria-label="Se connecter"
                        >
                          <LogIn className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Groupes dynamiques ordonnés (Navigation toujours en premier par défaut) */}
                  {resolvedMenuConfig.groups.map((group) => {
                    const visibleItems = group.items.filter(isMenuItemVisible);
                    if (visibleItems.length === 0) return null;
                    return (
                      <div key={group.id} className="py-1.5 px-1.5 space-y-1">
                        <div className="px-2 pt-0.5 pb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-gray-400">
                          <span className="truncate">{group.label}</span>
                        </div>
                        <div className="space-y-1">
                          {visibleItems.map(renderDropdownMenuItem)}
                        </div>
                      </div>
                    );
                  })}

                  {/* Version & vérification manuelle de mise à jour */}
                  <div className="px-3.5 py-2.5 bg-slate-50/70 dark:bg-[#141417]/70 space-y-2 rounded-b-xl">
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-600 dark:text-gray-400">
                      <span>Version</span>
                      <span className="font-mono tabular-nums truncate" title={appBuildInfo.buildId}>
                        {appBuildInfo.displayLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isCheckingUpdate || isApplyingUpdate}
                      onClick={async () => {
                        if (isUpdateAvailable) {
                          setIsMobileMenuOpen(false);
                          await applyAppUpdate();
                        } else {
                          await checkForManualUpdate();
                        }
                      }}
                      className={`w-full min-h-[44px] sm:min-h-0 px-2.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer disabled:opacity-60 ${
                        isUpdateAvailable
                          ? 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white shadow-sm'
                          : 'bg-white dark:bg-[#1C1C1E] hover:bg-slate-100 dark:hover:bg-[#252529] text-slate-800 dark:text-gray-200 border-slate-300 dark:border-[#333]'
                      }`}
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          isCheckingUpdate || isApplyingUpdate
                            ? 'animate-spin'
                            : isUpdateAvailable
                            ? 'text-white'
                            : 'text-blue-600 dark:text-blue-400'
                        }`}
                      />
                      <span>
                        {isApplyingUpdate
                          ? 'Mise à jour...'
                          : isCheckingUpdate
                          ? 'Vérification...'
                          : isUpdateAvailable
                          ? "Mettre à jour l'application"
                          : 'Vérifier les mises à jour'}
                      </span>
                    </button>
                  </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

          </div>
        </div>
      </div>

      {/* Bandeau dédié pleine largeur pour le mode Setlist Live */}
      {isLiveHeaderActive && liveSetlist && (
        <div
          aria-label="Barre de navigation Setlist Live"
          className="border-t border-slate-200 dark:border-[#222228] bg-slate-50/95 dark:bg-[#0D0D11]/95 backdrop-blur-md"
        >
          <div className="max-w-7xl mx-auto pl-[max(0.625rem,var(--safe-left))] pr-[max(0.625rem,var(--safe-right))] sm:px-6 h-10 sm:h-9 flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1 flex items-center gap-1.5">
              <span className="min-w-0 truncate text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white">
                {liveSetlist.name}
              </span>
              <span className="text-slate-400 dark:text-gray-600 select-none shrink-0" aria-hidden="true">·</span>
              <span className="text-xs font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400 shrink-0">
                {safeLiveIndex + 1}/{liveSongs.length}
              </span>
            </div>

            {nextLiveSong ? (
              <button
                type="button"
                onClick={handleLiveNext}
                className="min-w-0 max-w-[54%] sm:max-w-[45%] h-8 sm:h-7 px-2.5 rounded-lg border border-slate-300/90 dark:border-[#2D2D38] bg-white dark:bg-[#18181F] hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:border-blue-400/70 dark:hover:border-blue-500/50 inline-flex items-center gap-1 text-xs text-slate-800 dark:text-gray-200 hover:text-blue-700 dark:hover:text-blue-300 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer shrink-0"
                title={`Passer au chant suivant : ${nextLiveSong.title}`}
                aria-label={`Passer au chant suivant : ${nextLiveSong.title}`}
              >
                <span className="shrink-0 font-medium text-slate-500 dark:text-gray-400">Suiv. :</span>
                <span className="min-w-0 font-semibold truncate">{nextLiveSong.title}</span>
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0 whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Dernier chant</span>
              </span>
            )}
          </div>
        </div>
      )}
    </header>
    </>
  );
};
