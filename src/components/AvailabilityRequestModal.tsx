import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Calendar, Check, Plus, Trash2, Users, X } from 'lucide-react';
import { AvailabilityRequestScope } from '../types';
import { useApp } from '../context/AppContext';
import { DarkDateInput } from './SetlistDatePickerModal';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../utils/motionPresets';
import { formatPlanningDateFr, getTodayIsoDate, isValidIsoDate } from '../utils/planningUtils';
import { compareMembersByFirstName, formatMemberDisplayName } from '../utils/memberNameUtils';
import { useModalEscape } from '../hooks/useModalEscape';

interface AvailabilityRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDates?: string[];
  initialTitle?: string;
  prefillNote?: string;
}

export const AvailabilityRequestModal: React.FC<AvailabilityRequestModalProps> = ({
  isOpen,
  onClose,
  initialDates,
  initialTitle,
  prefillNote
}) => {
  const {
    allUsers,
    planningTeams,
    planningAssignments,
    createAvailabilityRequest
  } = useApp();

  const todayIso = getTodayIsoDate();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [dateInput, setDateInput] = useState(todayIso);
  const [dates, setDates] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState('');
  const [targetScope, setTargetScope] = useState<AvailabilityRequestScope>('all');
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (typeof initialTitle === 'string') {
      setTitle(initialTitle);
    }
    if (Array.isArray(initialDates)) {
      const normalized = Array.from(new Set(initialDates.filter(isValidIsoDate)))
        .sort()
        .slice(0, 62);
      setDates(normalized);
      if (normalized[0]) {
        setDateInput(normalized[0]);
      }
    }
  }, [isOpen, initialDates, initialTitle]);

  useModalEscape(isOpen, onClose, isSaving);

  const upcomingPlannedDates = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of planningAssignments) {
      if (isValidIsoDate(a.date) && a.date >= todayIso && !map.has(a.date)) {
        map.set(a.date, a.title || a.setlistName || 'Événement');
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(0, 8);
  }, [planningAssignments, todayIso]);

  const sortedMembers = useMemo(
    () => [...allUsers].sort(compareMembersByFirstName),
    [allUsers]
  );

  const toggleDate = (d: string) => {
    if (!isValidIsoDate(d)) return;
    setDates(prev =>
      prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d].sort()
    );
  };

  const addDateFromInput = () => {
    if (!isValidIsoDate(dateInput)) return;
    if (!dates.includes(dateInput)) {
      setDates(prev => [...prev, dateInput].sort().slice(0, 62));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Veuillez saisir un titre pour la demande.');
      return;
    }
    if (dates.length === 0) {
      setError('Ajoutez au moins une date.');
      return;
    }
    if (targetScope === 'teams' && selectedTeamIds.length === 0) {
      setError('Sélectionnez au moins une équipe cible.');
      return;
    }
    if (targetScope === 'members' && selectedUids.length === 0) {
      setError('Sélectionnez au moins un membre cible.');
      return;
    }

    setIsSaving(true);
    try {
      await createAvailabilityRequest({
        title: cleanTitle,
        message: message.trim() || undefined,
        dates,
        targetScope,
        targetTeamIds: selectedTeamIds,
        targetUids: selectedUids,
        dueDate: isValidIsoDate(dueDate) ? dueDate : null
      });
      setTitle('');
      setMessage('');
      setDates([]);
      setDueDate('');
      setTargetScope('all');
      setSelectedTeamIds([]);
      setSelectedUids([]);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={MODAL_BACKDROP_MOTION.initial}
          animate={MODAL_BACKDROP_MOTION.animate}
          exit={MODAL_BACKDROP_MOTION.exit}
          transition={MODAL_BACKDROP_MOTION.transition}
          role="dialog"
          aria-modal="true"
          aria-labelledby="availability-request-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => {
            if (!isSaving) onClose();
          }}
        >
          <motion.div
            initial={MODAL_PANEL_MOTION.initial}
            animate={MODAL_PANEL_MOTION.animate}
            exit={MODAL_PANEL_MOTION.exit}
            transition={MODAL_PANEL_MOTION.transition}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl shadow-2xl p-5 sm:p-6 text-slate-900 dark:text-[#E0E0E0]"
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#222224]">
              <div>
                <h2 id="availability-request-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                  Demander des disponibilités
                </h2>
                <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5">
                  Les membres ciblés verront cette demande directement sur leur tableau de bord.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-gray-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C1C1E] transition-colors cursor-pointer shrink-0"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              {error && (
                <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-gray-300 mb-1.5">
                  Titre de la demande
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={140}
                  placeholder="Ex : Cultes et répétitions de janvier"
                  className="w-full bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2A2A2D] rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-gray-300 mb-1.5">
                  Message aux membres (optionnel)
                </label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={600}
                  rows={2}
                  placeholder="Précisions horaires, répétition générale, contexte..."
                  className="w-full bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-300 dark:border-[#2A2A2D] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                    Dates à renseigner ({dates.length})
                  </label>
                  {prefillNote && (
                    <span className="text-[11px] font-medium text-blue-700 dark:text-blue-300">
                      {prefillNote}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <DarkDateInput
                      value={dateInput}
                      onChange={setDateInput}
                      ariaLabel="Choisir une date"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={addDateFromInput}
                    className="px-3 py-2 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#27272A] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Ajouter la date</span>
                  </button>
                </div>

                {upcomingPlannedDates.length > 0 && (
                  <div className="pt-1">
                    <div className="text-[11px] text-slate-500 dark:text-gray-400 mb-1.5">
                      Ajout rapide depuis le planning :
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {upcomingPlannedDates.map(([d, label]) => {
                        const selected = dates.includes(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => toggleDate(d)}
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer tabular-nums flex items-center gap-1 ${
                              selected
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-[#F4F6F9] dark:bg-[#18181B] border-slate-200 dark:border-[#2A2A2D] text-slate-700 dark:text-gray-300 hover:border-blue-500/50'
                            }`}
                          >
                            {selected && <Check className="w-3 h-3" />}
                            <span>{formatPlanningDateFr(d)}</span>
                            <span className="opacity-75 truncate max-w-[110px]">· {label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {dates.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {dates.map(d => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleDate(d)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-600/10 border border-blue-500/30 text-xs font-medium text-blue-700 dark:text-blue-300 tabular-nums hover:bg-rose-500/10 hover:border-rose-500/30 hover:text-rose-600 dark:hover:text-rose-300 transition-colors cursor-pointer"
                        title="Retirer cette date"
                      >
                        <Calendar className="w-3 h-3" />
                        <span>{formatPlanningDateFr(d)}</span>
                        <Trash2 className="w-3 h-3 opacity-70" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-gray-300 mb-1.5">
                    Membres ciblés
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D]">
                    {([
                      { id: 'all', label: 'Tous' },
                      { id: 'teams', label: 'Équipes' },
                      { id: 'members', label: 'Membres' }
                    ] as const).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTargetScope(opt.id)}
                        className={`px-2 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          targetScope === opt.id
                            ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-gray-300 mb-1.5">
                    Date limite de réponse (optionnel)
                  </label>
                  <DarkDateInput
                    value={dueDate}
                    onChange={setDueDate}
                    ariaLabel="Date limite"
                  />
                </div>
              </div>

              {targetScope === 'teams' && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Sélectionner les équipes</span>
                  </div>
                  {planningTeams.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      Aucune équipe configurée dans cette bibliothèque.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-2 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D]">
                      {planningTeams.map(team => {
                        const active = selectedTeamIds.includes(team.id);
                        return (
                          <button
                            key={team.id}
                            type="button"
                            onClick={() =>
                              setSelectedTeamIds(prev =>
                                prev.includes(team.id)
                                  ? prev.filter(x => x !== team.id)
                                  : [...prev, team.id]
                              )
                            }
                            className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white dark:bg-[#111112] border-slate-200 dark:border-[#2A2A2D] text-slate-700 dark:text-gray-300'
                            }`}
                          >
                            {team.name} · {team.members.length}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {targetScope === 'members' && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                    Sélectionner les membres ({selectedUids.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-lg bg-[#F4F6F9] dark:bg-[#18181B] border border-slate-200 dark:border-[#2A2A2D]">
                    {sortedMembers.map(member => {
                      const active = selectedUids.includes(member.uid);
                      return (
                        <button
                          key={member.uid}
                          type="button"
                          onClick={() =>
                            setSelectedUids(prev =>
                              prev.includes(member.uid)
                                ? prev.filter(x => x !== member.uid)
                                : [...prev, member.uid]
                            )
                          }
                          className={`px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white dark:bg-[#111112] border-slate-200 dark:border-[#2A2A2D] text-slate-700 dark:text-gray-300'
                          }`}
                        >
                          {formatMemberDisplayName(member)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#222224]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg bg-[#F4F6F9] dark:bg-[#18181C] border border-slate-300 dark:border-[#2E2E36] text-xs font-semibold text-slate-700 dark:text-gray-300 hover:bg-slate-200/70 dark:hover:bg-[#23232A] transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? 'Envoi...' : 'Envoyer la demande'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
