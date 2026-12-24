import React, { useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  Clock,
  ListMusic,
  MessageSquare,
  Music2,
  Settings,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MemberNotificationCategory, MemberNotificationItem } from '../types';
import { NOTIFICATION_CATEGORY_LABELS } from '../utils/notificationUtils';
import { AppSelect, AppSelectOption } from './AppSelect';
import { ResponsivePopoverSheet } from './ResponsivePopoverSheet';

const CATEGORY_FILTER_OPTIONS: AppSelectOption[] = [
  { value: 'all', label: 'Toutes les catégories' },
  { value: 'availability', label: NOTIFICATION_CATEGORY_LABELS.availability },
  { value: 'assignment', label: NOTIFICATION_CATEGORY_LABELS.assignment },
  { value: 'rehearsal', label: NOTIFICATION_CATEGORY_LABELS.rehearsal },
  { value: 'setlist', label: NOTIFICATION_CATEGORY_LABELS.setlist },
  { value: 'songs', label: NOTIFICATION_CATEGORY_LABELS.songs },
  { value: 'roadmap', label: NOTIFICATION_CATEGORY_LABELS.roadmap },
  { value: 'changelog', label: NOTIFICATION_CATEGORY_LABELS.changelog },
];

function renderCategoryIcon(category: MemberNotificationCategory) {
  switch (category) {
    case 'availability':
      return <CalendarClock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />;
    case 'assignment':
      return <Bell className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />;
    case 'rehearsal':
      return <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />;
    case 'setlist':
      return <ListMusic className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />;
    case 'songs':
      return <Music2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />;
    case 'roadmap':
      return <MessageSquare className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />;
    case 'changelog':
      return <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />;
  }
}

export const NotificationsBellPanel: React.FC = () => {
  const {
    isGuest,
    memberNotifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    handleMemberNotificationAction,
    openNotificationSettings,
  } = useApp();

  const [isOpen, setIsOpen] = useState(false);
  const [readFilter, setReadFilter] = useState<'all' | 'unread'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const filtered = useMemo(() => {
    return memberNotifications.filter((item) => {
      if (readFilter === 'unread' && !item.unread) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      return true;
    });
  }, [memberNotifications, readFilter, categoryFilter]);

  if (isGuest) return null;

  const onAction = async (item: MemberNotificationItem) => {
    setIsOpen(false);
    await handleMemberNotificationAction(item);
  };

  const onOpenSettings = () => {
    setIsOpen(false);
    openNotificationSettings();
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={
          unreadNotificationsCount > 0
            ? `Notifications (${unreadNotificationsCount} non lues)`
            : 'Notifications'
        }
        title="Notifications et rappels"
        className={`relative w-11 h-11 sm:w-9 sm:h-9 rounded-xl sm:rounded-md border transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 flex items-center justify-center cursor-pointer ${
          isOpen
            ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400/70 dark:border-blue-500/60 text-blue-700 dark:text-blue-300'
            : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-800 dark:text-gray-200 border-slate-300 dark:border-[#333]'
        }`}
      >
        <Bell className="w-4 h-4" />
        {unreadNotificationsCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold tabular-nums leading-none flex items-center justify-center border-2 border-white dark:border-[#111112] shadow-xs pointer-events-none">
            {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
          </span>
        )}
      </button>

      {isOpen && (
        <ResponsivePopoverSheet
          onClose={() => setIsOpen(false)}
          mobileTitle="Notifications & rappels"
          ariaLabel="Panneau de notifications"
          desktopClassName="absolute right-0 mt-2 w-[380px] max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-var(--app-header-offset)-1rem)] flex flex-col bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#242428] rounded-xl shadow-2xl p-3 z-50 text-xs"
        >
          <div className="space-y-3 flex flex-col min-h-0">
            {/* En-tête */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-[#222224]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Bell className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    Notifications & rappels
                  </h3>
                  <p className="text-[10px] text-slate-500 dark:text-gray-400 tabular-nums">
                    {unreadNotificationsCount} non lue{unreadNotificationsCount > 1 ? 's' : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {unreadNotificationsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllNotificationsRead()}
                    className="px-2 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] border border-slate-300 dark:border-[#333] text-[11px] font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1 transition-colors cursor-pointer"
                    title="Tout marquer comme lu"
                  >
                    <CheckCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span className="hidden sm:inline">Tout lire</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenSettings}
                  aria-label="Ouvrir les préférences de notifications"
                  title="Préférences de notifications"
                  className="w-8 h-8 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Filtres */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D] shrink-0">
                <button
                  type="button"
                  onClick={() => setReadFilter('all')}
                  className={`flex-1 sm:flex-none px-2.5 py-1.5 sm:py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                    readFilter === 'all'
                      ? 'bg-white dark:bg-[#27272A] border-slate-300 dark:border-[#3A3A44] text-slate-900 dark:text-white shadow-xs'
                      : 'border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Toutes
                </button>
                <button
                  type="button"
                  onClick={() => setReadFilter('unread')}
                  className={`flex-1 sm:flex-none px-2.5 py-1.5 sm:py-1 rounded-md border text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                    readFilter === 'unread'
                      ? 'bg-white dark:bg-[#27272A] border-slate-300 dark:border-[#3A3A44] text-slate-900 dark:text-white shadow-xs'
                      : 'border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Non lues ({unreadNotificationsCount})
                </button>
              </div>

              <div className="flex-1 min-w-0">
                <AppSelect
                  value={categoryFilter}
                  onChange={setCategoryFilter}
                  options={CATEGORY_FILTER_OPTIONS}
                  size="sm"
                  ariaLabel="Filtrer par catégorie de notification"
                  menuAlign="right"
                />
              </div>
            </div>

            {/* Liste */}
            {filtered.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-xl px-4 bg-slate-50/60 dark:bg-[#141417]">
                <p className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                  {readFilter === 'unread'
                    ? 'Aucune notification non lue.'
                    : 'Aucune notification pour ce filtre.'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-1">
                  Configurez vos délais de rappel dans les réglages.
                </p>
              </div>
            ) : (
              <div className="overflow-y-auto max-h-[55dvh] sm:max-h-[380px] space-y-2 pr-0.5">
                {filtered.slice(0, 25).map((item) => (
                  <div
                    key={item.id}
                    className={`p-2.5 rounded-xl border transition-colors flex items-start gap-2.5 ${
                      item.unread
                        ? 'bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-500/30'
                        : 'bg-slate-50/70 dark:bg-[#16161A] border-slate-200/80 dark:border-[#26262E]'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-lg bg-white dark:bg-[#1C1C20] border border-slate-200 dark:border-[#2E2E36] flex items-center justify-center shrink-0 mt-0.5">
                      {renderCategoryIcon(item.category)}
                    </span>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-xs leading-snug ${
                            item.unread
                              ? 'font-bold text-slate-900 dark:text-white'
                              : 'font-medium text-slate-700 dark:text-gray-300'
                          }`}
                        >
                          {item.title}
                        </p>
                        {item.unread && (
                          <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1" aria-hidden="true" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-gray-400 leading-snug">
                        {item.description}
                      </p>
                      <div className="flex items-center gap-1.5 pt-1">
                        {item.actionLabel && (
                          <button
                            type="button"
                            onClick={() => void onAction(item)}
                            className="px-2.5 py-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C20] hover:bg-blue-600 hover:text-white border border-slate-300 dark:border-[#333] hover:border-blue-500 text-[11px] font-semibold text-slate-800 dark:text-gray-200 transition-colors cursor-pointer"
                          >
                            {item.actionLabel}
                          </button>
                        )}
                        {item.unread && (
                          <button
                            type="button"
                            onClick={() => void markNotificationRead(item.id)}
                            className="px-2 py-1 rounded-lg bg-white dark:bg-[#141418] hover:bg-slate-200/70 dark:hover:bg-[#25252B] border border-slate-200 dark:border-[#2C2C34] text-[11px] font-medium text-slate-600 dark:text-gray-300 flex items-center gap-1 transition-colors cursor-pointer"
                            title="Marquer comme lu"
                          >
                            <Check className="w-3 h-3" />
                            <span>Lu</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </ResponsivePopoverSheet>
      )}
    </div>
  );
};
