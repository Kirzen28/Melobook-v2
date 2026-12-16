import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  AudioLines,
  Check,
  Edit3,
  Loader2,
  Mic2,
  Music2,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MemberSkillsMutation } from '../types';
import {
  MAX_DEFAULT_INSTRUMENTS,
  MAX_DEFAULT_VOCAL_ROLES,
  MAX_DEFAULT_VOICE_TYPES,
  MAX_VOICE_TYPE_LENGTH
} from '../utils/memberSkillsUtils';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../utils/motionPresets';
import { useModalEscape } from '../hooks/useModalEscape';

export type MemberSkillsModalTab = 'instruments' | 'vocalRoles' | 'voiceTypes';

interface SkillDraftItem {
  id: string;
  name: string;
  originalName: string | null;
}

const toSkillDraftItems = (list: string[], prefix: string): SkillDraftItem[] =>
  list.map((name, idx) => ({
    id: `${prefix}_${idx}_${name}`,
    name,
    originalName: name
  }));

interface MemberSkillsModalProps {
  isOpen: boolean;
  initialTab?: MemberSkillsModalTab;
  onClose: () => void;
  onAfterSave?: (mutation: MemberSkillsMutation) => void;
}

export const MemberSkillsModal: React.FC<MemberSkillsModalProps> = ({
  isOpen,
  initialTab = 'instruments',
  onClose,
  onAfterSave
}) => {
  const {
    isSuperAdmin,
    memberSkillsConfig,
    saveMemberSkillsConfig,
    resetMemberSkillsConfig
  } = useApp();

  const [activeTab, setActiveTab] = useState<MemberSkillsModalTab>(initialTab);
  const [instDraft, setInstDraft] = useState<SkillDraftItem[]>(() =>
    toSkillDraftItems(memberSkillsConfig.instruments, 'inst')
  );
  const [vocDraft, setVocDraft] = useState<SkillDraftItem[]>(() =>
    toSkillDraftItems(memberSkillsConfig.vocalRoles, 'voc')
  );
  const [voiceTypeDraft, setVoiceTypeDraft] = useState<SkillDraftItem[]>(() =>
    toSkillDraftItems(memberSkillsConfig.voiceTypes, 'vt')
  );
  const [deletedInstOriginals, setDeletedInstOriginals] = useState<string[]>([]);
  const [deletedVocOriginals, setDeletedVocOriginals] = useState<string[]>([]);
  const [deletedVoiceTypeOriginals, setDeletedVoiceTypeOriginals] = useState<string[]>([]);
  const [newItemInput, setNewItemInput] = useState('');
  const [editingSkillKey, setEditingSkillKey] = useState<string | null>(null);
  const [editingSkillValue, setEditingSkillValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setInstDraft(toSkillDraftItems(memberSkillsConfig.instruments, 'inst'));
      setVocDraft(toSkillDraftItems(memberSkillsConfig.vocalRoles, 'voc'));
      setVoiceTypeDraft(toSkillDraftItems(memberSkillsConfig.voiceTypes, 'vt'));
      setDeletedInstOriginals([]);
      setDeletedVocOriginals([]);
      setDeletedVoiceTypeOriginals([]);
      setNewItemInput('');
      setEditingSkillKey(null);
      setEditingSkillValue('');
      setError(null);
      setIsConfirmingReset(false);
    }
  }, [isOpen, initialTab, memberSkillsConfig]);

  useModalEscape(
    isOpen,
    () => {
      if (editingSkillKey) {
        setEditingSkillKey(null);
      } else {
        onClose();
      }
    },
    isSaving
  );

  const mutationSummary = useMemo(() => {
    const instRenames = instDraft
      .filter(i => i.originalName && i.originalName.toLowerCase() !== i.name.toLowerCase())
      .map(i => ({ from: i.originalName as string, to: i.name }));
    const vocRenames = vocDraft
      .filter(v => v.originalName && v.originalName.toLowerCase() !== v.name.toLowerCase())
      .map(v => ({ from: v.originalName as string, to: v.name }));
    const voiceTypeRenames = voiceTypeDraft
      .filter(vt => vt.originalName && vt.originalName.toLowerCase() !== vt.name.toLowerCase())
      .map(vt => ({ from: vt.originalName as string, to: vt.name }));
    const activeInstOrig = new Set(instDraft.map(i => i.originalName?.toLowerCase()).filter(Boolean));
    const activeVocOrig = new Set(vocDraft.map(v => v.originalName?.toLowerCase()).filter(Boolean));
    const activeVtOrig = new Set(voiceTypeDraft.map(vt => vt.originalName?.toLowerCase()).filter(Boolean));
    const instDeletions = deletedInstOriginals.filter(d => !activeInstOrig.has(d.toLowerCase()));
    const vocDeletions = deletedVocOriginals.filter(d => !activeVocOrig.has(d.toLowerCase()));
    const voiceTypeDeletions = deletedVoiceTypeOriginals.filter(d => !activeVtOrig.has(d.toLowerCase()));

    const listChanged =
      instDraft.length !== memberSkillsConfig.instruments.length ||
      instDraft.some((item, idx) => item.name !== memberSkillsConfig.instruments[idx]) ||
      vocDraft.length !== memberSkillsConfig.vocalRoles.length ||
      vocDraft.some((item, idx) => item.name !== memberSkillsConfig.vocalRoles[idx]) ||
      voiceTypeDraft.length !== memberSkillsConfig.voiceTypes.length ||
      voiceTypeDraft.some((item, idx) => item.name !== memberSkillsConfig.voiceTypes[idx]);

    return {
      instRenames,
      instDeletions,
      vocRenames,
      vocDeletions,
      voiceTypeRenames,
      voiceTypeDeletions,
      hasChanges:
        listChanged ||
        instRenames.length > 0 ||
        instDeletions.length > 0 ||
        vocRenames.length > 0 ||
        vocDeletions.length > 0 ||
        voiceTypeRenames.length > 0 ||
        voiceTypeDeletions.length > 0
    };
  }, [
    instDraft,
    vocDraft,
    voiceTypeDraft,
    deletedInstOriginals,
    deletedVocOriginals,
    deletedVoiceTypeOriginals,
    memberSkillsConfig
  ]);

  const isInstruments = activeTab === 'instruments';
  const isVocalRoles = activeTab === 'vocalRoles';
  const isVoiceTypes = activeTab === 'voiceTypes';
  const currentDraft = isInstruments ? instDraft : isVocalRoles ? vocDraft : voiceTypeDraft;
  const maxAllowed = isInstruments
    ? MAX_DEFAULT_INSTRUMENTS
    : isVocalRoles
      ? MAX_DEFAULT_VOCAL_ROLES
      : MAX_DEFAULT_VOICE_TYPES;
  const maxItemLength = isVoiceTypes ? MAX_VOICE_TYPE_LENGTH : 80;

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin || isSaving) return;
    const trimmed = newItemInput.trim().slice(0, maxItemLength);
    if (!trimmed) return;
    if (currentDraft.length >= maxAllowed) {
      setError(
        isInstruments
          ? `Maximum ${MAX_DEFAULT_INSTRUMENTS} instruments par défaut.`
          : isVocalRoles
            ? `Maximum ${MAX_DEFAULT_VOCAL_ROLES} rôles vocaux par défaut.`
            : `Maximum ${MAX_DEFAULT_VOICE_TYPES} types de voix par défaut.`
      );
      return;
    }
    if (currentDraft.some(item => item.name.toLowerCase() === trimmed.toLowerCase())) {
      setError(`« ${trimmed} » existe déjà dans cette liste.`);
      return;
    }
    setError(null);
    const prefix = isInstruments ? 'inst' : isVocalRoles ? 'voc' : 'vt';
    const nextItem: SkillDraftItem = {
      id: `${prefix}_new_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      originalName: null
    };
    if (isInstruments) {
      setInstDraft(prev => [...prev, nextItem]);
    } else if (isVocalRoles) {
      setVocDraft(prev => [...prev, nextItem]);
    } else {
      setVoiceTypeDraft(prev => [...prev, nextItem]);
    }
    setNewItemInput('');
  };

  const handleCommitRename = (item: SkillDraftItem) => {
    const trimmed = editingSkillValue.trim().slice(0, maxItemLength);
    if (!trimmed) return;
    if (currentDraft.some(other => other.id !== item.id && other.name.toLowerCase() === trimmed.toLowerCase())) {
      setError(`« ${trimmed} » existe déjà dans cette liste.`);
      return;
    }
    setError(null);
    if (isInstruments) {
      setInstDraft(prev => prev.map(x => (x.id === item.id ? { ...x, name: trimmed } : x)));
    } else if (isVocalRoles) {
      setVocDraft(prev => prev.map(x => (x.id === item.id ? { ...x, name: trimmed } : x)));
    } else {
      setVoiceTypeDraft(prev => prev.map(x => (x.id === item.id ? { ...x, name: trimmed } : x)));
    }
    setEditingSkillKey(null);
  };

  const handleDeleteItem = (item: SkillDraftItem) => {
    if (isInstruments) {
      setInstDraft(prev => prev.filter(x => x.id !== item.id));
      if (item.originalName) {
        setDeletedInstOriginals(prev =>
          prev.some(d => d.toLowerCase() === item.originalName!.toLowerCase())
            ? prev
            : [...prev, item.originalName!]
        );
      }
    } else if (isVocalRoles) {
      setVocDraft(prev => prev.filter(x => x.id !== item.id));
      if (item.originalName) {
        setDeletedVocOriginals(prev =>
          prev.some(d => d.toLowerCase() === item.originalName!.toLowerCase())
            ? prev
            : [...prev, item.originalName!]
        );
      }
    } else {
      setVoiceTypeDraft(prev => prev.filter(x => x.id !== item.id));
      if (item.originalName) {
        setDeletedVoiceTypeOriginals(prev =>
          prev.some(d => d.toLowerCase() === item.originalName!.toLowerCase())
            ? prev
            : [...prev, item.originalName!]
        );
      }
    }
  };

  const handleSaveAll = async () => {
    if (!isSuperAdmin || isSaving || !mutationSummary.hasChanges) return;
    setIsSaving(true);
    setError(null);
    const mutation: MemberSkillsMutation = {
      instrumentRenames: mutationSummary.instRenames,
      instrumentDeletions: mutationSummary.instDeletions,
      vocalRoleRenames: mutationSummary.vocRenames,
      vocalRoleDeletions: mutationSummary.vocDeletions,
      voiceTypeRenames: mutationSummary.voiceTypeRenames,
      voiceTypeDeletions: mutationSummary.voiceTypeDeletions
    };
    try {
      await saveMemberSkillsConfig(
        {
          id: 'member_skills',
          instruments: instDraft.map(i => i.name),
          vocalRoles: vocDraft.map(v => v.name),
          voiceTypes: voiceTypeDraft.map(vt => vt.name)
        },
        mutation
      );
      onAfterSave?.(mutation);
      onClose();
    } catch {
      setError('Erreur lors de la sauvegarde du référentiel.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    if (!isSuperAdmin || isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      await resetMemberSkillsConfig();
      setIsConfirmingReset(false);
      onClose();
    } catch {
      setError('Erreur lors de la réinitialisation.');
    } finally {
      setIsSaving(false);
    }
  };

  const totalRenames =
    mutationSummary.instRenames.length +
    mutationSummary.vocRenames.length +
    mutationSummary.voiceTypeRenames.length;
  const totalDeletions =
    mutationSummary.instDeletions.length +
    mutationSummary.vocDeletions.length +
    mutationSummary.voiceTypeDeletions.length;

  return (
    <AnimatePresence>
      {isOpen && isSuperAdmin && (
        <motion.div
          {...MODAL_BACKDROP_MOTION}
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-skills-modal-title"
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => {
            if (!isSaving) onClose();
          }}
        >
          <motion.div
            {...MODAL_PANEL_MOTION}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-lg max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="p-4 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 id="member-skills-modal-title" className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Référentiel Instruments &amp; Voix</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                  Liste globale gérée par l’Admin Suprême · mise à jour auto des fiches
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C1C1E] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Segmented Tab Switcher */}
            <div className="px-4 pt-3">
              <div className="grid grid-cols-3 p-1 rounded-lg bg-[#EDF1F5] dark:bg-[#16161B] border border-slate-200 dark:border-[#242428] gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('instruments');
                    setEditingSkillKey(null);
                    setError(null);
                    setNewItemInput('');
                  }}
                  className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
                    isInstruments
                      ? 'bg-white dark:bg-[#1E1E24] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#2E2E36]'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Music2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="truncate">Instruments</span>
                  <span className="font-mono tabular-nums text-[10px] sm:text-[11px] text-slate-500 dark:text-gray-400 shrink-0">
                    ({instDraft.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('vocalRoles');
                    setEditingSkillKey(null);
                    setError(null);
                    setNewItemInput('');
                  }}
                  className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
                    isVocalRoles
                      ? 'bg-white dark:bg-[#1E1E24] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#2E2E36]'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Mic2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span className="truncate">Voix &amp; Chant</span>
                  <span className="font-mono tabular-nums text-[10px] sm:text-[11px] text-slate-500 dark:text-gray-400 shrink-0">
                    ({vocDraft.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('voiceTypes');
                    setEditingSkillKey(null);
                    setError(null);
                    setNewItemInput('');
                  }}
                  className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
                    isVoiceTypes
                      ? 'bg-white dark:bg-[#1E1E24] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#2E2E36]'
                      : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <AudioLines className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span className="truncate">Types de voix</span>
                  <span className="font-mono tabular-nums text-[10px] sm:text-[11px] text-slate-500 dark:text-gray-400 shrink-0">
                    ({voiceTypeDraft.length})
                  </span>
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {error && (
                <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                  <span>{error}</span>
                  <button type="button" onClick={() => setError(null)} className="cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {(totalRenames > 0 || totalDeletions > 0) && (
                <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span className="tabular-nums">
                    Propagation à l’enregistrement :{' '}
                    {totalRenames} renommage(s),{' '}
                    {totalDeletions} suppression(s).
                  </span>
                </div>
              )}

              <form onSubmit={handleAddItem} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newItemInput}
                  onChange={(e) => setNewItemInput(e.target.value)}
                  maxLength={maxItemLength}
                  placeholder={
                    isInstruments
                      ? 'Nouvel instrument par défaut...'
                      : isVocalRoles
                        ? 'Nouveau rôle vocal par défaut...'
                        : 'Nouveau type de voix (ex: Contralto)...'
                  }
                  className="flex-1 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={!newItemInput.trim() || isSaving}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold text-white disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                    isInstruments
                      ? 'bg-blue-600 hover:bg-blue-500'
                      : isVocalRoles
                        ? 'bg-purple-600 hover:bg-purple-500'
                        : 'bg-indigo-600 hover:bg-indigo-500'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter</span>
                </button>
              </form>

              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-gray-400 px-0.5">
                <span>
                  {isInstruments
                    ? 'Instruments disponibles'
                    : isVocalRoles
                      ? 'Rôles vocaux disponibles'
                      : 'Types de voix disponibles'}
                </span>
                <span className="font-mono tabular-nums">
                  {currentDraft.length} / {maxAllowed}
                </span>
              </div>

              {currentDraft.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-gray-400 border border-dashed border-slate-200 dark:border-[#26262E] rounded-lg">
                  {isInstruments
                    ? 'Aucun instrument par défaut configuré.'
                    : isVocalRoles
                      ? 'Aucun rôle vocal par défaut configuré.'
                      : 'Aucun type de voix par défaut configuré.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-[#222226] border border-slate-200 dark:border-[#242429] rounded-xl overflow-hidden bg-white dark:bg-[#141417]">
                  {currentDraft.map((item) => {
                    const editKey = `${activeTab}:${item.id}`;
                    const isEditing = editingSkillKey === editKey;
                    const isRenamed = Boolean(item.originalName && item.originalName !== item.name);

                    return (
                      <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-2">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                            <input
                              type="text"
                              autoFocus
                              maxLength={maxItemLength}
                              value={editingSkillValue}
                              onChange={(e) => setEditingSkillValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  e.stopPropagation();
                                  setEditingSkillKey(null);
                                  return;
                                }
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleCommitRename(item);
                                }
                              }}
                              className="flex-1 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-blue-500 rounded-md px-2.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={!editingSkillValue.trim()}
                              onClick={() => handleCommitRename(item)}
                              className="p-1.5 rounded-md bg-blue-600 text-white cursor-pointer disabled:opacity-50"
                              aria-label="Valider le renommage"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSkillKey(null)}
                              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                              aria-label="Annuler"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                                {item.name}
                              </div>
                              {isRenamed && (
                                <div className="text-[11px] text-amber-600 dark:text-amber-400 truncate">
                                  Renommé depuis « {item.originalName} »
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSkillKey(editKey);
                                  setEditingSkillValue(item.name);
                                }}
                                title="Renommer"
                                aria-label={`Renommer ${item.name}`}
                                className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1F1F26] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteItem(item)}
                                title="Supprimer"
                                aria-label={`Supprimer ${item.name}`}
                                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-[#1F1F26] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 border-t border-slate-200 dark:border-[#222224] flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC] dark:bg-[#141417]">
              {!isConfirmingReset ? (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsConfirmingReset(true)}
                  className="text-xs font-medium text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Valeurs standard</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleResetDefaults()}
                    className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Confirmer
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsConfirmingReset(false)}
                    className="px-2 py-1 rounded-md text-xs font-medium text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Annuler
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-[#333] text-xs font-medium text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#1E1E24] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Fermer
                </button>
                <button
                  type="button"
                  disabled={isSaving || !mutationSummary.hasChanges}
                  onClick={() => void handleSaveAll()}
                  className="px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Enregistrer</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
