import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Mic2,
  Monitor,
  Music2,
  SlidersHorizontal,
  Users
} from 'lucide-react';
import { PlanningAvailability, PlanningPole, PlanningTeam, UserProfile } from '../../../types';
import {
  PLANNING_POLE_META,
  PLANNING_POLE_ORDER,
  formatMemberLeadOptionLabel,
  normalizePreferredPlanningPoles,
  sortMembersByAvailability,
  togglePreferredPlanningPole
} from '../../../utils/planningUtils';
import { formatMemberDisplayName } from '../../../utils/memberNameUtils';
import { AppSelect, AppSelectGroup, AppSelectOption } from '../../AppSelect';

interface PlanningLeadMemberSelectProps {
  valueUid?: string | null;
  valueName?: string | null;
  users: UserProfile[];
  availabilitiesForDate: PlanningAvailability[];
  emptyLabel: string;
  allowEmpty?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
  onChange: (next: { uid: string | null; name: string | null }) => void;
  className?: string;
}

export const PlanningLeadMemberSelect: React.FC<PlanningLeadMemberSelectProps> = ({
  valueUid,
  valueName,
  users,
  availabilitiesForDate,
  emptyLabel,
  allowEmpty = true,
  ariaLabel,
  disabled = false,
  onChange,
  className = ''
}) => {
  const sortedMembers = useMemo(
    () => sortMembersByAvailability(users, availabilitiesForDate),
    [users, availabilitiesForDate]
  );

  const availableMembers = useMemo(
    () => sortedMembers.filter(m => m.availability?.status === 'available'),
    [sortedMembers]
  );
  const otherMembers = useMemo(
    () => sortedMembers.filter(m => !m.availability || m.availability.status === 'maybe'),
    [sortedMembers]
  );
  const unavailableMembers = useMemo(
    () => sortedMembers.filter(m => m.availability?.status === 'unavailable'),
    [sortedMembers]
  );

  const trimmedName = (valueName || '').trim();
  const matchedUser = useMemo(() => {
    if (valueUid) {
      const byUid = users.find(u => u.uid === valueUid);
      if (byUid) return byUid;
    }
    if (trimmedName) {
      const lower = trimmedName.toLowerCase();
      return users.find(
        u => formatMemberDisplayName(u.displayName || u.email, 'Membre').toLowerCase() === lower
      );
    }
    return undefined;
  }, [users, valueUid, trimmedName]);

  const selectValue = matchedUser
    ? matchedUser.uid
    : trimmedName
      ? `__custom__:${trimmedName}`
      : '';

  const topOptions: AppSelectOption[] = [
    ...((allowEmpty || !selectValue) ? [{ value: '', label: emptyLabel }] : []),
    ...(!matchedUser && trimmedName
      ? [{ value: `__custom__:${trimmedName}`, label: trimmedName }]
      : [])
  ];

  const memberGroups: AppSelectGroup[] = [
    ...(availableMembers.length > 0
      ? [{
          label: 'Disponibles',
          options: availableMembers.map(({ user, availability }) => ({
            value: user.uid,
            label: formatMemberLeadOptionLabel(user, availability),
            selectedLabel: formatMemberDisplayName(user.displayName || user.email, 'Membre')
          }))
        }]
      : []),
    ...(otherMembers.length > 0
      ? [{
          label: 'Autres membres',
          options: otherMembers.map(({ user, availability }) => ({
            value: user.uid,
            label: formatMemberLeadOptionLabel(user, availability),
            selectedLabel: formatMemberDisplayName(user.displayName || user.email, 'Membre')
          }))
        }]
      : []),
    ...(unavailableMembers.length > 0
      ? [{
          label: 'Absents',
          options: unavailableMembers.map(({ user, availability }) => ({
            value: user.uid,
            label: formatMemberLeadOptionLabel(user, availability),
            selectedLabel: formatMemberDisplayName(user.displayName || user.email, 'Membre')
          }))
        }]
      : [])
  ];

  return (
    <AppSelect
      value={selectValue}
      disabled={disabled}
      ariaLabel={ariaLabel}
      placeholder={emptyLabel}
      options={topOptions}
      groups={memberGroups}
      menuMinWidth={240}
      onChange={(nextVal) => {
        if (!nextVal) {
          onChange({ uid: null, name: null });
          return;
        }
        if (nextVal.startsWith('__custom__:')) return;
        const user = users.find(u => u.uid === nextVal);
        if (!user) return;
        onChange({
          uid: user.uid,
          name: formatMemberDisplayName(user.displayName || user.email, 'Membre')
        });
      }}
      triggerClassName={
        className ||
        'w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white'
      }
    />
  );
};

interface PlanningTeamsMultiSelectProps {
  selectedIds: string[];
  teams: PlanningTeam[];
  onChange: (nextIds: string[]) => void;
  emptyLabel?: string;
  ariaLabel?: string;
  triggerClassName?: string;
  dropdownAlign?: 'left' | 'right';
}

export const PlanningTeamsMultiSelect: React.FC<PlanningTeamsMultiSelectProps> = ({
  selectedIds,
  teams,
  onChange,
  emptyLabel = 'Aucune équipe',
  ariaLabel = 'Équipe assignée',
  triggerClassName,
  dropdownAlign = 'left'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey, true);
    };
  }, [isOpen]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedTeams = useMemo(() => {
    const byId = new Map(teams.map(t => [t.id, t]));
    return selectedIds.map(id => byId.get(id)).filter((t): t is PlanningTeam => Boolean(t));
  }, [selectedIds, teams]);

  const displayLabel =
    selectedTeams.length === 0
      ? emptyLabel
      : selectedTeams.map(t => t.name).join(', ');

  const toggleTeam = (teamId: string) => {
    if (selectedSet.has(teamId)) {
      onChange(selectedIds.filter(id => id !== teamId));
    } else {
      onChange([...selectedIds, teamId]);
    }
  };

  return (
    <div ref={dropdownRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen(v => !v)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className={
          triggerClassName
            ? `${triggerClassName} flex items-center justify-between gap-2 text-left`
            : `w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-md border text-xs font-medium text-left transition-colors cursor-pointer ${
                isOpen
                  ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-blue-500 text-slate-900 dark:text-white'
                  : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] text-slate-900 dark:text-white'
              }`
        }
      >
        <span className="flex items-center gap-2 min-w-0">
          <Users className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 shrink-0" />
          <span
            className={`truncate ${
              selectedTeams.length === 0 ? 'text-slate-600 dark:text-gray-400 font-normal' : ''
            }`}
          >
            {displayLabel}
          </span>
        </span>
        <span className="flex items-center gap-1.5 shrink-0">
          {selectedTeams.length > 1 && (
            <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
              {selectedTeams.length}
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
            }`}
          />
        </span>
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-multiselectable="true"
          aria-label={ariaLabel}
          className={`absolute ${
            dropdownAlign === 'right' ? 'right-0' : 'left-0'
          } mt-1.5 w-full min-w-[230px] bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-lg shadow-2xl p-1.5 z-50 text-xs`}
        >
          <div className="flex items-center justify-between gap-2 px-2 py-1 mb-1 border-b border-slate-200 dark:border-[#25252A]">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-gray-200 truncate">
              {ariaLabel}
            </span>
            {selectedTeams.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tout effacer
              </button>
            )}
          </div>

          <div className="max-h-52 overflow-y-auto space-y-0.5">
            {teams.map((team) => {
              const isChecked = selectedSet.has(team.id);
              return (
                <button
                  key={team.id}
                  type="button"
                  role="option"
                  aria-selected={isChecked}
                  onClick={() => toggleTeam(team.id)}
                  className={`w-full px-2 py-1.5 rounded-md flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                    isChecked
                      ? 'bg-blue-50 dark:bg-blue-950/35 text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-gray-200 hover:bg-slate-200/70 dark:hover:bg-[#1E1E24]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        isChecked
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white dark:bg-[#1C1C22] border-slate-300 dark:border-[#3A3A44]'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3" strokeWidth={2.5} />}
                    </span>
                    <span className="truncate font-medium">{team.name}</span>
                  </span>
                  <span className="text-[11px] text-slate-400 dark:text-gray-500 tabular-nums shrink-0">
                    {team.members.length}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-1.5 pt-1.5 px-1.5 border-t border-slate-200 dark:border-[#25252A] flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums truncate">
              {selectedTeams.length === 0
                ? 'Aucune sélection'
                : `${selectedTeams.length} sélectionnée${selectedTeams.length > 1 ? 's' : ''}`}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="min-h-[28px] px-3 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const POLE_VISUAL_CONFIG: Record<
  PlanningPole,
  {
    Icon: React.FC<{ className?: string }>;
    iconTileClass: string;
    miniIconClass: string;
    activeRowClass: string;
    checkboxActiveClass: string;
  }
> = {
  musique: {
    Icon: Music2,
    iconTileClass: 'bg-blue-500/12 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400',
    miniIconClass: 'bg-blue-500/12 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400',
    activeRowClass: 'bg-blue-50/90 dark:bg-blue-950/35 text-slate-900 dark:text-white',
    checkboxActiveClass: 'bg-blue-600 border-blue-600 text-white'
  },
  chant: {
    Icon: Mic2,
    iconTileClass: 'bg-purple-500/12 text-purple-600 dark:bg-purple-500/20 dark:text-purple-400',
    miniIconClass: 'bg-purple-500/12 text-purple-600 dark:bg-purple-500/20 dark:text-purple-400',
    activeRowClass: 'bg-purple-50/90 dark:bg-purple-950/35 text-slate-900 dark:text-white',
    checkboxActiveClass: 'bg-purple-600 border-purple-600 text-white'
  },
  regie: {
    Icon: Monitor,
    iconTileClass: 'bg-cyan-500/12 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-400',
    miniIconClass: 'bg-cyan-500/12 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-400',
    activeRowClass: 'bg-cyan-50/90 dark:bg-cyan-950/35 text-slate-900 dark:text-white',
    checkboxActiveClass: 'bg-cyan-600 border-cyan-600 text-white'
  }
};

interface PlanningPreferredPolesSelectProps {
  selectedPoles: PlanningPole[];
  onChange: (nextPoles: PlanningPole[]) => void;
  emptyLabel?: string;
  ariaLabel?: string;
}

export const PlanningPreferredPolesSelect: React.FC<PlanningPreferredPolesSelectProps> = ({
  selectedPoles,
  onChange,
  emptyLabel = 'Choisir un ou plusieurs pôles',
  ariaLabel = 'Pôles souhaités'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const normalizedSelected = useMemo(
    () => normalizePreferredPlanningPoles(selectedPoles),
    [selectedPoles]
  );

  const selectedLabel =
    normalizedSelected.length === 0
      ? emptyLabel
      : normalizedSelected.map(pole => PLANNING_POLE_META[pole].shortLabel).join(' · ');

  return (
    <div ref={dropdownRef} className="relative flex-1 min-w-[210px] sm:max-w-[280px]">
      <button
        type="button"
        onClick={() => setIsOpen(v => !v)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-all cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
          isOpen
            ? 'bg-white dark:bg-[#191920] border-blue-500 text-slate-900 dark:text-white'
            : normalizedSelected.length > 0
              ? 'bg-white dark:bg-[#191920] border-blue-500/50 dark:border-blue-500/45 text-slate-900 dark:text-white hover:border-blue-500'
              : 'bg-white/95 dark:bg-[#191920] border-slate-300/90 dark:border-[#32323C] text-slate-600 dark:text-gray-300 hover:border-slate-400 dark:hover:border-[#444452]'
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {normalizedSelected.length > 0 ? (
            <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
              {normalizedSelected.map(pole => {
                const { Icon, miniIconClass } = POLE_VISUAL_CONFIG[pole];
                return (
                  <span
                    key={pole}
                    className={`w-5 h-5 rounded-md flex items-center justify-center ${miniIconClass}`}
                  >
                    <Icon className="w-3 h-3" />
                  </span>
                );
              })}
            </span>
          ) : (
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 dark:text-gray-500 shrink-0" />
          )}
          <span
            className={`truncate ${
              normalizedSelected.length > 0
                ? 'font-semibold text-slate-900 dark:text-white'
                : 'font-medium text-slate-500 dark:text-gray-400'
            }`}
          >
            {selectedLabel}
          </span>
        </span>

        <span className="flex items-center gap-1.5 shrink-0">
          {normalizedSelected.length > 1 && (
            <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 tabular-nums">
              {normalizedSelected.length}
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
            }`}
          />
        </span>
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-multiselectable="true"
          aria-label={ariaLabel}
          className="absolute right-0 mt-1.5 w-full min-w-[248px] bg-white dark:bg-[#141418] border border-slate-200 dark:border-[#2C2C35] rounded-xl shadow-2xl p-1.5 z-50 text-xs"
        >
          <div className="flex items-center justify-between gap-2 px-2 py-1 mb-1 border-b border-slate-200/80 dark:border-[#24242C]">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-gray-200">
              {ariaLabel}
            </span>
            {normalizedSelected.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tout effacer
              </button>
            )}
          </div>

          <div className="space-y-1">
            {PLANNING_POLE_ORDER.map(pole => {
              const meta = PLANNING_POLE_META[pole];
              const visual = POLE_VISUAL_CONFIG[pole];
              const Icon = visual.Icon;
              const isChecked = normalizedSelected.includes(pole);

              return (
                <button
                  key={pole}
                  type="button"
                  role="option"
                  aria-selected={isChecked}
                  onClick={() => onChange(togglePreferredPlanningPole(normalizedSelected, pole))}
                  className={`w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                    isChecked
                      ? visual.activeRowClass
                      : 'text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#1D1D24]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        isChecked
                          ? visual.checkboxActiveClass
                          : 'bg-white dark:bg-[#1C1C22] border-slate-300 dark:border-[#3A3A44]'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3" strokeWidth={2.5} />}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${visual.iconTileClass}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-slate-900 dark:text-white truncate leading-tight">
                        {meta.shortLabel}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-gray-400 truncate leading-tight">
                        {meta.label}
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
