import React from 'react';
import { PlanningAvailability, UserProfile } from '../../types';
import { AVAILABILITY_STATUS_META, countSlotsByPole, isValidIsoDate } from '../../utils/planningUtils';
import { AppSelect } from '../AppSelect';
import { CalendarScope, DAY_NAMES_FR, MONTH_NAMES_FR, PlanningTarget, formatIsoYmd } from './planningManagerShared';
import { AlertTriangle, Calendar, ChevronDown, ChevronLeft, ChevronRight, Download, MapPin, MoreHorizontal, Plus } from 'lucide-react';

export interface PlanningCalendarSectionProps {
  activeTarget: PlanningTarget | null;
  calMonth: number;
  calYear: number;
  calendarCells: any;
  calendarMenuRef: React.RefObject<HTMLDivElement>;
  canFilterMyServices: boolean;
  canManagePlanning: boolean;
  canManageSetlists: boolean;
  currentUser: UserProfile | null;
  cycleMyAvailability: (dateStr: string) => Promise<void>;
  effectiveCalendarScope: CalendarScope;
  handleGoToday: () => void;
  handleNextMonth: () => void;
  handlePrevMonth: () => void;
  handleSelectDate: (dateStr: string, options?: { openDrawer?: boolean; }) => void;
  isCalendarMenuOpen: boolean;
  isGuest: boolean;
  isMonthPickerOpen: boolean;
  monthPickerRef: React.RefObject<HTMLDivElement>;
  myAvailByDate: Map<string, PlanningAvailability>;
  openCreateDateModal: (dateStr: string, options?: { defaultServiceTime?: string; }) => void;
  openExportModal: () => void;
  pickerYear: number;
  planningConflicts: any;
  rehearsalsByDate: any;
  selectedDate: string;
  setCalMonth: React.Dispatch<React.SetStateAction<number>>;
  setCalYear: React.Dispatch<React.SetStateAction<number>>;
  setCalendarScope: React.Dispatch<React.SetStateAction<CalendarScope>>;
  setEditingNoteDate: React.Dispatch<React.SetStateAction<string | null>>;
  setEventPickerDate: React.Dispatch<React.SetStateAction<string | null>>;
  setIsCalendarMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsDayDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLocationsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsMonthPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPickerYear: React.Dispatch<React.SetStateAction<number>>;
  setSelectedDate: React.Dispatch<React.SetStateAction<string>>;
  setSelectedPlanningTargetId: (id: string | null) => void;
  targetsByDate: any;
  todayIso: string;
  todayM: number;
  todayY: number;
  undatedTargets: any;
  yearOptions: number[];
}

export const PlanningCalendarSection: React.FC<PlanningCalendarSectionProps> = ({
  activeTarget,
  calMonth,
  calYear,
  calendarCells,
  calendarMenuRef,
  canFilterMyServices,
  canManagePlanning,
  canManageSetlists,
  currentUser,
  cycleMyAvailability,
  effectiveCalendarScope,
  handleGoToday,
  handleNextMonth,
  handlePrevMonth,
  handleSelectDate,
  isCalendarMenuOpen,
  isGuest,
  isMonthPickerOpen,
  monthPickerRef,
  myAvailByDate,
  openCreateDateModal,
  openExportModal,
  pickerYear,
  planningConflicts,
  rehearsalsByDate,
  selectedDate,
  setCalMonth,
  setCalYear,
  setCalendarScope,
  setEditingNoteDate,
  setEventPickerDate,
  setIsCalendarMenuOpen,
  setIsDayDrawerOpen,
  setIsLocationsModalOpen,
  setIsMonthPickerOpen,
  setPickerYear,
  setSelectedDate,
  setSelectedPlanningTargetId,
  targetsByDate,
  todayIso,
  todayM,
  todayY,
  undatedTargets,
  yearOptions,
}) => {
    const periodLabel = `${MONTH_NAMES_FR[calMonth]} ${calYear}`;

    return (
    <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-3 sm:p-5 space-y-3.5">
      {/* Calendar Toolbar: max 2 rows + compact menu */}
      <div className="space-y-2.5 pb-3 border-b border-slate-200 dark:border-[#202026]">
        {/* Row 1: Period Navigation + Primary CTA */}
        <div className="flex items-center justify-between gap-2">
          <div
            ref={monthPickerRef}
            onClick={() => {
              setIsMonthPickerOpen(v => {
                if (!v) setPickerYear(calYear);
                return !v;
              });
            }}
            className="relative flex items-center min-w-0 bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-300 dark:border-[#2A2A30] rounded-lg p-0.5 cursor-pointer"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handlePrevMonth();
              }}
              className="p-2 sm:p-1.5 rounded-md text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#23232A] cursor-pointer shrink-0"
              aria-label="Mois précédent"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="px-2 sm:px-2.5 py-1 min-w-[96px] sm:min-w-[155px] text-center flex items-center justify-center gap-1 overflow-hidden">
              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white capitalize tabular-nums whitespace-nowrap truncate">
                {periodLabel}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 transition-transform shrink-0 ${
                  isMonthPickerOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                }`}
              />
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleNextMonth();
              }}
              className="p-2 sm:p-1.5 rounded-md text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#23232A] cursor-pointer shrink-0"
              aria-label="Mois suivant"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {isMonthPickerOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute left-0 top-full mt-2 z-50 w-72 bg-white dark:bg-[#141418] border border-slate-300 dark:border-[#2C2C34] rounded-xl p-3 shadow-2xl cursor-default"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-200 dark:border-[#22222A]">
                  <button
                    type="button"
                    onClick={() => setPickerYear(y => y - 1)}
                    className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-300 dark:border-[#2D2D36] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <AppSelect
                    value={String(pickerYear)}
                    onChange={(val) => setPickerYear(Number(val))}
                    ariaLabel="Sélectionner l'année"
                    className="w-24"
                    menuMinWidth={110}
                    options={yearOptions.map(y => ({ value: String(y), label: String(y) }))}
                    triggerClassName="w-full bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-300 dark:border-[#2D2D36] hover:border-slate-400 dark:hover:border-[#444] rounded-md px-2.5 py-1 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setPickerYear(y => y + 1)}
                    className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-300 dark:border-[#2D2D36] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {MONTH_NAMES_FR.map((mName, mIdx) => {
                    const active = mIdx === calMonth && pickerYear === calYear;
                    return (
                      <button
                        key={mName}
                        type="button"
                        onClick={() => {
                          setCalYear(pickerYear);
                          setCalMonth(mIdx);
                          setSelectedDate(
                            pickerYear === todayY && mIdx === todayM
                              ? todayIso
                              : formatIsoYmd(pickerYear, mIdx, 1)
                          );
                          setIsMonthPickerOpen(false);
                        }}
                        className={`py-1.5 px-1 rounded-md text-xs font-semibold cursor-pointer truncate ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'bg-[#EDF1F5] dark:bg-[#1A1A20] text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-[#24242D]'
                        }`}
                      >
                        {mName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {(canManagePlanning || canManageSetlists) && (
            <button
              type="button"
              onClick={() => openCreateDateModal(selectedDate || todayIso)}
              className="px-3.5 py-2 sm:py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Planifier</span>
            </button>
          )}
        </div>

        {/* Row 2: Scope Filter + Compact Options Menu */}
        <div className="flex items-center justify-between gap-2">
          {canFilterMyServices ? (
            <div
              role="group"
              aria-label="Filtre des événements du calendrier"
              className="flex items-center gap-0.5 bg-slate-100 dark:bg-[#17171C] p-0.5 rounded-lg text-xs font-semibold"
            >
              <button
                type="button"
                aria-pressed={effectiveCalendarScope === 'all'}
                onClick={() => {
                  setCalendarScope('all');
                  setEventPickerDate(null);
                }}
                className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  effectiveCalendarScope === 'all'
                    ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Tout
              </button>
              <button
                type="button"
                aria-pressed={effectiveCalendarScope === 'mine'}
                onClick={() => {
                  setCalendarScope('mine');
                  setEventPickerDate(null);
                }}
                className={`px-2.5 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  effectiveCalendarScope === 'mine'
                    ? 'bg-white dark:bg-[#24242B] text-blue-700 dark:text-blue-300 shadow-xs'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Mes services
              </button>
            </div>
          ) : (
            <div />
          )}

          <div ref={calendarMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsCalendarMenuOpen(v => !v)}
              aria-expanded={isCalendarMenuOpen}
              aria-haspopup="menu"
              aria-label="Options du planning"
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isCalendarMenuOpen
                  ? 'bg-slate-100 dark:bg-[#1C1C22] border-slate-300 dark:border-[#34343D] text-slate-900 dark:text-white'
                  : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-300 dark:border-[#2A2A30] text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#22222A]'
              }`}
            >
              <MoreHorizontal className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
            </button>

            {isCalendarMenuOpen && (
              <div
                role="menu"
                aria-label="Options du planning"
                className="absolute right-0 top-full mt-1.5 w-56 rounded-xl bg-white dark:bg-[#16161A] border border-slate-200 dark:border-[#2A2A32] shadow-xl p-1.5 z-30 space-y-0.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleGoToday();
                    setIsCalendarMenuOpen(false);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-[#22222A] flex items-center gap-2.5 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>Aujourd’hui</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsCalendarMenuOpen(false);
                    openExportModal();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222A] flex items-center gap-2.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Exporter le Planning</span>
                </button>

                {canManagePlanning && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsCalendarMenuOpen(false);
                      setIsLocationsModalOpen(true);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#22222A] flex items-center gap-2.5 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
                    <span>Gérer les lieux</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Weekday Headers */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
        {DAY_NAMES_FR.map((name, i) => (
          <div
            key={name}
            className={`py-1 text-[11px] font-bold uppercase tracking-wider rounded-md ${
              i >= 5 ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-gray-400'
            }`}
          >
            {name}
          </div>
        ))}
      </div>

      {/* Month Cells */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {calendarCells.map((cell, idx) => {
          const isToday = cell.dateStr === todayIso;
          const isSelected = cell.dateStr === selectedDate;
          const dayTargets = targetsByDate.get(cell.dateStr) || [];
          const dayRehearsals = rehearsalsByDate.get(cell.dateStr) || [];
          const hasEvents = dayTargets.length > 0 || dayRehearsals.length > 0;
          const hasServiceEvent = dayTargets.some(t => t.eventType !== 'repetition');
          const hasRehearsalEvent =
            dayRehearsals.length > 0 || dayTargets.some(t => t.eventType === 'repetition');
          const myAvail = myAvailByDate.get(cell.dateStr);
          const myAvailMeta = myAvail ? AVAILABILITY_STATUS_META[myAvail.status] : null;
          const canQuickToggleAvail = Boolean(currentUser && !isGuest && isValidIsoDate(cell.dateStr));
          const myAssignedSlots = dayTargets.flatMap(t =>
            t.slots.filter(s => s.uid && currentUser?.uid && s.uid === currentUser.uid)
          );
          const distinctDayEvents = [
            ...dayTargets.map(target => ({ target, isLinkedRehearsal: false })),
            ...dayRehearsals
              .filter(r => !dayTargets.some(t => t.id === r.id))
              .map(target => ({ target, isLinkedRehearsal: true }))
          ];

          return (
            <div
              key={`${cell.dateStr}-${idx}`}
              onClick={() => {
                if (distinctDayEvents.length > 1) {
                  setSelectedDate(cell.dateStr);
                  setEditingNoteDate(null);
                  setEventPickerDate(cell.dateStr);
                  return;
                }
                if (distinctDayEvents.length === 1) {
                  const only = distinctDayEvents[0];
                  setSelectedDate(only.target.hasValidDate ? only.target.date : cell.dateStr);
                  setSelectedPlanningTargetId(only.target.id);
                  setEditingNoteDate(null);
                  setIsDayDrawerOpen(true);
                  return;
                }
                handleSelectDate(cell.dateStr);
              }}
              className={`min-h-[54px] sm:min-h-[96px] p-1 sm:p-2 rounded-lg border flex flex-col justify-between transition-colors cursor-pointer group select-none min-w-0 overflow-hidden ${
                isSelected
                  ? 'bg-[#EDF1F5] dark:bg-[#191922] border-blue-500 ring-1 ring-blue-500/50'
                  : isToday
                  ? 'bg-blue-50/70 dark:bg-blue-950/15 border-blue-500/40 hover:border-blue-400'
                  : hasEvents && cell.isCurrentMonth
                  ? 'bg-blue-50/45 dark:bg-blue-950/15 border-blue-300/80 dark:border-blue-800/50 hover:border-blue-400 dark:hover:border-blue-600/70'
                  : cell.isCurrentMonth
                  ? 'bg-slate-50/70 dark:bg-[#141417] border-slate-200 dark:border-[#222226] hover:border-slate-300 dark:hover:border-[#34343D]'
                  : 'bg-white/60 dark:bg-[#0E0E10]/60 border-slate-200/60 dark:border-[#1B1B1F] opacity-40 hover:opacity-75'
              }`}
            >
              {/* Top row: day number + desktop quick availability / quick add */}
              <div className="flex items-center justify-center sm:justify-between gap-1 min-w-0">
                <div className="flex items-center gap-1 shrink-0">
                  <span
                    className={`text-[11px] sm:text-xs font-bold w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center tabular-nums ${
                      isToday
                        ? 'bg-blue-600 text-white'
                        : myAssignedSlots.length > 0
                        ? 'ring-1 ring-blue-500/60 sm:ring-0 text-blue-700 dark:text-blue-300 sm:text-slate-800 sm:dark:text-gray-200'
                        : isSelected
                        ? 'text-blue-700 dark:text-blue-300'
                        : 'text-slate-800 dark:text-gray-200'
                    }`}
                  >
                    {cell.dayNumber}
                  </span>
                </div>

                <div className="hidden sm:flex items-center gap-0.5 min-w-0 max-w-full overflow-hidden">
                  {canQuickToggleAvail && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void cycleMyAvailability(cell.dateStr);
                      }}
                      aria-pressed={Boolean(myAvailMeta)}
                      aria-label={
                        myAvailMeta
                          ? `Ma disponibilité le ${cell.dayNumber} : ${myAvailMeta.label} (cliquer pour changer)`
                          : `Déclarer ma disponibilité le ${cell.dayNumber}`
                      }
                      title={
                        myAvailMeta
                          ? `${myAvailMeta.label} — cliquer pour changer`
                          : 'Déclarer ma disponibilité en 1 clic'
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition-all cursor-pointer whitespace-nowrap truncate max-w-full ${
                        myAvail?.status === 'available'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                          : myAvail?.status === 'maybe'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25'
                          : myAvailMeta
                          ? 'bg-slate-200/80 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-300/80 dark:hover:bg-zinc-700'
                          : 'opacity-0 group-hover:opacity-100 focus:opacity-100 focus-visible:opacity-100 text-slate-500 dark:text-gray-400 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-500/10'
                      }`}
                    >
                      {myAvailMeta ? myAvailMeta.shortLabel : '+ Dispo'}
                    </button>
                  )}

                  {canManagePlanning && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDate(cell.dateStr);
                        setSelectedPlanningTargetId(dayTargets[0]?.id || null);
                        setEditingNoteDate(null);
                        openCreateDateModal(cell.dateStr);
                      }}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-blue-600 dark:text-blue-400 hover:bg-blue-600/15 transition-opacity cursor-pointer shrink-0"
                      aria-label={`Planifier le ${cell.dayNumber}`}
                      title="Planifier cette date"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Mobile compact indicators (no overflowing text) */}
              <div className="sm:hidden mt-1 flex items-center justify-center gap-1 min-h-[16px]">
                {myAvailMeta && (
                  <span
                    className={`px-1 leading-4 rounded text-[9px] font-bold tabular-nums ${
                      myAvail?.status === 'available'
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : myAvail?.status === 'maybe'
                        ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-200'
                    }`}
                  >
                    {myAvailMeta.compactCode}
                  </span>
                )}
                {hasServiceEvent && (
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0" />
                )}
                {hasRehearsalEvent && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                )}
                {canManagePlanning && planningConflicts.datesWithConflicts.has(cell.dateStr) && (
                  <AlertTriangle
                    className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0"
                    aria-label="Conflit de planning"
                  />
                )}
              </div>

              {/* Desktop Cell body */}
              <div className="hidden sm:block mt-1 space-y-1 overflow-hidden">
                {dayTargets.slice(0, 3).map(target => {
                  const counts = countSlotsByPole(target.slots);
                  const hasAny = target.slots.length > 0;
                  const iAmHere = Boolean(
                    currentUser?.uid && target.slots.some(s => s.uid === currentUser.uid)
                  );
                  const isFocused = activeTarget?.id === target.id && isSelected;
                  const isRep = target.eventType === 'repetition';
                  const timeBadge = isRep
                    ? target.assignment?.serviceTime || target.assignment?.rehearsalTime
                    : target.assignment?.serviceTime;
                  const targetConflict = canManagePlanning
                    ? planningConflicts.byTargetId.get(target.id)
                    : undefined;
                  const hasConflict = Boolean(targetConflict && targetConflict.conflictCount > 0);

                  return (
                    <button
                      key={target.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDate(cell.dateStr);
                        setSelectedPlanningTargetId(target.id);
                        setEditingNoteDate(null);
                        setIsDayDrawerOpen(true);
                      }}
                      className={`w-full text-left px-1.5 py-0.5 rounded border text-[10px] sm:text-[11px] truncate transition-colors cursor-pointer ${
                        isFocused
                          ? isRep && !iAmHere
                            ? 'bg-amber-600 text-white border-amber-500'
                            : 'bg-blue-600 text-white border-blue-500'
                          : hasConflict
                          ? 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-400/90 dark:border-amber-500/60 text-slate-900 dark:text-white hover:border-amber-500'
                          : iAmHere
                          ? 'bg-blue-50/75 dark:bg-blue-950/35 border-blue-400/80 dark:border-blue-500/60 text-slate-900 dark:text-white hover:border-blue-500'
                          : isRep
                          ? 'bg-amber-50/90 dark:bg-amber-950/25 border-amber-300/90 dark:border-amber-700/50 text-amber-950 dark:text-amber-100 hover:border-amber-500/70'
                          : 'bg-white dark:bg-[#1C1C22] border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200 hover:border-blue-500/50'
                      }`}
                      title={hasConflict ? `${target.title} — ${targetConflict!.summaryTooltip}` : target.title}
                    >
                      <div className="flex items-center justify-between gap-1 min-w-0">
                        <span className="font-semibold truncate">
                          {isRep ? `Répét. · ${target.parentTitle || target.title}` : target.title}
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          {hasConflict && (
                            <span
                              className={`inline-flex items-center gap-0.5 px-1 rounded border text-[9px] font-bold tabular-nums ${
                                isFocused
                                  ? 'bg-amber-400/25 border-amber-200/70 text-amber-50'
                                  : 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              <AlertTriangle className="w-2.5 h-2.5" />
                              {targetConflict!.conflictCount}
                            </span>
                          )}
                          {iAmHere && (
                            <span
                              className={`text-[9px] sm:text-[10px] font-semibold shrink-0 ${
                                isFocused ? 'text-white' : 'text-blue-600 dark:text-blue-400'
                              }`}
                            >
                              Planifié
                            </span>
                          )}
                        </span>
                      </div>
                      <div
                        className={`text-[9px] sm:text-[10px] truncate tabular-nums ${
                          isFocused
                            ? isRep && !iAmHere
                              ? 'text-amber-100'
                              : 'text-blue-100'
                            : isRep && !iAmHere
                            ? 'text-amber-800/80 dark:text-amber-300/80'
                            : 'text-slate-500 dark:text-gray-400'
                        }`}
                      >
                        {[
                          timeBadge || null,
                          hasAny
                            ? `${counts.musique}M · ${counts.chant}C · ${counts.regie}R`
                            : 'À compléter'
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </button>
                  );
                })}
                {dayTargets.length > 3 && (
                  <div className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 pl-1 tabular-nums">
                    +{dayTargets.length - 3}
                  </div>
                )}
                {dayRehearsals.slice(0, 2).map(target => {
                  const iAmHere = Boolean(
                    currentUser?.uid && target.slots.some(s => s.uid === currentUser.uid)
                  );
                  return (
                    <button
                      key={`reh_${target.id}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPlanningTargetId(target.id);
                        setEditingNoteDate(null);
                        setIsDayDrawerOpen(true);
                      }}
                      className={`w-full text-left px-1.5 py-0.5 rounded border text-[10px] truncate transition-colors cursor-pointer tabular-nums flex items-center justify-between gap-1 ${
                        iAmHere
                          ? 'bg-blue-50/75 dark:bg-blue-950/35 border-blue-400/80 dark:border-blue-500/60 text-slate-900 dark:text-white hover:border-blue-500'
                          : 'border-amber-300/90 dark:border-amber-700/50 bg-amber-50/90 dark:bg-amber-950/25 text-amber-900 dark:text-amber-200 hover:border-amber-500/70'
                      }`}
                      title={`Répétition : ${target.title}${target.assignment?.rehearsalTime ? ` (${target.assignment.rehearsalTime})` : ''}${target.assignment?.rehearsalLocation ? ` · ${target.assignment.rehearsalLocation}` : ''}`}
                    >
                      <span className="truncate">
                        <span className="font-semibold">Répét.</span>
                        {target.assignment?.rehearsalTime ? ` ${target.assignment.rehearsalTime}` : ''}
                        {' · '}
                        {target.title}
                      </span>
                      {iAmHere && (
                        <span className="text-[9px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                          Planifié
                        </span>
                      )}
                    </button>
                  );
                })}
                {dayRehearsals.length > 2 && (
                  <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 pl-1 tabular-nums">
                    +{dayRehearsals.length - 2} répét.
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Compact strip for undated setlists */}
      {undatedTargets.length > 0 && (
        <div className="pt-2.5 border-t border-slate-200 dark:border-[#202026] flex items-center gap-2 flex-wrap text-xs">
          <span className="text-slate-500 dark:text-gray-400 font-medium">Sans date :</span>
          {undatedTargets.map(t => {
            const active = activeTarget?.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedPlanningTargetId(t.id);
                  setIsDayDrawerOpen(true);
                }}
                className={`px-2 py-1 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-[#F4F6F9] dark:bg-[#17171C] border-slate-300 dark:border-[#2C2C34] text-slate-800 dark:text-gray-200 hover:border-blue-500/50'
                }`}
              >
                {t.title}
              </button>
            );
          })}
        </div>
      )}
    </div>
    );
};
