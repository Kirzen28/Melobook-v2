import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { canAutoFocusSearch } from '../../../utils/autoFocusUtils';
import {
  Check,
  ChevronDown,
  Edit3,
  Plus,
  RotateCcw,
  ShieldCheck,
  Tag,
  Trash2,
  X
} from 'lucide-react';
import { MAX_PLANNING_EVENT_TYPES } from '../../../utils/planningUtils';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../../../utils/motionPresets';
import { useEscapeKey } from '../../../utils/useEscapeKey';
import { SuperAdminEditBadgeButton } from '../../SuperAdminEditBadgeButton';
import { MODAL_INPUT_CLS } from './PlanningLocationControls';

interface PlanningEventTypeSelectorProps {
  value: string;
  eventTypes: string[];
  onChange: (value: string) => void;
  onQuickCreateType?: (newType: string) => void | Promise<void>;
  isSuperAdmin?: boolean;
  onOpenManageTypes?: () => void;
  selectClassName?: string;
  inputClassName?: string;
  ariaLabel?: string;
  allowEmpty?: boolean;
  allowCustom?: boolean;
}

export const PlanningEventTypeSelector: React.FC<PlanningEventTypeSelectorProps> = ({
  value,
  eventTypes,
  onChange,
  onQuickCreateType,
  isSuperAdmin = false,
  onOpenManageTypes,
  selectClassName,
  ariaLabel = "Type d'événement",
  allowEmpty = false,
  allowCustom = true
}) => {
  const trimmed = value.trim();
  const matchedEvent = eventTypes.find(t => t.toLowerCase() === trimmed.toLowerCase());
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      return;
    }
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

  const allOptions = useMemo(() => {
    if (trimmed && !matchedEvent) {
      return [trimmed, ...eventTypes];
    }
    return eventTypes;
  }, [eventTypes, matchedEvent, trimmed]);

  const searchTrimmed = searchQuery.trim().slice(0, 80);
  const filteredOptions = useMemo(() => {
    if (!searchTrimmed) return allOptions;
    const q = searchTrimmed.toLowerCase();
    return allOptions.filter(opt => opt.toLowerCase().includes(q));
  }, [allOptions, searchTrimmed]);

  const exactMatch = useMemo(
    () => allOptions.find(opt => opt.toLowerCase() === searchTrimmed.toLowerCase()) || null,
    [allOptions, searchTrimmed]
  );

  const canQuickCreate = Boolean(
    searchTrimmed &&
      !exactMatch &&
      ((isSuperAdmin && onQuickCreateType) || allowCustom)
  );

  const handleQuickCreate = () => {
    if (!searchTrimmed) return;
    if (exactMatch) {
      onChange(exactMatch);
      setSearchQuery('');
      setIsOpen(false);
      return;
    }
    if (isSuperAdmin && onQuickCreateType) {
      void onQuickCreateType(searchTrimmed);
    } else if (!allowCustom) {
      return;
    }
    onChange(searchTrimmed);
    setSearchQuery('');
    setIsOpen(false);
  };

  const displayLabel = matchedEvent || trimmed || '— Choisir un événement —';

  return (
    <div ref={dropdownRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen(v => !v)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className={
          selectClassName
            ? `${selectClassName} flex items-center justify-between gap-2 text-left`
            : `w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors cursor-pointer ${
                isOpen
                  ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-blue-500 text-slate-900 dark:text-white'
                  : 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] hover:border-slate-400 dark:hover:border-[#444] text-slate-900 dark:text-white'
              }`
        }
      >
        <span className="flex items-center gap-2 min-w-0">
          <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className={`truncate ${!matchedEvent && !trimmed ? 'text-slate-400 dark:text-gray-500' : ''}`}>
            {displayLabel}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 mt-1.5 w-full min-w-[260px] bg-slate-50 dark:bg-[#141416] border border-slate-300 dark:border-[#2A2A2D] rounded-lg shadow-2xl p-2.5 z-50 text-xs animate-in fade-in zoom-in-95 duration-100"
        >
          {/* Header with Title & Active Value */}
          <div className="flex items-center justify-between gap-2 mb-2 px-0.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white text-xs">
              <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>{ariaLabel}</span>
            </div>
            {trimmed ? (
              <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold truncate max-w-[140px]">
                {matchedEvent || trimmed}
              </span>
            ) : (
              <span className="text-[11px] text-gray-500">Aucun</span>
            )}
          </div>

          {/* Search & Quick Creation Field */}
          <div className="flex items-center gap-1.5 mb-2">
            <input
              type="text"
              placeholder="Rechercher ou créer un type..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (canQuickCreate || exactMatch) {
                    handleQuickCreate();
                  } else if (filteredOptions.length === 1) {
                    onChange(filteredOptions[0]);
                    setIsOpen(false);
                  }
                }
              }}
              maxLength={80}
              autoFocus={canAutoFocusSearch()}
              className="flex-1 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
            />
            {canQuickCreate && (
              <button
                type="button"
                onClick={handleQuickCreate}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
                title={
                  isSuperAdmin && onQuickCreateType
                    ? 'Créer et ajouter ce type à la liste globale'
                    : 'Utiliser ce type pour cet événement'
                }
              >
                <Plus className="w-3 h-3" />
                <span>Créer</span>
              </button>
            )}
          </div>

          {/* Single-Select List */}
          <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
            {filteredOptions.length === 0 ? (
              <div className="py-3 text-center text-gray-500 text-xs">
                {canQuickCreate ? (
                  <div>
                    <span>Aucun type correspondant.</span>
                    <button
                      type="button"
                      onClick={handleQuickCreate}
                      className="mx-auto mt-1.5 inline-flex items-center justify-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
                    >
                      + Créer &quot;{searchTrimmed}&quot;
                    </button>
                  </div>
                ) : (
                  'Aucun type disponible'
                )}
              </div>
            ) : (
              filteredOptions.map((typeLabel) => {
                const isSelected = Boolean(trimmed && trimmed.toLowerCase() === typeLabel.toLowerCase());
                const isCustomTemporary =
                  trimmed.toLowerCase() === typeLabel.toLowerCase() && !matchedEvent;
                return (
                  <button
                    key={typeLabel}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(typeLabel);
                      setSearchQuery('');
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded cursor-pointer transition-colors text-left ${
                      isSelected
                        ? 'bg-blue-600/15 text-blue-700 dark:text-blue-300 font-medium'
                        : 'hover:bg-slate-200/70 dark:hover:bg-[#1C1C1E] text-slate-700 dark:text-gray-300'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate pr-2">
                      <span className="truncate">{typeLabel}</span>
                      {isCustomTemporary && (
                        <span className="text-[10px] text-slate-500 dark:text-gray-400 bg-[#F4F6F9] dark:bg-[#0A0A0B] px-1.5 py-0.2 rounded border border-slate-200 dark:border-[#222224]">
                          Perso
                        </span>
                      )}
                    </span>
                    <span
                      className={`w-4 h-4 rounded-full shrink-0 flex items-center justify-center border transition-colors ${
                        isSelected
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'border-slate-300 dark:border-[#444] bg-[#EDF1F5] dark:bg-[#1C1C1E]'
                      }`}
                    >
                      {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Footer Bar */}
          <div className="flex items-center justify-between gap-2 pt-2 mt-2 border-t border-slate-200 dark:border-[#222224]">
            <div className="flex items-center gap-2 min-w-0">
              {allowEmpty && trimmed && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setSearchQuery('');
                    setIsOpen(false);
                  }}
                  className="text-[11px] text-slate-600 dark:text-gray-400 hover:text-rose-800 dark:hover:text-rose-400 transition-colors cursor-pointer"
                >
                  Effacer
                </button>
              )}
              {isSuperAdmin && onOpenManageTypes && (
                <SuperAdminEditBadgeButton
                  isSuperAdmin={isSuperAdmin}
                  onClick={() => {
                    setIsOpen(false);
                    onOpenManageTypes();
                  }}
                  label="Admin Suprême · Gérer"
                  title="Créer, éditer ou supprimer les types d'événements"
                />
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3 py-1 rounded bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#2A2A2D] text-slate-700 dark:text-gray-300 text-[11px] font-medium border border-slate-300 dark:border-[#333] transition-colors cursor-pointer shrink-0"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface PlanningEventTypesModalProps {
  isOpen: boolean;
  onClose: () => void;
  eventTypes: string[];
  isSuperAdmin: boolean;
  onSaveEventTypes: (nextTypes: string[]) => Promise<void>;
  onResetEventTypes: () => Promise<void>;
}

export const PlanningEventTypesModal: React.FC<PlanningEventTypesModalProps> = ({
  isOpen,
  onClose,
  eventTypes,
  isSuperAdmin,
  onSaveEventTypes,
  onResetEventTypes
}) => {
  const [newLabel, setNewLabel] = useState('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [confirmDeleteIndex, setConfirmDeleteIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setNewLabel('');
      setEditingIndex(null);
      setEditingValue('');
      setConfirmDeleteIndex(null);
      setError(null);
    }
  }, [isOpen]);

  useEscapeKey(isOpen, () => {
    if (editingIndex !== null) {
      setEditingIndex(null);
      return;
    }
    onClose();
  });

  const handleAddEventType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin || isSaving) return;
    const trimmed = newLabel.trim().slice(0, 80);
    if (!trimmed) return;
    if (eventTypes.length >= MAX_PLANNING_EVENT_TYPES) {
      setError(`Maximum ${MAX_PLANNING_EVENT_TYPES} types d’événements.`);
      return;
    }
    if (eventTypes.some(t => t.toLowerCase() === trimmed.toLowerCase())) {
      setError(`« ${trimmed} » existe déjà.`);
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await onSaveEventTypes([...eventTypes, trimmed]);
      setNewLabel('');
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'ajouter ce type d’événement.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEventRename = async (idx: number) => {
    if (!isSuperAdmin || isSaving) return;
    const trimmed = editingValue.trim().slice(0, 80);
    if (!trimmed) return;
    if (eventTypes.some((t, i) => i !== idx && t.toLowerCase() === trimmed.toLowerCase())) {
      setError(`« ${trimmed} » existe déjà.`);
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await onSaveEventTypes(eventTypes.map((t, i) => (i === idx ? trimmed : t)));
      setEditingIndex(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de renommer ce type d’événement.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteEventType = async (idx: number) => {
    if (!isSuperAdmin || isSaving) return;
    if (eventTypes.length <= 1) {
      setError('Au moins un type d’événement doit être conservé.');
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await onSaveEventTypes(eventTypes.filter((_, i) => i !== idx));
      setConfirmDeleteIndex(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de supprimer ce type d’événement.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    if (!isSuperAdmin || isSaving) return;
    setError(null);
    setIsSaving(true);
    try {
      await onResetEventTypes();
      setEditingIndex(null);
      setConfirmDeleteIndex(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de réinitialiser les types d’événements.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && isSuperAdmin && (
        <motion.div
          {...MODAL_BACKDROP_MOTION}
          role="dialog"
          aria-modal="true"
          aria-label="Types d’événements"
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            {...MODAL_PANEL_MOTION}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-md max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="p-4 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Types d’événements ({eventTypes.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                  Liste globale gérée par l’Admin Suprême
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {error && (
                <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                  <span>{error}</span>
                  <button type="button" onClick={() => setError(null)} className="cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <form onSubmit={handleAddEventType} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="Nouveau type (ex: Soirée de prière...)"
                  maxLength={80}
                  className={`flex-1 ${MODAL_INPUT_CLS}`}
                />
                <button
                  type="submit"
                  disabled={!newLabel.trim() || isSaving}
                  className="px-3 py-1.5 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter</span>
                </button>
              </form>

              <div className="divide-y divide-slate-200 dark:divide-[#222226] border border-slate-200 dark:border-[#242429] rounded-xl overflow-hidden bg-white dark:bg-[#141417]">
                {eventTypes.map((typeLabel, idx) => {
                  const isEditing = editingIndex === idx;
                  return (
                    <div key={`${idx}_${typeLabel}`} className="px-3 py-2 flex items-center justify-between gap-2">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5 flex-1 min-w-0">
                          <input
                            type="text"
                            autoFocus
                            maxLength={80}
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                setEditingIndex(null);
                                return;
                              }
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleSaveEventRename(idx);
                              }
                            }}
                            className={`flex-1 ${MODAL_INPUT_CLS}`}
                          />
                          <button
                            type="button"
                            disabled={isSaving || !editingValue.trim()}
                            onClick={() => void handleSaveEventRename(idx)}
                            className="p-1.5 rounded-md bg-blue-600 text-white cursor-pointer disabled:opacity-50"
                            aria-label="Valider"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingIndex(null)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            aria-label="Annuler"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="text-xs font-medium text-slate-900 dark:text-white truncate">
                            {typeLabel}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingIndex(idx);
                                setEditingValue(typeLabel);
                                setConfirmDeleteIndex(null);
                              }}
                              title="Renommer"
                              className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1F1F26] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={eventTypes.length <= 1 || isSaving}
                              onClick={() => {
                                if (confirmDeleteIndex === idx) {
                                  void handleDeleteEventType(idx);
                                } else {
                                  setConfirmDeleteIndex(idx);
                                }
                              }}
                              title={
                                eventTypes.length <= 1
                                  ? 'Au moins un type requis'
                                  : confirmDeleteIndex === idx
                                    ? 'Confirmer la suppression'
                                    : 'Supprimer'
                              }
                              className={`p-1.5 rounded-md cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                                confirmDeleteIndex === idx
                                  ? 'bg-rose-600 text-white'
                                  : 'text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-[#1F1F26]'
                              }`}
                            >
                              {confirmDeleteIndex === idx ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 dark:border-[#222224] flex items-center justify-between gap-2 bg-[#F8FAFC] dark:bg-[#141417]">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleReset()}
                className="text-xs font-medium text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Valeurs par défaut</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-slate-200 dark:bg-[#242429] text-slate-800 dark:text-gray-200 hover:bg-slate-300 dark:hover:bg-[#2E2E36] cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
