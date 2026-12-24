import React from 'react';
import { PlanningAvailabilityStatus, PlanningTeam } from '../../types';
import { getDateBadgePartsFr, getIsoYearMonth, isMemberTargetedByAvailabilityRequest } from '../../utils/dashboardUtils';
import { AVAILABILITY_STATUS_META, formatPlanningDateFr, isValidIsoDate } from '../../utils/planningUtils';
import { CalendarClock, ChevronDown, ChevronRight, ChevronUp, MessageSquarePlus, Trash2, UserCheck, X } from 'lucide-react';

export interface DashboardAvailabilitiesBlockProps {
  answeredMonthFilter: string;
  answeredMonthOptions: any;
  answeredStatusFilter: 'all' | PlanningAvailabilityStatus;
  assignmentMetaByDate: any;
  availMonthFilter: string;
  availNoteDrafts: Record<string, string>;
  availViewMode: 'pending' | 'answered';
  canAccessPlanning: boolean;
  canManagePlanning: boolean;
  deleteAvailabilityRequest: (id: string) => Promise<void>;
  effectiveHeight: any;
  effectiveWidth: any;
  filteredAnsweredDates: any;
  filteredUnansweredDates: any;
  getAvailabilityStatusVisual: (statusKey: PlanningAvailabilityStatus, active: boolean) => "bg-emerald-600 text-white border-emerald-500 shadow-xs" | "bg-white dark:bg-[#111112] border-slate-300 dark:border-[#2E2E32] text-slate-700 dark:text-gray-300 hover:border-emerald-500/60 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-500/5" | "bg-amber-500 text-white border-amber-400 shadow-xs" | "bg-white dark:bg-[#111112] border-slate-300 dark:border-[#2E2E32] text-slate-700 dark:text-gray-300 hover:border-amber-500/60 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-500/5" | "bg-rose-600 text-white border-rose-500 shadow-xs" | "bg-white dark:bg-[#111112] border-slate-300 dark:border-[#2E2E32] text-slate-700 dark:text-gray-300 hover:border-rose-500/60 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-500/5";
  handleSaveNoteOnly: (date: string) => Promise<void>;
  handleToggleAvailability: (date: string, status: PlanningAvailabilityStatus, showFeedback?: boolean) => Promise<void>;
  index: number;
  lastAvailFeedback: {
    date: string;
    status: PlanningAvailabilityStatus;
  } | null;
  myAnsweredUpcomingDates: any;
  myAvailabilitiesByDate: any;
  openNoteDate: string | null;
  padClass: string;
  pendingAvailabilityDatesCount: any;
  planningTeams: PlanningTeam[];
  renderAvailabilityIcon: (statusKey: PlanningAvailabilityStatus) => React.ReactNode;
  renderBlockCustomizeBar: (index: number, effectiveWidth: any, effectiveHeight: any) => React.ReactNode;
  sectionHeightClass: string;
  setActiveTab: (tab: 'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin') => void;
  setAnsweredMonthFilter: React.Dispatch<React.SetStateAction<string>>;
  setAnsweredStatusFilter: React.Dispatch<React.SetStateAction<'all' | PlanningAvailabilityStatus>>;
  setAvailMonthFilter: React.Dispatch<React.SetStateAction<string>>;
  setAvailNoteDrafts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setAvailViewMode: React.Dispatch<React.SetStateAction<'pending' | 'answered'>>;
  setLastAvailFeedback: React.Dispatch<React.SetStateAction<{
    date: string;
    status: PlanningAvailabilityStatus;
  } | null>>;
  setOpenNoteDate: React.Dispatch<React.SetStateAction<string | null>>;
  setShowAllAnswered: React.Dispatch<React.SetStateAction<boolean>>;
  setShowAllUnanswered: React.Dispatch<React.SetStateAction<boolean>>;
  showAllAnswered: boolean;
  showAllUnanswered: boolean;
  targetedRequests: any;
  todayIso: string;
  uid: any;
  unansweredMonthOptions: any;
  unansweredPlannedDates: any;
}

export const DashboardAvailabilitiesBlock: React.FC<DashboardAvailabilitiesBlockProps> = ({
  answeredMonthFilter,
  answeredMonthOptions,
  answeredStatusFilter,
  assignmentMetaByDate,
  availMonthFilter,
  availNoteDrafts,
  availViewMode,
  canAccessPlanning,
  canManagePlanning,
  deleteAvailabilityRequest,
  effectiveHeight,
  effectiveWidth,
  filteredAnsweredDates,
  filteredUnansweredDates,
  getAvailabilityStatusVisual,
  handleSaveNoteOnly,
  handleToggleAvailability,
  index,
  lastAvailFeedback,
  myAnsweredUpcomingDates,
  myAvailabilitiesByDate,
  openNoteDate,
  padClass,
  pendingAvailabilityDatesCount,
  planningTeams,
  renderAvailabilityIcon,
  renderBlockCustomizeBar,
  sectionHeightClass,
  setActiveTab,
  setAnsweredMonthFilter,
  setAnsweredStatusFilter,
  setAvailMonthFilter,
  setAvailNoteDrafts,
  setAvailViewMode,
  setLastAvailFeedback,
  setOpenNoteDate,
  setShowAllAnswered,
  setShowAllUnanswered,
  showAllAnswered,
  showAllUnanswered,
  targetedRequests,
  todayIso,
  uid,
  unansweredMonthOptions,
  unansweredPlannedDates,
}) => {
      const pendingLimit = effectiveHeight === 'compact' ? 4 : effectiveHeight === 'tall' ? 14 : 6;
      const answeredLimit = effectiveHeight === 'compact' ? 4 : effectiveHeight === 'tall' ? 16 : 8;
      const visibleUnanswered = showAllUnanswered
        ? filteredUnansweredDates
        : filteredUnansweredDates.slice(0, pendingLimit);
      const hiddenUnansweredCount = Math.max(0, filteredUnansweredDates.length - visibleUnanswered.length);
      const visibleAnswered = showAllAnswered
        ? filteredAnsweredDates
        : filteredAnsweredDates.slice(0, answeredLimit);
      const hiddenAnsweredCount = Math.max(0, filteredAnsweredDates.length - visibleAnswered.length);
      const listScrollClass =
        effectiveHeight === 'compact'
          ? 'max-h-[260px] overflow-y-auto pr-0.5'
          : effectiveHeight === 'normal'
            ? 'max-h-[420px] overflow-y-auto pr-0.5'
            : 'max-h-[680px] overflow-y-auto pr-0.5';

      return (
        <section
          className={`bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl ${padClass} space-y-4 ${sectionHeightClass}`}
        >
          {renderBlockCustomizeBar(index, effectiveWidth, effectiveHeight)}

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <CalendarClock className="w-4 h-4" />
              </span>
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  Demandes de disponibilités
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                    pendingAvailabilityDatesCount > 0
                      ? 'bg-blue-600 text-white'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {pendingAvailabilityDatesCount}
                </span>
              </div>
            </div>

            <div className="self-start sm:self-auto flex items-center gap-1 p-1 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D] shrink-0">
              <button
                type="button"
                onClick={() => setAvailViewMode('pending')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  availViewMode === 'pending'
                    ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                À traiter
              </button>
              <button
                type="button"
                onClick={() => setAvailViewMode('answered')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors tabular-nums ${
                  availViewMode === 'answered'
                    ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Mes réponses ({myAnsweredUpcomingDates.length})
              </button>
            </div>
          </div>

          {/* Feedback confirmation strip */}
          {lastAvailFeedback && (
            <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-emerald-800 dark:text-emerald-300 font-medium tabular-nums">
                {formatPlanningDateFr(lastAvailFeedback.date)} →{' '}
                <strong>{AVAILABILITY_STATUS_META[lastAvailFeedback.status].label}</strong>
              </span>
              <div className="flex items-center gap-2">
                {availViewMode === 'pending' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAvailViewMode('answered');
                      setAnsweredMonthFilter(getIsoYearMonth(lastAvailFeedback.date) || 'all');
                    }}
                    className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer"
                  >
                    Modifier
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLastAvailFeedback(null)}
                  className="text-emerald-700/70 dark:text-emerald-300/70 hover:text-emerald-900 dark:hover:text-white cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {availViewMode === 'pending' ? (
            <div className="space-y-4">
              {/* Campagnes ciblées par les admins/responsables */}
              {targetedRequests.map((req) => {
                const futureDates = (req.dates || []).filter(
                  (d) => isValidIsoDate(d) && d >= todayIso
                );
                const answeredCount = futureDates.filter((d) =>
                  myAvailabilitiesByDate.has(d)
                ).length;
                const isTargeted = isMemberTargetedByAvailabilityRequest(
                  req,
                  uid,
                  planningTeams
                );
                const pct =
                  futureDates.length > 0
                    ? Math.round((answeredCount / futureDates.length) * 100)
                    : 100;

                return (
                  <div
                    key={req.id}
                    className="p-3.5 rounded-xl bg-[#F4F6F9] dark:bg-[#161618] border border-slate-200 dark:border-[#2A2A2D] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {req.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums">
                          Demandé par {req.createdByName}
                          {req.dueDate ? ` · Avant le ${formatPlanningDateFr(req.dueDate)}` : ''}
                          {!isTargeted && canManagePlanning ? ' · Aperçu responsable' : ''}
                        </div>
                        {req.message && (
                          <p className="text-xs text-slate-600 dark:text-gray-300 pt-1">
                            {req.message}
                          </p>
                        )}
                      </div>
                      {canManagePlanning && (
                        <button
                          type="button"
                          onClick={() => deleteAvailabilityRequest(req.id)}
                          className="p-1.5 rounded-lg bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-[#2E2E34] text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-400/50 transition-colors cursor-pointer shrink-0"
                          title="Supprimer cette demande"
                          aria-label="Supprimer cette demande"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-gray-400 tabular-nums">
                        <span>
                          {answeredCount} / {futureDates.length} date{futureDates.length > 1 ? 's' : ''} renseignée{answeredCount > 1 ? 's' : ''}
                        </span>
                        <span className="font-mono">{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#27272A] overflow-hidden">
                        <div
                          className="h-full bg-blue-600 transition-all duration-200"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="divide-y divide-slate-200 dark:divide-[#2A2A2D]">
                      {futureDates.map((d) => {
                        const currentAvail = myAvailabilitiesByDate.get(d);
                        return (
                          <div
                            key={d}
                            className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <span className="text-xs font-medium text-slate-800 dark:text-gray-200 tabular-nums">
                              {formatPlanningDateFr(d)}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]).map(
                                (statusKey) => {
                                  const meta = AVAILABILITY_STATUS_META[statusKey];
                                  const active = currentAvail?.status === statusKey;
                                  return (
                                    <button
                                      key={statusKey}
                                      type="button"
                                      onClick={() => handleToggleAvailability(d, statusKey, true)}
                                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${getAvailabilityStatusVisual(
                                        statusKey,
                                        active
                                      )}`}
                                    >
                                      {renderAvailabilityIcon(statusKey)}
                                      <span>{meta.shortLabel}</span>
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Dates planifiées à venir sans réponse */}
              {unansweredPlannedDates.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                      Dates à venir sans réponse ({unansweredPlannedDates.length})
                    </span>
                    {canAccessPlanning && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('planning')}
                        className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <span>Calendrier</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Filtre par mois (navigation rapide) */}
                  {unansweredMonthOptions.length > 1 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAvailMonthFilter('all');
                          setShowAllUnanswered(false);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer transition-colors ${
                          availMonthFilter === 'all'
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                            : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Tous ({unansweredPlannedDates.length})
                      </button>
                      {unansweredMonthOptions.map((opt) => (
                        <button
                          key={opt.ym}
                          type="button"
                          onClick={() => {
                            setAvailMonthFilter(opt.ym);
                            setShowAllUnanswered(false);
                          }}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer transition-colors tabular-nums ${
                            availMonthFilter === opt.ym
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {opt.label} ({opt.count})
                        </button>
                      ))}
                    </div>
                  )}

                  <div className={`space-y-2 ${listScrollClass}`}>
                    {visibleUnanswered.map((item) => {
                      const isNoteOpen = openNoteDate === item.date;
                      const noteValue = availNoteDrafts[item.date] ?? '';
                      const hasNote = Boolean(noteValue.trim());
                      const badge = getDateBadgePartsFr(item.date);
                      const isRehearsal = item.eventType === 'repetition';

                      return (
                        <div
                          key={item.date}
                          className="p-2.5 sm:p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#161618] border border-slate-200/80 dark:border-[#242428] hover:border-slate-300 dark:hover:border-[#34343A] transition-colors space-y-2.5"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-lg border flex flex-col items-center justify-center shrink-0 leading-none tabular-nums ${
                                  isRehearsal
                                    ? 'bg-purple-500/10 border-purple-500/25 text-purple-700 dark:text-purple-300'
                                    : 'bg-blue-500/10 border-blue-500/25 text-blue-700 dark:text-blue-300'
                                }`}
                              >
                                <span className="text-sm font-bold">{badge.day}</span>
                                <span className="text-[9px] font-semibold tracking-wider mt-0.5">
                                  {badge.monthShort}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                    {item.title}
                                  </span>
                                  {item.alreadyAssigned && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold shrink-0">
                                      Convoqué
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                                  {badge.weekdayShort} · {isRehearsal ? 'Répétition' : 'Service'}
                                  {item.location ? ` · ${item.location}` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-[auto_1fr_1fr_1fr] sm:flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setOpenNoteDate(isNoteOpen ? null : item.date)}
                                className={`p-2 sm:px-2 sm:py-1.5 rounded-lg border text-[11px] transition-colors cursor-pointer flex items-center justify-center ${
                                  isNoteOpen || hasNote
                                    ? 'bg-blue-500/10 border-blue-500/40 text-blue-600 dark:text-blue-400'
                                    : 'bg-white dark:bg-[#111112] border-slate-200 dark:border-[#2E2E32] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                                title="Ajouter une précision"
                                aria-label="Ajouter une note"
                              >
                                <MessageSquarePlus className="w-3.5 h-3.5" />
                              </button>
                              {(['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]).map(
                                (statusKey) => {
                                  const meta = AVAILABILITY_STATUS_META[statusKey];
                                  return (
                                    <button
                                      key={statusKey}
                                      type="button"
                                      onClick={() => handleToggleAvailability(item.date, statusKey, true)}
                                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${getAvailabilityStatusVisual(
                                        statusKey,
                                        false
                                      )}`}
                                    >
                                      {renderAvailabilityIcon(statusKey)}
                                      <span>{meta.shortLabel}</span>
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </div>

                          {isNoteOpen && (
                            <input
                              type="text"
                              value={noteValue}
                              onChange={(e) =>
                                setAvailNoteDrafts((prev) => ({
                                  ...prev,
                                  [item.date]: e.target.value
                                }))
                              }
                              maxLength={300}
                              placeholder="Ex : Disponible le matin uniquement..."
                              className="w-full bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#2E2E32] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {(hiddenUnansweredCount > 0 ||
                    (showAllUnanswered && filteredUnansweredDates.length > pendingLimit)) && (
                    <button
                      type="button"
                      onClick={() => setShowAllUnanswered((v) => !v)}
                      className="w-full py-2 rounded-lg border border-slate-200 dark:border-[#26262A] bg-[#F8FAFC] dark:bg-[#161618] hover:bg-slate-100 dark:hover:bg-[#1E1E22] text-xs font-semibold text-slate-700 dark:text-gray-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {showAllUnanswered ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>Réduire la liste</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          <span>Voir les {hiddenUnansweredCount} autres dates</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              {targetedRequests.length === 0 && unansweredPlannedDates.length === 0 && (
                <div className="py-5 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4 space-y-1.5">
                  <UserCheck className="w-5 h-5 mx-auto text-emerald-600 dark:text-emerald-400" />
                  <p className="text-xs font-semibold text-slate-800 dark:text-gray-200">
                    Toutes vos disponibilités à venir sont renseignées
                  </p>
                  <button
                    type="button"
                    onClick={() => setAvailViewMode('answered')}
                    className="mt-1 inline-flex items-center justify-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
                  >
                    Consulter mes réponses ({myAnsweredUpcomingDates.length})
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Filtres rapides sur Mes réponses */}
              {myAnsweredUpcomingDates.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { key: 'all', label: 'Tous' },
                        { key: 'available', label: 'Dispo' },
                        { key: 'maybe', label: 'Incertain' },
                        { key: 'unavailable', label: 'Absent' }
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => setAnsweredStatusFilter(st.key)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                          answeredStatusFilter === st.key
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                            : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-600 dark:text-gray-400'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  {answeredMonthOptions.length > 1 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      <button
                        type="button"
                        onClick={() => setAnsweredMonthFilter('all')}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer transition-colors ${
                          answeredMonthFilter === 'all'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-600 dark:text-gray-400'
                        }`}
                      >
                        Tous les mois
                      </button>
                      {answeredMonthOptions.map((opt) => (
                        <button
                          key={opt.ym}
                          type="button"
                          onClick={() => setAnsweredMonthFilter(opt.ym)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border cursor-pointer transition-colors tabular-nums ${
                            answeredMonthFilter === opt.ym
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-600 dark:text-gray-400'
                          }`}
                        >
                          {opt.label} ({opt.count})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {filteredAnsweredDates.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-gray-400 border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg">
                  Aucune disponibilité correspondante pour les dates à venir.
                </div>
              ) : (
                <>
                  <div className={`space-y-2 ${listScrollClass}`}>
                    {visibleAnswered.map((avail) => {
                      const badge = getDateBadgePartsFr(avail.date);
                      const eventMeta = assignmentMetaByDate.get(avail.date);
                      const isNoteOpen = openNoteDate === avail.date;
                      const noteDraft = availNoteDrafts[avail.date] ?? avail.note ?? '';
                      return (
                        <div
                          key={avail.id}
                          className="p-2.5 sm:p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#161618] border border-slate-200/80 dark:border-[#242428] space-y-2"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-10 h-10 rounded-lg border border-slate-200 dark:border-[#2E2E32] bg-white dark:bg-[#111112] flex flex-col items-center justify-center shrink-0 leading-none tabular-nums">
                                <span className="text-sm font-bold text-slate-900 dark:text-white">
                                  {badge.day}
                                </span>
                                <span className="text-[9px] font-semibold tracking-wider text-slate-500 dark:text-gray-400 mt-0.5">
                                  {badge.monthShort}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                  {eventMeta ? eventMeta.title : formatPlanningDateFr(avail.date)}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                                  {badge.weekdayShort}
                                  {eventMeta?.location ? ` · ${eventMeta.location}` : ''}
                                  {avail.note ? ` · ${avail.note}` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-[auto_1fr_1fr_1fr] sm:flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setOpenNoteDate(isNoteOpen ? null : avail.date)}
                                className={`p-2 sm:px-2 sm:py-1.5 rounded-lg border text-[11px] transition-colors cursor-pointer flex items-center justify-center ${
                                  isNoteOpen || avail.note
                                    ? 'bg-blue-500/10 border-blue-500/40 text-blue-600 dark:text-blue-400'
                                    : 'bg-white dark:bg-[#111112] border-slate-200 dark:border-[#2E2E32] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                                title="Modifier la note"
                                aria-label="Modifier la note"
                              >
                                <MessageSquarePlus className="w-3.5 h-3.5" />
                              </button>
                              {(['available', 'maybe', 'unavailable'] as PlanningAvailabilityStatus[]).map(
                                (statusKey) => {
                                  const meta = AVAILABILITY_STATUS_META[statusKey];
                                  const active = avail.status === statusKey;
                                  return (
                                    <button
                                      key={statusKey}
                                      type="button"
                                      onClick={() => handleToggleAvailability(avail.date, statusKey, false)}
                                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${getAvailabilityStatusVisual(
                                        statusKey,
                                        active
                                      )}`}
                                    >
                                      {renderAvailabilityIcon(statusKey)}
                                      <span>{meta.shortLabel}</span>
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </div>

                          {isNoteOpen && (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={noteDraft}
                                onChange={(e) =>
                                  setAvailNoteDrafts((prev) => ({
                                    ...prev,
                                    [avail.date]: e.target.value
                                  }))
                                }
                                maxLength={300}
                                placeholder="Précision..."
                                className="flex-1 bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#2E2E32] rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveNoteOnly(avail.date)}
                                className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
                              >
                                OK
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {(hiddenAnsweredCount > 0 ||
                    (showAllAnswered && filteredAnsweredDates.length > answeredLimit)) && (
                    <button
                      type="button"
                      onClick={() => setShowAllAnswered((v) => !v)}
                      className="w-full py-2 rounded-lg border border-slate-200 dark:border-[#26262A] bg-[#F8FAFC] dark:bg-[#161618] hover:bg-slate-100 dark:hover:bg-[#1E1E22] text-xs font-semibold text-slate-700 dark:text-gray-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {showAllAnswered ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>Réduire la liste</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          <span>Voir les {hiddenAnsweredCount} autres réponses</span>
                        </>
                      )}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </section>
      );
};
