import React from 'react';
import { Bell, BellRing, ChevronDown, Send, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AvailabilityReminderDaysOption,
  EventLeadDaysOption,
  EventLeadHoursOption,
  MemberNotificationCategory,
} from '../types';
import {
  AVAILABILITY_REMINDER_DAYS_OPTIONS,
  EVENT_LEAD_DAYS_OPTIONS,
  EVENT_LEAD_HOURS_OPTIONS,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY_LABELS,
} from '../utils/notificationUtils';
import { AppSelect } from './AppSelect';

interface NotificationSettingsSectionProps {
  isOpen: boolean;
  onToggle: () => void;
}

const SwitchRow: React.FC<{
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, description, checked, disabled, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
      disabled
        ? 'opacity-50 cursor-not-allowed bg-slate-50 dark:bg-[#141416] border-slate-200 dark:border-[#242428]'
        : checked
          ? 'bg-blue-50/50 dark:bg-blue-950/20 border-blue-300/70 dark:border-blue-500/40 cursor-pointer'
          : 'bg-slate-50 dark:bg-[#141416] border-slate-200 dark:border-[#242428] hover:border-slate-300 dark:hover:border-[#34343C] cursor-pointer'
    }`}
  >
    <div className="min-w-0">
      <p className="text-xs font-semibold text-slate-900 dark:text-white">{label}</p>
      {description && (
        <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">{description}</p>
      )}
    </div>
    <span
      className={`w-10 h-5.5 rounded-full p-0.5 shrink-0 transition-colors border flex items-center ${
        checked
          ? 'bg-blue-600 border-blue-500 justify-end'
          : 'bg-slate-300 dark:bg-[#2E2E36] border-slate-400/50 dark:border-[#3A3A44] justify-start'
      }`}
    >
      <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
    </span>
  </button>
);

export const NotificationSettingsSection: React.FC<NotificationSettingsSectionProps> = ({
  isOpen,
  onToggle,
}) => {
  const {
    isGuest,
    notificationPreferences,
    updateNotificationPreferences,
    nativeNotificationPermission,
    enableNativeNotifications,
    sendTestNotification,
  } = useApp();

  if (isGuest) return null;

  const permBadge =
    nativeNotificationPermission === 'granted'
      ? {
          label: 'Activées',
          cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
        }
      : nativeNotificationPermission === 'denied'
        ? {
            label: 'Bloquées',
            cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
          }
        : nativeNotificationPermission === 'unsupported'
          ? {
              label: 'Non supportées',
              cls: 'bg-slate-500/15 text-slate-700 dark:text-gray-300 border-slate-500/30',
            }
          : {
              label: 'Désactivées',
              cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
            };

  const handleToggleCategory = (cat: MemberNotificationCategory, next: boolean) => {
    void updateNotificationPreferences({
      categories: {
        ...notificationPreferences.categories,
        [cat]: next,
      },
    });
  };

  return (
    <div
      id="settings-section-notifications"
      className="bg-white dark:bg-[#121214] border border-slate-200 dark:border-[#242428] rounded-xl overflow-hidden shadow-sm"
    >
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between hover:bg-slate-200/70 dark:hover:bg-[#161619] transition-colors cursor-pointer text-left"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-slate-900 dark:text-white text-sm">
                Notifications & Rappels
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${permBadge.cls}`}>
                {permBadge.label}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5">
              Alertes in-app et natives (Service Worker), délais de rappel et test de réception
            </p>
          </div>
        </div>
        <div
          className={`p-1.5 rounded-lg bg-slate-50 dark:bg-[#18181C] border border-slate-300 dark:border-[#2B2B30] text-slate-600 dark:text-gray-400 transition-transform duration-200 shrink-0 ${
            isOpen ? 'rotate-180 text-amber-600 dark:text-amber-400 border-amber-500/30' : ''
          }`}
        >
          <ChevronDown className="w-4 h-4" />
        </div>
      </button>

      <div className="accordion-grid" data-open={isOpen ? 'true' : 'false'}>
        <div className="accordion-inner">
          <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-[#222226] bg-white dark:bg-[#0E0E10] space-y-5">
            {/* Statut notifications natives */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#141416] border border-slate-200 dark:border-[#242428] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                {nativeNotificationPermission === 'granted' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : nativeNotificationPermission === 'denied' ? (
                  <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <BellRing className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Notifications natives sur cet appareil
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-gray-400 leading-relaxed">
                    {nativeNotificationPermission === 'granted'
                      ? 'Autorisées via le Service Worker lorsque Melobook est ouvert ou en arrière-plan.'
                      : nativeNotificationPermission === 'denied'
                        ? 'Bloquées par le navigateur. Réautorisez-les dans les paramètres du site.'
                        : nativeNotificationPermission === 'unsupported'
                          ? 'Ce navigateur ne prend pas en charge les notifications système.'
                          : 'Activez les alertes pour recevoir vos rappels même quand vous changez d’onglet.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {nativeNotificationPermission === 'default' && (
                  <button
                    type="button"
                    onClick={() => void enableNativeNotifications()}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>Activer</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void sendTestNotification()}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C20] hover:bg-slate-200 dark:hover:bg-[#25252A] text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#333] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Tester</span>
                </button>
              </div>
            </div>

            {/* Préférence globale envoi natif */}
            <SwitchRow
              label="Afficher les notifications natives (navigateur / mobile)"
              description="Désactive temporairement les pop-ups système tout en gardant la cloche in-app active."
              checked={notificationPreferences.nativeEnabled}
              onChange={(next) => void updateNotificationPreferences({ nativeEnabled: next })}
            />

            {/* Délais de rappel */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">
                Délais de rappel
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#141416] border border-slate-200 dark:border-[#242428] space-y-1.5">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-gray-300">
                    Rappel événement (jours)
                  </label>
                  <AppSelect
                    value={String(notificationPreferences.eventLeadDays)}
                    onChange={(val) =>
                      void updateNotificationPreferences({
                        eventLeadDays: Number(val) as EventLeadDaysOption,
                      })
                    }
                    options={EVENT_LEAD_DAYS_OPTIONS}
                    size="md"
                    ariaLabel="Délai de rappel événement en jours"
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#141416] border border-slate-200 dark:border-[#242428] space-y-1.5">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-gray-300">
                    Rappel événement (heures)
                  </label>
                  <AppSelect
                    value={String(notificationPreferences.eventLeadHours)}
                    onChange={(val) =>
                      void updateNotificationPreferences({
                        eventLeadHours: Number(val) as EventLeadHoursOption,
                      })
                    }
                    options={EVENT_LEAD_HOURS_OPTIONS}
                    size="md"
                    ariaLabel="Délai de rappel événement en heures"
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#141416] border border-slate-200 dark:border-[#242428] space-y-1.5">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-gray-300">
                    Rappel disponibilités
                  </label>
                  <AppSelect
                    value={String(notificationPreferences.availabilityReminderDays)}
                    onChange={(val) =>
                      void updateNotificationPreferences({
                        availabilityReminderDays: Number(val) as AvailabilityReminderDaysOption,
                      })
                    }
                    options={AVAILABILITY_REMINDER_DAYS_OPTIONS}
                    size="md"
                    ariaLabel="Délai de rappel de disponibilités"
                  />
                </div>
              </div>
            </div>

            {/* Catégories */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">
                Types de notifications actifs
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {NOTIFICATION_CATEGORIES.map((cat) => (
                  <SwitchRow
                    key={cat}
                    label={NOTIFICATION_CATEGORY_LABELS[cat]}
                    checked={Boolean(notificationPreferences.categories[cat])}
                    onChange={(next) => handleToggleCategory(cat, next)}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
