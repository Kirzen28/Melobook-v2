import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  AudioLines,
  Check,
  Edit3,
  Globe,
  Layers,
  Loader2,
  Mic2,
  Monitor,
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
  MAX_DEFAULT_REGIE_ROLES,
  MAX_DEFAULT_VOCAL_ROLES,
  MAX_DEFAULT_VOICE_TYPES,
  MAX_VOICE_TYPE_LENGTH,
  resolveEffectiveRegieRoles
} from '../utils/memberSkillsUtils';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../utils/motionPresets';
import { useModalEscape } from '../hooks/useModalEscape';

export type MemberSkillsModalTab = 'instruments' | 'vocalRoles' | 'voiceTypes' | 'regieRoles';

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
  initialTab = 'instruments' as MemberSkillsModalTab,
  onClose,
  onAfterSave
}) => {
  const {
    isSuperAdmin,
    canManageGroups,
    currentGroup,
    currentUser,
    memberSkillsConfig,
    saveMemberSkillsConfig,
    saveGroupRegieRolesConfig,
    resetMemberSkillsConfig
  } = useApp();

  const canEditGroupRegie = Boolean(
    currentGroup && (isSuperAdmin || canManageGroups || currentGroup.ownerId === currentUser?.uid)
  );
  const canOpenModal = isSuperAdmin || (canEditGroupRegie && initialTab === 'regieRoles');

  const [activeTab, setActiveTab] = useState<MemberSkillsModalTab>(
    isSuperAdmin ? initialTab : 'regieRoles'
  );
  const [regieScope, setRegieScope] = useState<'global' | 'group'>('global');
  const [instDraft, setInstDraft] = useState<SkillDraftItem[]>(() =>
    toSkillDraftItems(memberSkillsConfig.instruments, 'inst')
  );
  const [vocDraft, setVocDraft] = useState<SkillDraftItem[]>(() =>
    toSkillDraftItems(memberSkillsConfig.vocalRoles, 'voc')
  );
  const [voiceTypeDraft, setVoiceTypeDraft] = useState<SkillDraftItem[]>(() =>
    toSkillDraftItems(memberSkillsConfig.voiceTypes, 'vt')
  );
  const [regieDraft, setRegieDraft] = useState<SkillDraftItem[]>(() =>
    toSkillDraftItems(resolveEffectiveRegieRoles(memberSkillsConfig, currentGroup), 'regie')
  );
  const [deletedInstOriginals, setDeletedInstOriginals] = useState<string[]>([]);
  const [deletedVocOriginals, setDeletedVocOriginals] = useState<string[]>([]);
  const [deletedVoiceTypeOriginals, setDeletedVoiceTypeOriginals] = useState<string[]>([]);
  const [deletedRegieOriginals, setDeletedRegieOriginals] = useState<string[]>([]);
  const [newItemInput, setNewItemInput] = useState('');
  const [editingSkillKey, setEditingSkillKey] = useState<string | null>(null);
  const [editingSkillValue, setEditingSkillValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const nextTab: MemberSkillsModalTab = isSuperAdmin ? initialTab : ('regieRoles' as const);
      const nextRegieScope: 'global' | 'group' = !isSuperAdmin
        ? 'group'
        : nextTab === 'regieRoles' && currentGroup && Array.isArray(currentGroup.regieRoles)
          ? 'group'
          : 'global';
      setActiveTab(nextTab);
      setRegieScope(nextRegieScope);
      setInstDraft(toSkillDraftItems(memberSkillsConfig.instruments, 'inst'));
      setVocDraft(toSkillDraftItems(memberSkillsConfig.vocalRoles, 'voc'));
      setVoiceTypeDraft(toSkillDraftItems(memberSkillsConfig.voiceTypes, 'vt'));
      setRegieDraft(
        toSkillDraftItems(
          nextRegieScope === 'group'
            ? resolveEffectiveRegieRoles(memberSkillsConfig, currentGroup)
            : memberSkillsConfig.regieRoles,
          'regie'
        )
      );
      setDeletedInstOriginals([]);
      setDeletedVocOriginals([]);
      setDeletedVoiceTypeOriginals([]);
      setDeletedRegieOriginals([]);
      setNewItemInput('');
      setEditingSkillKey(null);
      setEditingSkillValue('');
      setError(null);
      setIsConfirmingReset(false);
    }
  }, [isOpen, initialTab, isSuperAdmin, memberSkillsConfig, currentGroup]);

  useModalEscape(
    isOpen && canOpenModal,
    () => {
      if (editingSkillKey) {
        setEditingSkillKey(null);
      } else {
        onClose();
      }
    },
    isSaving
  );

  const regieBaselineList = useMemo(
    () =>
      regieScope === 'group'
        ? resolveEffectiveRegieRoles(memberSkillsConfig, currentGroup)
        : memberSkillsConfig.regieRoles,
    [regieScope, memberSkillsConfig, currentGroup]
  );

  const handleSwitchRegieScope = (nextScope: 'global' | 'group') => {
    if (!isSuperAdmin || nextScope === regieScope) return;
    setRegieScope(nextScope);
    setRegieDraft(
      toSkillDraftItems(
        nextScope === 'group'
          ? resolveEffectiveRegieRoles(memberSkillsConfig, currentGroup)
          : memberSkillsConfig.regieRoles,
        'regie'
      )
    );
    setDeletedRegieOriginals([]);
    setEditingSkillKey(null);
    setError(null);
    setIsConfirmingReset(false);
  };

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
    const regieRenames = regieDraft
      .filter(r => r.originalName && r.originalName.toLowerCase() !== r.name.toLowerCase())
      .map(r => ({ from: r.originalName as string, to: r.name }));

    const activeInstOrig = new Set(instDraft.map(i => i.originalName?.toLowerCase()).filter(Boolean));
    const activeVocOrig = new Set(vocDraft.map(v => v.originalName?.toLowerCase()).filter(Boolean));
    const activeVtOrig = new Set(voiceTypeDraft.map(vt => vt.originalName?.toLowerCase()).filter(Boolean));
    const activeRegieOrig = new Set(regieDraft.map(r => r.originalName?.toLowerCase()).filter(Boolean));

    const instDeletions = deletedInstOriginals.filter(d => !activeInstOrig.has(d.toLowerCase()));
    const vocDeletions = deletedVocOriginals.filter(d => !activeVocOrig.has(d.toLowerCase()));
    const voiceTypeDeletions = deletedVoiceTypeOriginals.filter(d => !activeVtOrig.has(d.toLowerCase()));
    const regieDeletions = deletedRegieOriginals.filter(d => !activeRegieOrig.has(d.toLowerCase()));

    const globalOtherChanged =
      instDraft.length !== memberSkillsConfig.instruments.length ||
      instDraft.some((item, idx) => item.name !== memberSkillsConfig.instruments[idx]) ||
      vocDraft.length !== memberSkillsConfig.vocalRoles.length ||
      vocDraft.some((item, idx) => item.name !== memberSkillsConfig.vocalRoles[idx]) ||
      voiceTypeDraft.length !== memberSkillsConfig.voiceTypes.length ||
      voiceTypeDraft.some((item, idx) => item.name !== memberSkillsConfig.voiceTypes[idx]) ||
      instRenames.length > 0 ||
      instDeletions.length > 0 ||
      vocRenames.length > 0 ||
      vocDeletions.length > 0 ||
      voiceTypeRenames.length > 0 ||
      voiceTypeDeletions.length > 0;

    const regieChanged =
      regieDraft.length !== regieBaselineList.length ||
      regieDraft.some((item, idx) => item.name !== regieBaselineList[idx]) ||
      regieRenames.length > 0 ||
      regieDeletions.length > 0;

    return {
      instRenames,
      instDeletions,
      vocRenames,
      vocDeletions,
      voiceTypeRenames,
      voiceTypeDeletions,
      regieRenames,
      regieDeletions,
      globalOtherChanged,
      regieChanged,
      hasChanges: isSuperAdmin ? globalOtherChanged || regieChanged : regieChanged
    };
  }, [
    instDraft,
    vocDraft,
    voiceTypeDraft,
    regieDraft,
    deletedInstOriginals,
    deletedVocOriginals,
    deletedVoiceTypeOriginals,
    deletedRegieOriginals,
    memberSkillsConfig,
    regieBaselineList,
    isSuperAdmin
  ]);

  const isInstruments = activeTab === 'instruments';
  const isVocalRoles = activeTab === 'vocalRoles';
  const isVoiceTypes = activeTab === 'voiceTypes';
  const isRegieRoles = activeTab === 'regieRoles';
  const currentDraft = isInstruments
    ? instDraft
    : isVocalRoles
      ? vocDraft
      : isVoiceTypes
        ? voiceTypeDraft
        : regieDraft;
  const maxAllowed = isInstruments
    ? MAX_DEFAULT_INSTRUMENTS
    : isVocalRoles
      ? MAX_DEFAULT_VOCAL_ROLES
      : isVoiceTypes
        ? MAX_DEFAULT_VOICE_TYPES
        : MAX_DEFAULT_REGIE_ROLES;
  const maxItemLength = isVoiceTypes ? MAX_VOICE_TYPE_LENGTH : 80;

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canOpenModal || isSaving) return;
    if (!isSuperAdmin && !isRegieRoles) return;
    const trimmed = newItemInput.trim().slice(0, maxItemLength);
    if (!trimmed) return;
    if (currentDraft.length >= maxAllowed) {
      setError(
        isInstruments
          ? `Maximum ${MAX_DEFAULT_INSTRUMENTS} instruments par défaut.`
          : isVocalRoles
            ? `Maximum ${MAX_DEFAULT_VOCAL_ROLES} rôles vocaux par défaut.`
            : isVoiceTypes
              ? `Maximum ${MAX_DEFAULT_VOICE_TYPES} types de voix par défaut.`
              : `Maximum ${MAX_DEFAULT_REGIE_ROLES} rôles Régie par défaut.`
      );
      return;
    }
    if (currentDraft.some(item => item.name.toLowerCase() === trimmed.toLowerCase())) {
      setError(`« ${trimmed} » existe déjà dans cette liste.`);
      return;
    }
    setError(null);
    const prefix = isInstruments ? 'inst' : isVocalRoles ? 'voc' : isVoiceTypes ? 'vt' : 'regie';
    const nextItem: SkillDraftItem = {
      id: `${prefix}_new_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      originalName: null
    };
    if (isInstruments) {
      setInstDraft(prev => [...prev, nextItem]);
    } else if (isVocalRoles) {
      setVocDraft(prev => [...prev, nextItem]);
    } else if (isVoiceTypes) {
      setVoiceTypeDraft(prev => [...prev, nextItem]);
    } else {
      setRegieDraft(prev => [...prev, nextItem]);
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
    } else if (isVoiceTypes) {
      setVoiceTypeDraft(prev => prev.map(x => (x.id === item.id ? { ...x, name: trimmed } : x)));
    } else {
      setRegieDraft(prev => prev.map(x => (x.id === item.id ? { ...x, name: trimmed } : x)));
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
    } else if (isVoiceTypes) {
      setVoiceTypeDraft(prev => prev.filter(x => x.id !== item.id));
      if (item.originalName) {
        setDeletedVoiceTypeOriginals(prev =>
          prev.some(d => d.toLowerCase() === item.originalName!.toLowerCase())
            ? prev
            : [...prev, item.originalName!]
        );
      }
    } else {
      setRegieDraft(prev => prev.filter(x => x.id !== item.id));
      if (item.originalName) {
        setDeletedRegieOriginals(prev =>
          prev.some(d => d.toLowerCase() === item.originalName!.toLowerCase())
            ? prev
            : [...prev, item.originalName!]
        );
      }
    }
  };

  const handleSaveAll = async () => {
    if (!canOpenModal || isSaving || !mutationSummary.hasChanges) return;
    setIsSaving(true);
    setError(null);

    const regieNames = regieDraft.map(r => r.name);
    const fullMutation: MemberSkillsMutation = {
      instrumentRenames: mutationSummary.instRenames,
      instrumentDeletions: mutationSummary.instDeletions,
      vocalRoleRenames: mutationSummary.vocRenames,
      vocalRoleDeletions: mutationSummary.vocDeletions,
      voiceTypeRenames: mutationSummary.voiceTypeRenames,
      voiceTypeDeletions: mutationSummary.voiceTypeDeletions,
      regieRoleRenames: mutationSummary.regieRenames,
      regieRoleDeletions: mutationSummary.regieDeletions
    };

    try {
      if (!isSuperAdmin || (regieScope === 'group' && mutationSummary.regieChanged)) {
        await saveGroupRegieRolesConfig(regieNames, {
          regieRoleRenames: mutationSummary.regieRenames,
          regieRoleDeletions: mutationSummary.regieDeletions
        });
      }

      if (isSuperAdmin && (mutationSummary.globalOtherChanged || (regieScope === 'global' && mutationSummary.regieChanged))) {
        await saveMemberSkillsConfig(
          {
            id: 'member_skills',
            instruments: instDraft.map(i => i.name),
            vocalRoles: vocDraft.map(v => v.name),
            voiceTypes: voiceTypeDraft.map(vt => vt.name),
            regieRoles: regieScope === 'global' ? regieNames : memberSkillsConfig.regieRoles
          },
          regieScope === 'global'
            ? fullMutation
            : {
                ...fullMutation,
                regieRoleRenames: undefined,
                regieRoleDeletions: undefined
              }
        );
      }

      onAfterSave?.(fullMutation);
      onClose();
    } catch {
      setError('Erreur lors de la sauvegarde du référentiel.');
    } finally {
      setIsSaving(false);
    }
  };

  const isGroupRegieResetMode = isRegieRoles && (!isSuperAdmin || regieScope === 'group');
  const canResetGroupRegie = Boolean(currentGroup && Array.isArray(currentGroup.regieRoles));

  const handleResetDefaults = async () => {
    if (!canOpenModal || isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      if (isGroupRegieResetMode) {
        await saveGroupRegieRolesConfig(null);
      } else if (isSuperAdmin) {
        await resetMemberSkillsConfig();
      }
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
    mutationSummary.voiceTypeRenames.length +
    mutationSummary.regieRenames.length;
  const totalDeletions =
    mutationSummary.instDeletions.length +
    mutationSummary.vocDeletions.length +
    mutationSummary.voiceTypeDeletions.length +
    mutationSummary.regieDeletions.length;

  return (
    <AnimatePresence>
      {isOpen && canOpenModal && (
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
            className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="p-4 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 id="member-skills-modal-title" className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  {isSuperAdmin ? (
                    <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0" />
                  ) : (
                    <Monitor className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  )}
                  <span>
                    {isSuperAdmin
                      ? 'Référentiel Instruments, Voix & Régie'
                      : `Rôles Régie · ${currentGroup?.name || 'Bibliothèque'}`}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                  {isSuperAdmin
                    ? 'Catalogue global géré par l’Admin Suprême · Régie personnalisable par bibliothèque'
                    : 'Liste des rôles Régie de cette bibliothèque · mise à jour auto des fiches'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="min-h-[40px] min-w-[40px] -mr-1 flex items-center justify-center rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-200 dark:border-[#2D2D35] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Segmented Tab Switcher (SuperAdmin sees all 4; Library Admin sees Régie scope) */}
            {isSuperAdmin && (
              <div className="px-4 pt-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 p-1 rounded-lg bg-[#EDF1F5] dark:bg-[#16161B] border border-slate-200 dark:border-[#242428] gap-1">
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
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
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
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    <Mic2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                    <span className="truncate">Vocaliste</span>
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
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    <AudioLines className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span className="truncate">Voix</span>
                    <span className="font-mono tabular-nums text-[10px] sm:text-[11px] text-slate-500 dark:text-gray-400 shrink-0">
                      ({voiceTypeDraft.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('regieRoles');
                      setEditingSkillKey(null);
                      setError(null);
                      setNewItemInput('');
                    }}
                    className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
                      isRegieRoles
                        ? 'bg-white dark:bg-[#1E1E24] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#2E2E36]'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span className="truncate">Régie</span>
                    <span className="font-mono tabular-nums text-[10px] sm:text-[11px] text-slate-500 dark:text-gray-400 shrink-0">
                      ({regieDraft.length})
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {isRegieRoles && isSuperAdmin && currentGroup && (
                <div className="grid grid-cols-2 p-1 rounded-lg bg-[#F4F6F9] dark:bg-[#16161B] border border-slate-200 dark:border-[#26262E] gap-1">
                  <button
                    type="button"
                    onClick={() => handleSwitchRegieScope('global')}
                    className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                      regieScope === 'global'
                        ? 'bg-white dark:bg-[#1E1E24] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#2E2E36]'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span className="truncate">Catalogue global</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchRegieScope('group')}
                    className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                      regieScope === 'group'
                        ? 'bg-white dark:bg-[#1E1E24] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#2E2E36]'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span className="truncate">
                      {currentGroup.name}
                      {Array.isArray(currentGroup.regieRoles) ? ' (perso)' : ''}
                    </span>
                  </button>
                </div>
              )}

              {error && (
                <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    aria-label="Fermer l’erreur"
                    className="p-1 rounded-md bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 cursor-pointer shrink-0"
                  >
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
                        : isVoiceTypes
                          ? 'Nouveau type de voix (ex: Contralto)...'
                          : 'Nouveau rôle Régie (ex: Streaming, Broadcast)...'
                  }
                  className="flex-1 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={!newItemInput.trim() || isSaving}
                  className={`px-3 py-1.5 rounded-md border text-xs font-semibold text-white disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    isInstruments
                      ? 'bg-blue-600 hover:bg-blue-500 border-blue-500'
                      : isVocalRoles
                        ? 'bg-purple-600 hover:bg-purple-500 border-purple-500'
                        : isVoiceTypes
                          ? 'bg-indigo-600 hover:bg-indigo-500 border-indigo-500'
                          : 'bg-cyan-600 hover:bg-cyan-500 border-cyan-500'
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
                      : isVoiceTypes
                        ? 'Types de voix disponibles'
                        : regieScope === 'group'
                          ? `Rôles Régie pour « ${currentGroup?.name || 'Bibliothèque'} »`
                          : 'Rôles Régie par défaut'}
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
                      : isVoiceTypes
                        ? 'Aucun type de voix par défaut configuré.'
                        : 'Aucun rôle Régie configuré.'}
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
                              className="p-1.5 rounded-md bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white cursor-pointer disabled:opacity-50"
                              aria-label="Valider le renommage"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSkillKey(null)}
                              className="p-1.5 rounded-md bg-[#EDF1F5] dark:bg-[#1C1C22] border border-slate-200 dark:border-[#2E2E36] text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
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
                                className="p-1.5 rounded-md bg-[#F4F6F9] dark:bg-[#1A1A20] border border-slate-200 dark:border-[#2A2A32] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-[#3A3A44] cursor-pointer transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteItem(item)}
                                title="Supprimer"
                                aria-label={`Supprimer ${item.name}`}
                                className="p-1.5 rounded-md bg-[#F4F6F9] dark:bg-[#1A1A20] border border-slate-200 dark:border-[#2A2A32] text-slate-500 dark:text-gray-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-500/40 cursor-pointer transition-colors"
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
                  disabled={isSaving || (isGroupRegieResetMode && !canResetGroupRegie)}
                  onClick={() => setIsConfirmingReset(true)}
                  className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#1C1C22] border border-slate-300 dark:border-[#303038] text-xs font-medium text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#24242C] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isGroupRegieResetMode ? 'Revenir au standard' : 'Valeurs standard'}</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleResetDefaults()}
                    className="px-2.5 py-1.5 rounded-md bg-rose-600 hover:bg-rose-500 border border-rose-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Confirmer
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsConfirmingReset(false)}
                    className="px-2.5 py-1.5 rounded-md bg-white dark:bg-[#1C1C22] border border-slate-300 dark:border-[#303038] text-xs font-medium text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#24242C] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Annuler
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-md bg-white dark:bg-[#1C1C22] border border-slate-300 dark:border-[#333] text-xs font-medium text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#24242C] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Fermer
                </button>
                <button
                  type="button"
                  disabled={isSaving || !mutationSummary.hasChanges}
                  onClick={() => void handleSaveAll()}
                  className="px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 border border-blue-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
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
