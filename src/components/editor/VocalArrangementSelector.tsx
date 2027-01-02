import React, { useState, useRef, useEffect } from 'react';
import { Plus, X, Check, ChevronDown, Trash2 } from 'lucide-react';
import { getVocalBadgeStyle } from '../../utils/chordUtils';
import { safeStorageGet, safeStorageSet } from '../../utils/safeStorage';

export const SATB_VOICE_TYPES = [
  { key: 'Soprano', label: 'Soprano', shortLabel: 'Soprano', desc: 'Voix aiguë (femmes)', badge: 'S' },
  { key: 'Alto', label: 'Alto', shortLabel: 'Alto', desc: 'Voix grave (femmes)', badge: 'A' },
  { key: 'Ténor', label: 'Ténor', shortLabel: 'Ténor', desc: 'Voix aiguë (hommes)', badge: 'T' },
  { key: 'Basse', label: 'Basse', shortLabel: 'Basse', desc: 'Voix grave (hommes)', badge: 'B' },
];

export const OTHER_VOCAL_ARRANGEMENTS = [
  { key: 'Lead', label: 'Lead / Solo' },
  { key: 'Unisson', label: 'Unisson' },
  { key: 'Chœur', label: 'Chœur / Tous' },
  { key: 'Harmonie', label: 'Harmonie' },
  { key: 'Duo', label: 'Duo' },
  { key: '2 Voix', label: '2 Voix' },
  { key: '3 Voix', label: '3 Voix' },
  { key: 'Femmes', label: 'Femmes' },
  { key: 'Hommes', label: 'Hommes' },
  { key: 'A cappella', label: 'A cappella' },
];

export const CUSTOM_VOCALS_STORAGE_KEY = 'melobook_custom_vocal_arrangements';
const CUSTOM_VOCALS_EVENT = 'melobook_custom_vocal_arrangements_updated';

export const getSavedCustomVocals = (): string[] => {
  try {
    const raw = safeStorageGet(CUSTOM_VOCALS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveCustomVocalChoice = (vocal: string): string[] => {
  const trimmed = vocal.trim();
  if (!trimmed) return getSavedCustomVocals();

  const isSATB = SATB_VOICE_TYPES.some(s => s.key.toLowerCase() === trimmed.toLowerCase());
  const isOther = OTHER_VOCAL_ARRANGEMENTS.some(o => o.key.toLowerCase() === trimmed.toLowerCase());

  const current = getSavedCustomVocals();
  const exists = current.some(c => c.toLowerCase() === trimmed.toLowerCase());

  if (!isSATB && !isOther && !exists) {
    const updated = [...current, trimmed];
    try {
      safeStorageSet(CUSTOM_VOCALS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent(CUSTOM_VOCALS_EVENT, { detail: updated }));
      return updated;
    } catch (e) {
      console.error('Failed to save custom vocal choice:', e);
      return current;
    }
  }
  return current;
};

export const deleteCustomVocalChoice = (vocal: string): string[] => {
  const current = getSavedCustomVocals();
  const updated = current.filter(c => c.toLowerCase() !== vocal.toLowerCase().trim());
  try {
    safeStorageSet(CUSTOM_VOCALS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent(CUSTOM_VOCALS_EVENT, { detail: updated }));
    return updated;
  } catch (e) {
    console.error('Failed to delete custom vocal choice:', e);
    return current;
  }
};

interface VocalArrangementSelectorProps {
  vocals: string[];
  onChange: (newVocals: string[]) => void;
  canEdit?: boolean;
  className?: string;
  discreet?: boolean;
}

export const VocalArrangementSelector: React.FC<VocalArrangementSelectorProps> = ({
  vocals = [],
  onChange,
  canEdit = true,
  className = '',
  discreet = true,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [customVocals, setCustomVocals] = useState<string[]>(() => getSavedCustomVocals());
  const [storageError, setStorageError] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Synchroniser la liste des choix personnalisés
  useEffect(() => {
    const handleUpdate = () => {
      setCustomVocals(getSavedCustomVocals());
    };
    window.addEventListener(CUSTOM_VOCALS_EVENT, handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener(CUSTOM_VOCALS_EVENT, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  // Close on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        popoverRef.current && 
        !popoverRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !e.defaultPrevented) {
        e.preventDefault();
        setIsOpen(false);
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen]);

  const toggleVoice = (voiceKey: string) => {
    if (!canEdit) return;
    const exists = vocals.some(v => v.toLowerCase().trim() === voiceKey.toLowerCase().trim());
    if (exists) {
      onChange(vocals.filter(v => v.toLowerCase().trim() !== voiceKey.toLowerCase().trim()));
    } else {
      onChange([...vocals, voiceKey]);
    }
  };

  const handleRemoveVocal = (vocToRemove: string) => {
    if (!canEdit) return;
    onChange(vocals.filter(v => v !== vocToRemove));
  };

  const handleAddCustom = () => {
    const trimmed = customInput.trim();
    if (!trimmed || !canEdit) return;

    // Enregistrement permanent dans la liste des choix
    const before = getSavedCustomVocals();
    const after = saveCustomVocalChoice(trimmed);
    const isPreset =
      SATB_VOICE_TYPES.some(s => s.key.toLowerCase() === trimmed.toLowerCase()) ||
      OTHER_VOCAL_ARRANGEMENTS.some(o => o.key.toLowerCase() === trimmed.toLowerCase()) ||
      before.some(c => c.toLowerCase() === trimmed.toLowerCase());
    if (!isPreset && !after.some(c => c.toLowerCase() === trimmed.toLowerCase())) {
      setStorageError("Impossible d'enregistrer cette voix sur cet appareil (stockage saturé ou bloqué).");
    } else {
      setStorageError(null);
    }
    setCustomVocals(after);

    // Sélection pour la section actuelle
    if (!vocals.some(v => v.toLowerCase() === trimmed.toLowerCase())) {
      onChange([...vocals, trimmed]);
    }
    setCustomInput('');
  };

  const handleClearAll = () => {
    if (!canEdit) return;
    onChange([]);
    setIsOpen(false);
  };

  const hasVocals = vocals && vocals.length > 0;

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      {/* Current Badges or Empty Trigger */}
      {hasVocals ? (
        <div className="inline-flex items-center gap-1 flex-wrap">
          {vocals.map((voc, vIdx) => {
            const vStyle = getVocalBadgeStyle(voc);
            return (
              <span
                key={vIdx}
                onClick={() => canEdit && setIsOpen(!isOpen)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${vStyle.bg} ${vStyle.border} ${vStyle.text} shadow-2xs select-none transition-all ${
                  canEdit ? 'cursor-pointer hover:scale-105 active:scale-95' : ''
                }`}
                title={canEdit ? `Arrangement des voix : ${voc} (Cliquer pour modifier)` : `Voix : ${voc}`}
              >
                <span>{voc}</span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveVocal(voc);
                    }}
                    className="ml-0.5 -mr-0.5 p-0.5 rounded-full hover:bg-black/30 text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    title={`Retirer ${voc}`}
                    aria-label={`Retirer ${voc}`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </span>
            );
          })}

          {canEdit && (
            <button
              ref={buttonRef}
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              className="w-8 h-8 sm:w-6 sm:h-6 rounded-lg sm:rounded-md bg-white dark:bg-[#18181C] text-slate-700 dark:text-gray-300 hover:text-purple-800 dark:hover:text-purple-300 hover:bg-purple-50 dark:hover:bg-[#1F1F24] border border-slate-300 dark:border-[#2E2E38] hover:border-purple-400 dark:hover:border-purple-500/50 inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 transition-colors cursor-pointer"
              title="Modifier les voix pour cette section"
              aria-label="Modifier les voix"
            >
              <Plus className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
            </button>
          )}
        </div>
      ) : canEdit ? (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-all cursor-pointer border ${
            isOpen
              ? 'bg-purple-600/20 text-purple-700 dark:text-purple-300 border-purple-500/40 shadow-xs'
              : 'bg-slate-50 dark:bg-[#18181C] hover:bg-slate-200/70 dark:hover:bg-[#202026] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200 border-slate-300 dark:border-[#2E2E34] hover:border-purple-500/30'
          }`}
          title="Ajouter un arrangement des voix (Soprano, Alto, Ténor, Basse...)"
        >
          <span className="text-[10px] sm:text-[11px]">Voix</span>
          <Plus className="w-2.5 h-2.5 text-slate-600 dark:text-gray-400" />
        </button>
      ) : null}

      {/* Popover Dropdown Picker */}
      {isOpen && canEdit && (
        <div
          ref={popoverRef}
          className="absolute right-0 top-full mt-1.5 z-[100] w-72 max-w-[calc(100vw-2rem)] bg-slate-50 dark:bg-[#141417] border border-slate-300 dark:border-[#2E2E36] rounded-xl shadow-2xl p-3 backdrop-blur-md animate-in fade-in zoom-in-95 duration-100 box-border text-xs"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-300 dark:border-[#26262E]">
            <span className="font-bold text-slate-800 dark:text-gray-200 text-xs truncate">
              Arrangement des voix
            </span>
            <div className="flex items-center gap-1">
              {hasVocals && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 hover:bg-rose-500/15 border border-rose-500/30 transition-colors cursor-pointer"
                  title="Retirer toutes les voix pour cette section"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                  <span>Tout retirer</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 rounded text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#202026] transition-colors cursor-pointer"
                title="Fermer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* SATB Grid */}
          <div className="mb-2.5">
            <div className="text-[10px] font-semibold text-slate-600 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
              <span>Pupitres (SATB)</span>
              <span className="text-[9px] text-gray-500">Multisélection</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SATB_VOICE_TYPES.map((v) => {
                const isSelected = vocals.some(
                  voc => voc.toLowerCase().trim() === v.key.toLowerCase().trim()
                );
                const vStyle = getVocalBadgeStyle(v.key);
                return (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => toggleVoice(v.key)}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? `${vStyle.bg} ${vStyle.border} ${vStyle.text} ring-1 ring-white/10 shadow-xs`
                        : 'bg-[#EDF1F5] dark:bg-[#1A1A1E] border-slate-300 dark:border-[#2A2A30] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200 hover:border-slate-400 dark:hover:border-[#383840]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        isSelected ? 'bg-white/20 text-slate-900 dark:text-white' : 'bg-[#EDF1F5] dark:bg-[#24242A] text-slate-600 dark:text-gray-400'
                      }`}>
                        {v.badge}
                      </span>
                      <span className="truncate">{v.label}</span>
                    </div>
                    {isSelected && <Check className="w-3 h-3 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Common Vocal Presets */}
          <div className="mb-2.5">
            <div className="text-[10px] font-semibold text-slate-600 dark:text-gray-400 uppercase tracking-wider mb-1.5">
              Arrangements courants
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {OTHER_VOCAL_ARRANGEMENTS.map((v) => {
                const isSelected = vocals.some(
                  voc => voc.toLowerCase().trim() === v.key.toLowerCase().trim()
                );
                const vStyle = getVocalBadgeStyle(v.key);
                return (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => toggleVoice(v.key)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition-all cursor-pointer ${
                      isSelected
                        ? `${vStyle.bg} ${vStyle.border} ${vStyle.text} font-semibold shadow-xs`
                        : 'bg-[#EDF1F5] dark:bg-[#1A1A1E] border-slate-300 dark:border-[#2A2A30] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200 hover:border-slate-400 dark:hover:border-[#383840]'
                    }`}
                  >
                    {isSelected ? '✓ ' : ''}{v.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom saved choices (enregistrées dans la liste des choix) */}
          {customVocals.length > 0 && (
            <div className="mb-2.5">
              <div className="text-[10px] font-semibold text-slate-600 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                <span>Voix enregistrées</span>
                <span className="text-[9px] text-purple-600 dark:text-purple-400 font-mono font-bold">
                  {customVocals.length} enregistrée{customVocals.length > 1 ? 's' : ''}
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {customVocals.map((v) => {
                  const isSelected = vocals.some(
                    voc => voc.toLowerCase().trim() === v.toLowerCase().trim()
                  );
                  const vStyle = getVocalBadgeStyle(v);
                  return (
                    <div
                      key={v}
                      className={`inline-flex items-center rounded-full border transition-all ${
                        isSelected
                          ? `${vStyle.border} shadow-xs`
                          : 'border-slate-300 dark:border-[#2A2A30] hover:border-slate-400 dark:hover:border-[#383840]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleVoice(v)}
                        className={`pl-2.5 pr-1.5 py-0.5 rounded-l-full text-[10px] font-medium transition-all cursor-pointer ${
                          isSelected
                            ? `${vStyle.bg} ${vStyle.text} font-semibold`
                            : 'bg-[#EDF1F5] dark:bg-[#1A1A1E] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#25252D]'
                        }`}
                        title={`Cliquer pour sélectionner / désélectionner « ${v} »`}
                      >
                        {isSelected ? '✓ ' : ''}{v}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const after = deleteCustomVocalChoice(v);
                          if (after.some(c => c.toLowerCase() === v.toLowerCase())) {
                            setStorageError("Impossible de supprimer cette voix enregistrée sur cet appareil.");
                          } else {
                            setStorageError(null);
                          }
                          setCustomVocals(after);
                        }}
                        className="pl-1 pr-2 py-0.5 rounded-r-full bg-[#EDF1F5] dark:bg-[#1A1A1E] hover:bg-rose-500/20 text-gray-500 hover:text-rose-800 dark:hover:text-rose-400 text-[10px] transition-colors cursor-pointer"
                        title={`Supprimer « ${v} » de la liste des choix enregistrés`}
                        aria-label={`Supprimer ${v} de la liste`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom voice input */}
          <div className="pt-2 border-t border-slate-300 dark:border-[#26262E] mb-2">
            <div className="text-[10px] font-semibold text-slate-600 dark:text-gray-400 mb-1 flex items-center justify-between">
              <span>Ajouter une nouvelle voix</span>
              <span className="text-[9px] text-gray-500">Enregistrée dans la liste</span>
            </div>
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustom();
                  }
                }}
                placeholder="Ex: Lead 2, Baryton, Harmonie..."
                className="flex-1 bg-[#EDF1F5] dark:bg-[#1A1A1E] border border-slate-300 dark:border-[#2E2E36] rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-purple-500/60 transition-colors"
              />
              <button
                type="button"
                onClick={handleAddCustom}
                disabled={!customInput.trim()}
                className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-30 text-white font-semibold text-xs transition-all cursor-pointer shrink-0 flex items-center gap-1 active:scale-95"
                title="Ajouter et enregistrer dans la liste des choix"
              >
                <Plus className="w-3 h-3" />
                <span>Ajouter</span>
              </button>
            </div>
            {storageError && (
              <p className="mt-1.5 text-[10px] font-medium text-rose-600 dark:text-rose-400" role="alert">
                {storageError}
              </p>
            )}
          </div>

          {/* Footer action buttons */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-300 dark:border-[#26262E]">
            {hasVocals ? (
              <button
                type="button"
                onClick={handleClearAll}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:text-rose-800 dark:hover:text-rose-200 text-xs font-semibold transition-colors cursor-pointer"
                title="Retirer toutes les voix pour cette section"
              >
                <Trash2 className="w-3 h-3" />
                <span>Retirer toutes les voix</span>
              </button>
            ) : <div />}

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-2.5 py-1 rounded-md bg-[#EDF1F5] dark:bg-[#24242C] hover:bg-slate-200 dark:hover:bg-[#2C2C34] text-slate-800 dark:text-gray-200 text-[11px] font-semibold transition-colors cursor-pointer"
            >
              Terminé
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
