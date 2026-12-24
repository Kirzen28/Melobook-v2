import React from 'react';
import { MemberNotificationItem } from '../../types';
import { Bell, Check } from 'lucide-react';

export interface DashboardNotificationsBlockProps {
  effectiveHeight: any;
  effectiveWidth: any;
  filteredNotifications: any;
  handleNotificationAction: (item: MemberNotificationItem) => Promise<void>;
  index: number;
  markAllNotificationsRead: () => Promise<void>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  notifFilter: 'all' | 'unread';
  padClass: string;
  renderBlockCustomizeBar: (index: number, effectiveWidth: any, effectiveHeight: any) => React.ReactNode;
  sectionHeightClass: string;
  setNotifFilter: React.Dispatch<React.SetStateAction<'all' | 'unread'>>;
  unreadNotificationsCount: number;
}

export const DashboardNotificationsBlock: React.FC<DashboardNotificationsBlockProps> = ({
  effectiveHeight,
  effectiveWidth,
  filteredNotifications,
  handleNotificationAction,
  index,
  markAllNotificationsRead,
  markNotificationRead,
  notifFilter,
  padClass,
  renderBlockCustomizeBar,
  sectionHeightClass,
  setNotifFilter,
  unreadNotificationsCount,
}) => {
      const notifScrollClass =
        effectiveHeight === 'compact'
          ? 'max-h-[210px]'
          : effectiveHeight === 'tall'
            ? 'max-h-[540px]'
            : 'max-h-[340px]';

      return (
        <section
          className={`bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl ${padClass} space-y-4 ${sectionHeightClass}`}
        >
          {renderBlockCustomizeBar(index, effectiveWidth, effectiveHeight)}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Notifications
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D]">
                <button
                  type="button"
                  onClick={() => setNotifFilter('all')}
                  className={`px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors ${
                    notifFilter === 'all'
                      ? 'bg-white dark:bg-[#27272A] border-slate-300 dark:border-[#3A3A44] text-slate-900 dark:text-white shadow-xs'
                      : 'border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Toutes
                </button>
                <button
                  type="button"
                  onClick={() => setNotifFilter('unread')}
                  className={`px-2 py-1 rounded-md border text-[11px] font-semibold tabular-nums cursor-pointer transition-colors ${
                    notifFilter === 'unread'
                      ? 'bg-white dark:bg-[#27272A] border-slate-300 dark:border-[#3A3A44] text-slate-900 dark:text-white shadow-xs'
                      : 'border-transparent text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Non lues ({unreadNotificationsCount})
                </button>
              </div>

              {unreadNotificationsCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead()}
                  className="px-2 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] border border-slate-300 dark:border-[#333] text-[11px] font-semibold text-blue-600 dark:text-blue-400 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Tout lire
                </button>
              )}
            </div>
          </div>

          {filteredNotifications.length === 0 ? (
            <div className="py-5 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4">
              <p className="text-xs font-medium text-slate-600 dark:text-gray-400">
                {notifFilter === 'unread'
                  ? 'Aucune notification non lue.'
                  : 'Aucune notification récente pour votre profil.'}
              </p>
            </div>
          ) : (
            <div className={`divide-y divide-slate-200 dark:divide-[#222224] ${notifScrollClass} overflow-y-auto pr-1`}>
              {filteredNotifications.slice(0, 15).map((item) => (
                <div
                  key={item.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs truncate ${
                          item.unread
                            ? 'font-bold text-slate-900 dark:text-white'
                            : 'font-medium text-slate-700 dark:text-gray-300'
                        }`}
                      >
                        {item.title}
                      </span>
                      {item.unread && (
                        <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                          Nouveau
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.actionLabel && (
                      <button
                        type="button"
                        onClick={() => handleNotificationAction(item)}
                        className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-blue-600 hover:text-white border border-slate-300 dark:border-[#333] hover:border-blue-500 text-[11px] font-semibold text-slate-800 dark:text-gray-200 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {item.actionLabel}
                      </button>
                    )}
                    {item.unread && (
                      <button
                        type="button"
                        onClick={() => markNotificationRead(item.id)}
                        className="p-1.5 rounded-md bg-white dark:bg-[#141418] hover:bg-slate-200/70 dark:hover:bg-[#25252B] border border-slate-200 dark:border-[#2C2C34] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                        title="Marquer comme lu"
                        aria-label="Marquer comme lu"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      );
};
