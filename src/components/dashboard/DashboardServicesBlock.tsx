import React from 'react';
import { PlanningLocation, PlanningSlotStatus, Song } from '../../types';
import { APPROXIMATE_SETLIST_DURATION_TITLE, computeSetlistDurationSummary } from '../../utils/chordUtils';
import { DashboardBlockId, getPoleLabelFr } from '../../utils/dashboardUtils';
import { formatPlanningDateFr, formatPlanningDateLongFr, normalizePlanningEventType, resolvePlanningLocationAddress } from '../../utils/planningUtils';
import { PlanningDirectionsLink } from '../PlanningLogisticsControls';
import { CalendarCheck2, Check, ChevronRight, Clock, ListMusic, MapPin, Play, Radio, X } from 'lucide-react';

export interface DashboardServicesBlockProps {
  canAccessPlanning: boolean;
  canAccessRepertoire: boolean;
  effectiveHeight: any;
  effectiveWidth: any;
  getDaysUntilLabel: (targetIso: string, todayIso: string) => string;
  index: number;
  nextAssignment: any;
  openDashboardRehearsal: (setlistId: string, songIndex?: number) => void;
  openPlanningForSetlist: (setlistId: string) => void;
  padClass: string;
  planningLocations: PlanningLocation[];
  renderBlockCustomizeBar: (index: number, effectiveWidth: any, effectiveHeight: any) => React.ReactNode;
  respondToPlanningSlot: (assignmentId: string, slotId: string, status: PlanningSlotStatus) => Promise<void>;
  scrollToBlock: (id: DashboardBlockId) => void;
  sectionHeightClass: string;
  setActiveTab: (tab: 'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin') => void;
  setSelectedPlanningTargetId: (id: string | null) => void;
  songs: Song[];
  todayIso: string;
  upcomingAssignments: any;
}

export const DashboardServicesBlock: React.FC<DashboardServicesBlockProps> = ({
  canAccessPlanning,
  canAccessRepertoire,
  effectiveHeight,
  effectiveWidth,
  getDaysUntilLabel,
  index,
  nextAssignment,
  openDashboardRehearsal,
  openPlanningForSetlist,
  padClass,
  planningLocations,
  renderBlockCustomizeBar,
  respondToPlanningSlot,
  scrollToBlock,
  sectionHeightClass,
  setActiveTab,
  setSelectedPlanningTargetId,
  songs,
  todayIso,
  upcomingAssignments,
}) => {
      const secondaryLimit = effectiveHeight === 'compact' ? 2 : effectiveHeight === 'tall' ? 8 : 4;
      return (
        <section
          className={`bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl ${padClass} space-y-4 ${sectionHeightClass}`}
        >
          {renderBlockCustomizeBar(index, effectiveWidth, effectiveHeight)}
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <CalendarCheck2 className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Mes prochains services et setlists
              </h2>
            </div>
            {canAccessPlanning && (
              <button
                type="button"
                onClick={() => setActiveTab('planning')}
                className="px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Tout le planning</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {upcomingAssignments.length === 0 ? (
            <div className="py-5 text-center border border-dashed border-slate-200 dark:border-[#2A2A2D] rounded-lg px-4 space-y-2.5">
              <p className="text-sm font-semibold text-slate-800 dark:text-gray-200">
                Aucune convocation à venir
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollToBlock('availabilities')}
                  className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 cursor-pointer transition-colors"
                >
                  Indiquer mes dispos
                </button>
                {canAccessPlanning && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('planning')}
                    className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 cursor-pointer transition-colors"
                  >
                    Voir le planning
                  </button>
                )}
                {canAccessRepertoire && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('repertoire')}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Parcourir les chants
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {nextAssignment && (() => {
                const { assignment, setlist, mySlots, linkedRehearsal } = nextAssignment;
                const eventKind =
                  normalizePlanningEventType(assignment.eventType) === 'repetition'
                    ? 'Répétition'
                    : 'Louange';
                const locationAddress = resolvePlanningLocationAddress(
                  assignment.location,
                  assignment.locationAddress,
                  planningLocations
                );
                const durationSummary = setlist
                  ? computeSetlistDurationSummary(
                      setlist.songIds.map((sid) => ({
                        song: songs.find((item) => item.id === sid),
                        overrideDuration: setlist.songOverrides?.[sid]?.duration
                      }))
                    )
                  : { totalSeconds: 0, isApproximate: false, label: '' };

                return (
                  <div className="p-4 sm:p-5 rounded-xl bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D] space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
                          <span className="font-semibold text-blue-600 dark:text-blue-400">
                            {getDaysUntilLabel(assignment.date, todayIso)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{eventKind}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatPlanningDateLongFr(assignment.date)}</span>
                        </div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                          {assignment.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
                          {(assignment.callTime || assignment.serviceTime) && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {assignment.callTime ? `Appel ${assignment.callTime}` : ''}
                                {assignment.callTime && assignment.serviceTime ? ' · ' : ''}
                                {assignment.serviceTime ? `Service ${assignment.serviceTime}` : ''}
                              </span>
                            </span>
                          )}
                          {assignment.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 shrink-0" />
                              <span>{assignment.location}</span>
                            </span>
                          )}
                          <PlanningDirectionsLink destination={locationAddress} compact />
                        </div>
                      </div>

                      {setlist && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openDashboardRehearsal(setlist.id)}
                            className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs transition-colors"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Mode Répétition / Live</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openPlanningForSetlist(setlist.id)}
                            className="px-3 py-2 rounded-lg bg-white dark:bg-[#111112] hover:bg-slate-100 dark:hover:bg-[#222225] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 whitespace-nowrap cursor-pointer transition-colors"
                          >
                            Détails
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-[#2A2A2D] space-y-2.5">
                      {mySlots.map((slot) => {
                        const isConfirmed = slot.status === 'confirmed';
                        const isDeclined = slot.status === 'declined';
                        return (
                          <div
                            key={slot.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                Mon poste : {slot.roleLabel}
                              </span>
                              <span aria-hidden="true" className="text-slate-400">·</span>
                              <span className="text-slate-600 dark:text-gray-400">
                                Pôle {getPoleLabelFr(slot.pole)}
                              </span>
                              <span aria-hidden="true" className="text-slate-400">·</span>
                              <span
                                className={`font-semibold ${
                                  isConfirmed
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : isDeclined
                                      ? 'text-rose-700 dark:text-rose-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {isConfirmed
                                  ? 'Présence confirmée'
                                  : isDeclined
                                    ? 'Indisponible signalé'
                                    : 'À confirmer'}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => respondToPlanningSlot(assignment.id, slot.id, 'confirmed')}
                                className={`px-2.5 py-1 rounded-md border text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                                  isConfirmed
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white dark:bg-[#111112] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:border-emerald-500/60'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                <span>Confirmer</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => respondToPlanningSlot(assignment.id, slot.id, 'declined')}
                                className={`px-2.5 py-1 rounded-md border text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                                  isDeclined
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : 'bg-white dark:bg-[#111112] border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-300 hover:border-rose-500/60'
                                }`}
                              >
                                <X className="w-3 h-3" />
                                <span>Indisponible</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-gray-400 tabular-nums">
                        {setlist && (
                          <span className="inline-flex items-center gap-1.5">
                            <ListMusic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span className="font-medium text-slate-800 dark:text-gray-200">
                              {setlist.name}
                            </span>
                            <span>
                              ({setlist.songIds.length} chant{setlist.songIds.length > 1 ? 's' : ''}
                              {durationSummary.label ? (
                                <>
                                  {' · '}
                                  <span
                                    title={durationSummary.isApproximate ? APPROXIMATE_SETLIST_DURATION_TITLE : undefined}
                                  >
                                    {durationSummary.label}
                                  </span>
                                </>
                              ) : ''})
                            </span>
                          </span>
                        )}
                        {linkedRehearsal && (
                          <span className="inline-flex items-center gap-1.5">
                            <Radio className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                            <span>
                              Répétition : {formatPlanningDateFr(linkedRehearsal.date)}
                              {linkedRehearsal.callTime ? ` à ${linkedRehearsal.callTime}` : ''}
                              {linkedRehearsal.location ? ` · ${linkedRehearsal.location}` : ''}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {upcomingAssignments.length > 1 && (
                <div className="divide-y divide-slate-200 dark:divide-[#222224]">
                  {upcomingAssignments.slice(1, 1 + secondaryLimit).map(({ assignment, setlist, mySlots }) => {
                    const mainSlot = mySlots[0];
                    const isConfirmed = mainSlot?.status === 'confirmed';
                    const isDeclined = mainSlot?.status === 'declined';
                    return (
                      <div
                        key={assignment.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-gray-400 tabular-nums">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {formatPlanningDateFr(assignment.date)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{mainSlot?.roleLabel || 'Membre'}</span>
                            {assignment.callTime && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{assignment.callTime}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                isConfirmed
                                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                  : isDeclined
                                    ? 'text-rose-700 dark:text-rose-400 font-medium'
                                    : 'text-amber-700 dark:text-amber-400 font-medium'
                              }
                            >
                              {isConfirmed ? 'Confirmé' : isDeclined ? 'Décliné' : 'À confirmer'}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {assignment.title}
                            {setlist ? ` — ${setlist.name}` : ''}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {mainSlot && mainSlot.status !== 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => respondToPlanningSlot(assignment.id, mainSlot.id, 'confirmed')}
                              className="px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-emerald-600 hover:text-white border border-slate-300 dark:border-[#333] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              Confirmer
                            </button>
                          )}
                          {setlist ? (
                            <button
                              type="button"
                              onClick={() => openDashboardRehearsal(setlist.id)}
                              className="px-2.5 py-1.5 rounded-md bg-blue-600/10 hover:bg-blue-600 hover:text-white border border-blue-500/30 text-xs font-semibold text-blue-700 dark:text-blue-300 flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              <span>Répéter</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPlanningTargetId(assignment.id);
                                setActiveTab('planning');
                              }}
                              className="px-2.5 py-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-700 dark:text-gray-300 cursor-pointer"
                            >
                              Voir
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      );
};
