import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  CalendarCheck2,
  Check,
  Download,
  Gauge,
  LayoutDashboard,
  Library,
  ListMusic,
  LogIn,
  LogOut,
  Moon,
  Music2,
  Piano,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Tv,
  Users,
  X,
  Map as RoadmapIcon
} from 'lucide-react';
import { AppSelect } from './AppSelect';
import { MetronomeIcon } from './MetronomeIcon';
import { useModalEscape } from '../hooks/useModalEscape';
import { UserAvatar } from '../utils/avatarPresets';
import { formatMemberDisplayName } from '../utils/memberNameUtils';
import { MODAL_BACKDROP_MOTION, STAGE_EASE } from '../utils/motionPresets';
import { normalizeAccessList } from '../utils/accessUtils';
import {
  AccessPermission,
  Group,
  MenuItemId,
  NavigationMenuConfig,
  UserProfile
} from '../types';

export interface SyncDisplayConfig {
  label: string;
  dotColor: string;
  icon: React.ComponentType<{ className?: string }>;
  spin: boolean;
  title: string;
}

export interface BurgerMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  drawerId: string;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  activeTab: string;
  onNavigate: (tab: string) => void;
  currentUser: UserProfile | null;
  isGuest: boolean;
  effectiveAccesses: AccessPermission[];
  isSuperAdmin: boolean;
  isRegieOnly: boolean;
  currentGroup: Group | null;
  groups: Group[];
  onSwitchGroup: (groupId: string) => void;
  isOffline: boolean;
  syncStatus: string;
  syncConfig: SyncDisplayConfig;
  onSyncNow: () => Promise<void> | void;
  onSignOut: () => void;
  onExitGuestMode: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  resolvedMenuConfig: NavigationMenuConfig;
  isMenuItemVisible: (itemId: MenuItemId) => boolean;
  unreadNotificationsCount: number;
  isMetronomeOpen: boolean;
  isMetronomeActive: boolean;
  onOpenMetronome: () => void;
  isPianoOpen: boolean;
  onOpenPiano: () => void;
  isTunerOpen: boolean;
  onOpenTuner: () => void;
  onPromptInstall: () => void;
  isUpdateAvailable: boolean;
  isApplyingUpdate: boolean;
  isCheckingUpdate: boolean;
  appBuildInfo: { buildId: string; displayLabel: string };
  onCheckForManualUpdate: () => Promise<void> | void;
  onApplyAppUpdate: () => Promise<void> | void;
}

const TOOL_ITEM_IDS = new Set<MenuItemId>(['metronome', 'piano', 'tuner']);

const ACCESS_BADGE_STYLES: Record<AccessPermission, string> = {
  admin: 'bg-blue-50 dark:bg-blue-950/60 border-blue-300/80 dark:border-blue-500/40 text-blue-700 dark:text-blue-300',
  membre: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300/80 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300',
  regie: 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-300/80 dark:border-cyan-500/40 text-cyan-700 dark:text-cyan-300'
};

export const BurgerMenuDrawer: React.FC<BurgerMenuDrawerProps> = ({
  isOpen,
  onClose,
  drawerId,
  triggerRef,
  activeTab,
  onNavigate,
  currentUser,
  isGuest,
  effectiveAccesses,
  isSuperAdmin,
  isRegieOnly,
  currentGroup,
  groups,
  onSwitchGroup,
  isOffline,
  syncStatus,
  syncConfig,
  onSyncNow,
  onSignOut,
  onExitGuestMode,
  theme,
  onToggleTheme,
  resolvedMenuConfig,
  isMenuItemVisible,
  unreadNotificationsCount,
  isMetronomeOpen,
  isMetronomeActive,
  onOpenMetronome,
  isPianoOpen,
  onOpenPiano,
  isTunerOpen,
  onOpenTuner,
  onPromptInstall,
  isUpdateAvailable,
  isApplyingUpdate,
  isCheckingUpdate,
  appBuildInfo,
  onCheckForManualUpdate,
  onApplyAppUpdate
}) => {
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  const SyncIconComponent = syncConfig.icon;
  const normalizedAccesses = useMemo(
    () => normalizeAccessList(effectiveAccesses),
    [effectiveAccesses]
  );

  // Close via Escape through shared modal stack
  useModalEscape(isOpen, onClose);

  // Lock body scroll while drawer is open and restore focus on close
  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const raf = window.requestAnimationFrame(() => {
        closeButtonRef.current?.focus();
      });

      return () => {
        window.cancelAnimationFrame(raf);
        document.body.style.overflow = previousOverflow;
      };
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, [isOpen, triggerRef]);

  const visibleGroups = useMemo(
    () =>
      resolvedMenuConfig.groups
        .map(group => ({
          ...group,
          visibleItems: group.items.filter(isMenuItemVisible)
        }))
        .filter(group => group.visibleItems.length > 0),
    [resolvedMenuConfig, isMenuItemVisible]
  );

  const triggerItemAction = (itemId: MenuItemId) => {
    switch (itemId) {
      case 'dashboard':
      case 'repertoire':
      case 'setlists':
      case 'planning':
      case 'presentation':
      case 'members':
      case 'groups':
      case 'superadmin':
      case 'settings':
      case 'roadmap':
      case 'changelog':
        onNavigate(itemId);
        return;
      case 'metronome':
        onOpenMetronome();
        onClose();
        return;
      case 'piano':
        onOpenPiano();
        onClose();
        return;
      case 'tuner':
        onOpenTuner();
        onClose();
        return;
      case 'install_pwa':
        onPromptInstall();
        onClose();
        return;
      default:
        return;
    }
  };

  // Focus trap (Tab / Shift+Tab) and arrow-key navigation across drawer controls
  const handleDrawerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as Element | null)?.closest?.('[data-app-select-portal="true"]')) return;
    const container = drawerRef.current;
    if (!container) return;

    if (e.key === 'Tab') {
      const focusables = (
        Array.from(
          container.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ) as HTMLElement[]
      ).filter(el => el.offsetParent !== null);
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (e.shiftKey) {
        if (!active || active === first || !container.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !container.contains(active)) {
        e.preventDefault();
        first.focus();
      }
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      const active = document.activeElement as HTMLElement | null;
      if (active?.getAttribute('role') === 'combobox') return;

      const navItems = (
        Array.from(
          container.querySelectorAll('[data-drawer-nav-item="true"]:not([disabled])')
        ) as HTMLElement[]
      ).filter(el => el.offsetParent !== null);
      if (navItems.length === 0) return;

      if (e.key === 'Home') {
        e.preventDefault();
        navItems[0].focus();
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        navItems[navItems.length - 1].focus();
        return;
      }

      const idx = active ? navItems.indexOf(active) : -1;
      if (idx >= 0) {
        e.preventDefault();
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = (idx + delta + navItems.length) % navItems.length;
        navItems[nextIdx].focus();
      }
    }
  };

  const getRowClass = (isActive: boolean, accent: 'blue' | 'amber' | 'purple' = 'blue') => {
    const activeStyle =
      accent === 'amber'
        ? 'bg-amber-50 dark:bg-amber-950/45 border-amber-400/75 dark:border-amber-500/50 text-amber-900 dark:text-amber-200'
        : accent === 'purple'
          ? 'bg-purple-50 dark:bg-purple-950/45 border-purple-400/75 dark:border-purple-500/50 text-purple-900 dark:text-purple-200'
          : 'bg-blue-50 dark:bg-blue-950/45 border-blue-400/75 dark:border-blue-500/50 text-blue-800 dark:text-blue-200';
    const ringStyle =
      accent === 'amber'
        ? 'focus-visible:ring-amber-500/60'
        : accent === 'purple'
          ? 'focus-visible:ring-purple-500/60'
          : 'focus-visible:ring-blue-500/60';

    return `w-full min-h-[36px] sm:min-h-[38px] text-left px-3 py-1.5 rounded-lg border flex items-center justify-between gap-2.5 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 ${ringStyle} cursor-pointer ${
      isActive
        ? `${activeStyle} font-semibold`
        : 'bg-white dark:bg-[#16161B] border-slate-200 dark:border-[#262632] text-slate-800 dark:text-gray-200 font-medium hover:bg-slate-50 dark:hover:bg-[#1E1E26] hover:border-slate-300 dark:hover:border-[#363646] hover:text-slate-900 dark:hover:text-white'
    }`;
  };

  const getToolTileClass = (isActive: boolean, isRunning = false) => {
    if (isActive) {
      return 'min-h-[74px] w-full px-2 py-2.5 rounded-xl border border-blue-400/75 dark:border-blue-500/55 bg-blue-50 dark:bg-blue-950/45 text-blue-800 dark:text-blue-200 flex flex-col items-center justify-center gap-1.5 text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer';
    }
    if (isRunning) {
      return 'min-h-[74px] w-full px-2 py-2.5 rounded-xl border border-emerald-400/70 dark:border-emerald-500/45 bg-emerald-50/70 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-200 flex flex-col items-center justify-center gap-1.5 text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 cursor-pointer';
    }
    return 'min-h-[74px] w-full px-2 py-2.5 rounded-xl border border-slate-200 dark:border-[#262632] bg-white dark:bg-[#16161B] text-slate-800 dark:text-gray-200 hover:bg-slate-50 dark:hover:bg-[#1E1E26] hover:border-slate-300 dark:hover:border-[#363646] hover:text-slate-900 dark:hover:text-white flex flex-col items-center justify-center gap-1.5 text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer';
  };

  const renderToolTile = (itemId: MenuItemId) => {
    switch (itemId) {
      case 'metronome':
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            onClick={() => triggerItemAction('metronome')}
            aria-pressed={isMetronomeOpen}
            className={getToolTileClass(isMetronomeOpen, isMetronomeActive)}
            title="Métronome universel autonome"
          >
            <MetronomeIcon
              className={`w-5 h-5 shrink-0 ${
                isMetronomeActive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-blue-600 dark:text-blue-400'
              }`}
            />
            <span className="text-[11px] font-semibold leading-tight whitespace-nowrap">
              Métronome
            </span>
            {isMetronomeActive && (
              <span className="text-[10px] font-mono leading-none text-emerald-700 dark:text-emerald-300">
                Actif
              </span>
            )}
          </button>
        );
      case 'piano':
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            onClick={() => triggerItemAction('piano')}
            aria-pressed={isPianoOpen}
            className={getToolTileClass(isPianoOpen)}
            title="Ouvrir le mini clavier"
          >
            <Piano className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="text-[11px] font-semibold leading-tight whitespace-nowrap">
              Clavier
            </span>
          </button>
        );
      case 'tuner':
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            onClick={() => triggerItemAction('tuner')}
            aria-pressed={isTunerOpen}
            className={getToolTileClass(isTunerOpen)}
            title="Ouvrir l'accordeur"
          >
            <Gauge className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="text-[11px] font-semibold leading-tight whitespace-nowrap">
              Accordeur
            </span>
          </button>
        );
      default:
        return null;
    }
  };

  const renderMenuItemRow = (itemId: MenuItemId) => {
    switch (itemId) {
      case 'dashboard': {
        const isActive = activeTab === 'dashboard';
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => triggerItemAction('dashboard')}
            className={getRowClass(isActive)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <LayoutDashboard className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Mon espace</span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              {unreadNotificationsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-blue-100 dark:bg-blue-900/60 text-[11px] font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-300 leading-none">
                  {unreadNotificationsCount}
                </span>
              )}
              {isActive && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
            </span>
          </button>
        );
      }
      case 'repertoire': {
        const isActive = activeTab === 'repertoire';
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => triggerItemAction('repertoire')}
            className={getRowClass(isActive)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Music2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Répertoire</span>
            </span>
            {isActive && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
          </button>
        );
      }
      case 'setlists': {
        const isActive = activeTab === 'setlists';
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => triggerItemAction('setlists')}
            className={getRowClass(isActive)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <ListMusic className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Setlists</span>
            </span>
            {isActive && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
          </button>
        );
      }
      case 'planning': {
        const isActive = activeTab === 'planning';
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => triggerItemAction('planning')}
            className={getRowClass(isActive)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <CalendarCheck2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Planning</span>
            </span>
            {isActive && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
          </button>
        );
      }
      case 'presentation': {
        const isActive = activeTab === 'presentation';
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => triggerItemAction('presentation')}
            className={getRowClass(isActive)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Tv className={`w-4 h-4 shrink-0 ${isRegieOnly ? 'text-cyan-700 dark:text-cyan-400' : 'text-blue-600 dark:text-blue-400'}`} />
              <span className="truncate">{isRegieOnly ? 'Projections' : 'Mode Projection'}</span>
            </span>
            {isActive && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
          </button>
        );
      }
      case 'library_switcher':
        return (
          <div key={itemId} className="space-y-1.5 pt-0.5 pb-1">
            <label className="block px-1 text-[11px] font-medium text-slate-600 dark:text-gray-400">
              Espace actif
            </label>
            <AppSelect
              ariaLabel="Changer d'espace"
              value={currentGroup?.id || ''}
              onChange={(val) => {
                if (val) onSwitchGroup(val);
                onClose();
              }}
              options={groups.map(g => ({ value: g.id, label: g.name }))}
              triggerClassName="w-full min-h-[36px] sm:min-h-[38px] bg-white dark:bg-[#16161B] border border-slate-200 dark:border-[#262632] hover:border-slate-300 dark:hover:border-[#363646] rounded-lg px-3 py-1.5 text-[13px] text-slate-900 dark:text-white font-medium"
            />
          </div>
        );
      case 'members': {
        const isActive = activeTab === 'members';
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => triggerItemAction('members')}
            className={getRowClass(isActive)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Users className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Membres</span>
            </span>
            {isActive && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
          </button>
        );
      }
      case 'groups': {
        const isActive = activeTab === 'groups';
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => triggerItemAction('groups')}
            className={getRowClass(isActive)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Library className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Espaces</span>
            </span>
            {isActive && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
          </button>
        );
      }
      case 'superadmin': {
        const isActive = activeTab === 'superadmin';
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => triggerItemAction('superadmin')}
            className={getRowClass(isActive, 'amber')}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">Admin Suprême</span>
            </span>
            {isActive && <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />}
          </button>
        );
      }
      case 'metronome':
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-pressed={isMetronomeOpen}
            onClick={() => triggerItemAction('metronome')}
            className={getRowClass(isMetronomeOpen)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <MetronomeIcon className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Métronome</span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              {isMetronomeActive && (
                <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                  Actif
                </span>
              )}
              {isMetronomeOpen && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
            </span>
          </button>
        );
      case 'piano':
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-pressed={isPianoOpen}
            onClick={() => triggerItemAction('piano')}
            className={getRowClass(isPianoOpen)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Piano className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Mini clavier</span>
            </span>
            {isPianoOpen && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
          </button>
        );
      case 'tuner':
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-pressed={isTunerOpen}
            onClick={() => triggerItemAction('tuner')}
            className={getRowClass(isTunerOpen)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Gauge className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Accordeur</span>
            </span>
            {isTunerOpen && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
          </button>
        );
      case 'settings': {
        const isActive = activeTab === 'settings';
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => triggerItemAction('settings')}
            className={getRowClass(isActive, 'purple')}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Sliders className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
              <span className="truncate">Réglages</span>
            </span>
            {isActive && <Check className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />}
          </button>
        );
      }
      case 'roadmap': {
        const isActive = activeTab === 'roadmap';
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => triggerItemAction('roadmap')}
            className={getRowClass(isActive)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <RoadmapIcon className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Roadmap &amp; Bugs</span>
            </span>
            {isActive && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
          </button>
        );
      }
      case 'changelog': {
        const isActive = activeTab === 'changelog';
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => triggerItemAction('changelog')}
            className={getRowClass(isActive)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Nouveautés &amp; Mises à jour</span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              {isUpdateAvailable && (
                <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                  MàJ
                </span>
              )}
              {isActive && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
            </span>
          </button>
        );
      }
      case 'install_pwa':
        return (
          <button
            key={itemId}
            type="button"
            data-drawer-nav-item="true"
            onClick={() => triggerItemAction('install_pwa')}
            className="w-full min-h-[36px] sm:min-h-[38px] text-left px-3 py-1.5 rounded-lg border border-blue-500/40 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-[13px] font-semibold flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span className="truncate">Installer l&apos;application</span>
          </button>
        );
      default:
        return null;
    }
  };

  if (typeof document === 'undefined') return null;

  const displayName = currentUser
    ? formatMemberDisplayName(currentUser)
    : isGuest
      ? 'Visiteur'
      : 'Non connecté';

  // Keep badges concise: show Admin once when full access, else individual role badges
  const profileAccessBadges: Array<{ key: string; label: string; className: string }> = [];
  if (currentUser) {
    if (isSuperAdmin) {
      profileAccessBadges.push({
        key: 'superadmin',
        label: 'Admin Suprême',
        className: 'bg-amber-50 dark:bg-amber-950/60 border-amber-300/80 dark:border-amber-500/45 text-amber-800 dark:text-amber-300'
      });
    }
    if (normalizedAccesses.includes('admin')) {
      profileAccessBadges.push({
        key: 'admin',
        label: 'Admin · Complet',
        className: ACCESS_BADGE_STYLES.admin
      });
    } else {
      for (const acc of normalizedAccesses) {
        profileAccessBadges.push({
          key: acc,
          label: acc === 'membre' ? 'Membre' : 'Régie',
          className: ACCESS_BADGE_STYLES[acc]
        });
      }
    }
  } else if (isGuest) {
    profileAccessBadges.push({
      key: 'guest',
      label: 'Lecture seule',
      className: ACCESS_BADGE_STYLES.regie
    });
  }

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className="no-print fixed inset-0 z-[120] flex justify-end"
          onKeyDown={handleDrawerKeyDown}
        >
          {/* Voile de fond */}
          <motion.div
            aria-hidden="true"
            initial={MODAL_BACKDROP_MOTION.initial}
            animate={MODAL_BACKDROP_MOTION.animate}
            exit={MODAL_BACKDROP_MOTION.exit}
            transition={MODAL_BACKDROP_MOTION.transition}
            onClick={(e) => {
              if ((e.target as Element | null)?.closest?.('[data-app-select-portal="true"]')) return;
              onClose();
            }}
            className="fixed inset-0 bg-slate-950/45 dark:bg-black/65 backdrop-blur-[2px]"
          />

          {/* Tiroir latéral droit */}
          <motion.div
            ref={drawerRef}
            id={drawerId}
            role="dialog"
            aria-modal="true"
            aria-label="Menu de navigation"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: STAGE_EASE }}
            className="relative z-[121] flex flex-col w-[min(92vw,360px)] h-[100dvh] bg-white dark:bg-[#111112] border-l border-slate-200 dark:border-[#24242C] text-slate-900 dark:text-[#E5E7EB] shadow-2xl pt-[var(--safe-top)] pr-[var(--safe-right)]"
          >
            {/* 1. En-tête profil & actions rapides */}
            <div className="shrink-0 px-4 pt-3.5 pb-3 bg-slate-50/90 dark:bg-[#15151A] border-b border-slate-200 dark:border-[#24242C] space-y-3">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className="relative shrink-0 mt-0.5">
                    <UserAvatar
                      displayName={currentUser ? displayName : undefined}
                      sizeClass="w-10 h-10 text-sm"
                      iconClass="w-4 h-4"
                      fallbackClassName="bg-white dark:bg-[#1D1D24] border border-slate-300 dark:border-[#343442] text-slate-900 dark:text-white"
                    />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-slate-50 dark:border-[#15151A] ${syncConfig.dotColor}`}
                      title={syncConfig.title}
                      aria-hidden="true"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-title text-[15px] font-bold text-slate-900 dark:text-white leading-snug line-clamp-2 break-words">
                      {displayName}
                    </p>
                    {currentGroup?.name && (
                      <p className="text-[11px] text-slate-600 dark:text-gray-400 truncate leading-tight">
                        {currentGroup.name}
                      </p>
                    )}
                    {profileAccessBadges.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {profileAccessBadges.map(badge => (
                          <span
                            key={badge.key}
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-semibold leading-none whitespace-nowrap ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={onClose}
                  aria-label="Fermer le menu"
                  title="Fermer (Échap)"
                  className="shrink-0 w-9 h-9 rounded-lg border border-slate-200 dark:border-[#2C2C38] bg-white dark:bg-[#1B1B22] hover:bg-slate-100 dark:hover:bg-[#25252E] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Barre d'actions rapides uniformisées (icônes uniquement) */}
              <div className="flex items-center gap-2">
                {!isGuest && (
                  <button
                    type="button"
                    disabled={syncStatus === 'syncing' || isOffline}
                    onClick={async (e) => {
                      e.stopPropagation();
                      await onSyncNow();
                    }}
                    title={isOffline ? 'Hors-ligne' : syncStatus === 'syncing' ? 'Synchronisation...' : `Synchroniser (${syncConfig.label})`}
                    aria-label={isOffline ? 'Hors-ligne' : `Synchroniser (${syncConfig.label})`}
                    className={`flex-1 min-h-[36px] sm:min-h-[38px] rounded-lg border inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer disabled:opacity-65 ${
                      syncStatus === 'syncing'
                        ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400/70 dark:border-blue-500/50 text-blue-700 dark:text-blue-300'
                        : 'bg-white dark:bg-[#1B1B22] border-slate-200 dark:border-[#2C2C38] text-slate-800 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#24242E] hover:border-slate-300 dark:hover:border-[#3A3A48]'
                    }`}
                  >
                    <SyncIconComponent
                      className={`w-4 h-4 shrink-0 ${
                        syncConfig.spin ? 'animate-spin text-blue-600 dark:text-blue-400' : ''
                      }`}
                    />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={theme === 'light' ? 'Activer le mode sombre' : 'Activer le mode clair'}
                  title={theme === 'light' ? 'Passer en mode sombre' : 'Passer en mode clair'}
                  className="flex-1 min-h-[36px] sm:min-h-[38px] rounded-lg border border-slate-200 dark:border-[#2C2C38] bg-white dark:bg-[#1B1B22] hover:bg-slate-100 dark:hover:bg-[#24242E] hover:border-slate-300 dark:hover:border-[#3A3A48] text-slate-800 dark:text-gray-200 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                >
                  {theme === 'light' ? (
                    <Moon className="w-4 h-4 text-blue-600 shrink-0" />
                  ) : (
                    <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                </button>

                {currentUser && (
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      onClose();
                    }}
                    title="Déconnexion"
                    aria-label="Déconnexion"
                    className="flex-1 min-h-[36px] sm:min-h-[38px] rounded-lg border border-rose-300/80 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                  </button>
                )}

                {isGuest && (
                  <button
                    type="button"
                    onClick={() => {
                      onExitGuestMode();
                      onClose();
                    }}
                    title="Se connecter / Quitter le mode invité"
                    aria-label="Se connecter"
                    className="flex-1 min-h-[36px] sm:min-h-[38px] rounded-lg border border-blue-400/70 dark:border-blue-500/45 bg-blue-50 dark:bg-blue-950/45 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                  </button>
                )}
              </div>
            </div>

            {/* 2. Corps défilant des groupes */}
            <nav
              aria-label="Sections principales"
              className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 space-y-4"
            >
              {visibleGroups.map((group) => {
                const isToolsGroup = group.id === 'tools';
                const toolItems = isToolsGroup
                  ? group.visibleItems.filter(id => TOOL_ITEM_IDS.has(id))
                  : [];
                const rowItems = isToolsGroup
                  ? group.visibleItems.filter(id => !TOOL_ITEM_IDS.has(id))
                  : group.visibleItems;

                return (
                  <section key={group.id} aria-labelledby={`drawer-group-${group.id}`} className="space-y-1.5">
                    <h2
                      id={`drawer-group-${group.id}`}
                      className="px-1 text-[11px] font-semibold tracking-wide text-slate-500 dark:text-gray-400"
                    >
                      {group.label}
                    </h2>

                    {toolItems.length > 0 && (
                      <div className="grid grid-cols-3 gap-2">
                        {toolItems.map(renderToolTile)}
                      </div>
                    )}

                    {rowItems.length > 0 && (
                      <div className="space-y-1.5">
                        {rowItems.map(renderMenuItemRow)}
                      </div>
                    )}
                  </section>
                );
              })}
            </nav>

            {/* 4. Pied de tiroir fixe */}
            <div className="shrink-0 px-4 pt-2.5 pb-[max(0.75rem,var(--safe-bottom))] bg-slate-50/90 dark:bg-[#15151A] border-t border-slate-200 dark:border-[#24242C] space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-gray-400">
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
                    onClose();
                    await onApplyAppUpdate();
                  } else {
                    await onCheckForManualUpdate();
                  }
                }}
                className={`w-full min-h-[36px] sm:min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-colors cursor-pointer disabled:opacity-60 ${
                  isUpdateAvailable
                    ? 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white shadow-sm'
                    : 'bg-white dark:bg-[#1B1B22] hover:bg-slate-100 dark:hover:bg-[#25252E] text-slate-800 dark:text-gray-200 border-slate-300 dark:border-[#323240]'
                }`}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isCheckingUpdate || isApplyingUpdate
                      ? 'animate-spin'
                      : isUpdateAvailable
                        ? 'text-white'
                        : 'text-blue-600 dark:text-blue-400'
                  }`}
                />
                <span className="truncate">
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
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
