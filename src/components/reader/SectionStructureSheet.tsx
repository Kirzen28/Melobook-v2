import React, { useEffect, useState } from 'react';
import {
  Copy,
  CornerDownLeft,
  Eye,
  EyeOff,
  ListTree,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { SectionColors } from '../../types';
import { getSectionColor } from '../../utils/displayDefaults';
import type { SectionJumpItem } from '../../utils/sectionJumpUtils';
import { ResponsivePopoverSheet } from '../ResponsivePopoverSheet';

export interface SectionStructureSheetProps {
  items: SectionJumpItem[];
  targetIndex: number | null;
  sectionColors: SectionColors;
  isSetlistMode: boolean;
  setlistName?: string;
  hasStructureOverride: boolean;
  canResetStructure: boolean;
  onSelectTarget: (index: number | null) => void;
  onRecall: (index: number, placement: 'after' | 'end') => void;
  onDuplicate: (index: number) => void;
  onToggleHide: (index: number) => void;
  onDelete: (index: number) => void;
  onRevealAll: () => void;
  onResetStructure: () => void;
  onClose: () => void;
}

export const SectionStructureSheet: React.FC<SectionStructureSheetProps> = ({
  items,
  targetIndex,
  sectionColors,
  isSetlistMode,
  setlistName,
  hasStructureOverride,
  canResetStructure,
  onSelectTarget,
  onRecall,
  onDuplicate,
  onToggleHide,
  onDelete,
  onRevealAll,
  onResetStructure,
  onClose,
}) => {
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null);

  useEffect(() => {
    setConfirmDeleteIdx(null);
  }, [targetIndex]);

  const targetItem =
    targetIndex !== null ? items.find((it) => it.index === targetIndex) ?? null : null;
  const hiddenCount = items.filter((it) => it.hidden).length;

  const handleDeleteClick = (idx: number) => {
    if (!isSetlistMode && confirmDeleteIdx !== idx) {
      setConfirmDeleteIdx(idx);
      return;
    }
    setConfirmDeleteIdx(null);
    onDelete(idx);
  };

  return (
    <ResponsivePopoverSheet
      onClose={onClose}
      ariaLabel="Actions de structure des sections"
      desktopClassName="no-print fixed top-24 right-4 z-50 w-[360px] max-w-[calc(100vw-24px)] max-h-[80vh] flex flex-col overflow-hidden bg-white dark:bg-[#141418] border border-slate-300 dark:border-[#2C2C36] rounded-2xl shadow-2xl p-3.5 text-xs"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-200 dark:border-[#262630] shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <ListTree className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {targetItem ? `${targetItem.shortLabel} · ${targetItem.fullTitle}` : 'Structure du chant'}
            </h3>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-gray-400 mt-0.5 truncate">
            {isSetlistMode
              ? `Setlist uniquement${setlistName ? ` · ${setlistName}` : ''}`
              : 'Modification directe du chant original'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le panneau de structure"
          className="w-9 h-9 sm:w-7 sm:h-7 rounded-xl sm:rounded-lg bg-slate-100 dark:bg-[#1E1E26] hover:bg-slate-200 dark:hover:bg-[#2A2A34] border border-slate-300/80 dark:border-[#32323E] text-slate-700 dark:text-gray-300 flex items-center justify-center shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer"
        >
          <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
        </button>
      </div>

      {/* Targeted single-section quick actions */}
      {targetItem && (
        <div className="space-y-1.5 pb-3 mb-2.5 border-b border-slate-200 dark:border-[#262630] shrink-0">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onRecall(targetItem.index, 'after')}
              className="min-h-[44px] sm:min-h-[36px] px-2.5 py-2 rounded-xl sm:rounded-lg border border-blue-500/35 bg-blue-50 dark:bg-blue-950/35 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-800 dark:text-blue-200 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer"
            >
              <CornerDownLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Rappel après</span>
            </button>
            <button
              type="button"
              onClick={() => onRecall(targetItem.index, 'end')}
              className="min-h-[44px] sm:min-h-[36px] px-2.5 py-2 rounded-xl sm:rounded-lg border border-blue-500/30 bg-white dark:bg-[#1A1A22] hover:bg-blue-50 dark:hover:bg-blue-950/35 text-blue-700 dark:text-blue-300 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer"
            >
              <CornerDownLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Rappel à la fin</span>
            </button>
            <button
              type="button"
              onClick={() => onDuplicate(targetItem.index)}
              className="min-h-[44px] sm:min-h-[36px] px-2.5 py-2 rounded-xl sm:rounded-lg border border-slate-300 dark:border-[#32323E] bg-slate-50 dark:bg-[#1B1B22] hover:bg-slate-100 dark:hover:bg-[#252530] text-slate-800 dark:text-gray-200 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Dupliquer</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleHide(targetItem.index)}
              className={`min-h-[44px] sm:min-h-[36px] px-2.5 py-2 rounded-xl sm:rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 transition-all cursor-pointer ${
                targetItem.hidden
                  ? 'border-emerald-500/45 bg-emerald-50 dark:bg-emerald-950/35 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                  : 'border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/45 text-amber-800 dark:text-amber-200'
              }`}
            >
              {targetItem.hidden ? (
                <>
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Réafficher</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Masquer</span>
                </>
              )}
            </button>
          </div>
          <button
            type="button"
            onClick={() => handleDeleteClick(targetItem.index)}
            className={`w-full min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-xl sm:rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 transition-all cursor-pointer ${
              confirmDeleteIdx === targetItem.index
                ? 'border-rose-500 bg-rose-600 hover:bg-rose-500 text-white'
                : 'border-rose-500/35 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/45 text-rose-700 dark:text-rose-300'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              {confirmDeleteIdx === targetItem.index
                ? 'Confirmer la suppression du chant'
                : isSetlistMode
                ? 'Retirer de la setlist'
                : 'Supprimer la section'}
            </span>
          </button>
        </div>
      )}

      {/* Full ordered structure list */}
      <div className="flex items-center justify-between gap-2 mb-1.5 shrink-0">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-gray-400">
          Ordre actuel ({items.length})
        </span>
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={onRevealAll}
            className="h-7 px-2 rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 transition-all"
          >
            <Eye className="w-3 h-3 shrink-0" />
            <span>Tout réafficher ({hiddenCount})</span>
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-1.5 pr-0.5">
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#32323E] bg-slate-50 dark:bg-[#191920] px-3 py-5 text-center text-xs text-slate-600 dark:text-gray-400">
            Toutes les sections ont été retirées de cette setlist.
          </div>
        ) : (
          items.map((item) => {
            const secColor = getSectionColor(item.type, sectionColors);
            const isSelected = targetItem?.index === item.index;
            const kindHint = item.hidden
              ? 'Masquée'
              : item.isDuplicate
              ? 'Copie'
              : item.isRecall
              ? 'Rappel'
              : '';
            return (
              <div
                key={item.entryId || `${item.index}-${item.shortLabel}`}
                className={`flex items-center gap-1.5 p-1.5 rounded-xl border transition-colors ${
                  isSelected
                    ? 'border-blue-500/60 bg-blue-50/70 dark:bg-blue-950/30'
                    : item.hidden
                    ? 'border-dashed border-slate-300 dark:border-[#30303A] bg-slate-100/70 dark:bg-[#17171D]/70 opacity-80'
                    : 'border-slate-200 dark:border-[#282832] bg-slate-50 dark:bg-[#191920]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTarget(isSelected ? null : item.index)}
                  className="flex-1 min-w-0 min-h-[38px] sm:min-h-[32px] px-2 py-1 rounded-lg bg-white/80 dark:bg-[#1F1F27] hover:bg-slate-100 dark:hover:bg-[#272732] border border-slate-200/80 dark:border-[#2D2D38] flex items-center gap-2 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-colors"
                >
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: secColor }}
                  />
                  <span
                    className={`min-w-0 flex-1 truncate font-semibold ${
                      item.hidden
                        ? 'line-through text-slate-500 dark:text-gray-500'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {item.shortLabel} · {item.fullTitle}
                  </span>
                  {kindHint && (
                    <span className="text-[10px] font-medium text-slate-500 dark:text-gray-400 shrink-0">
                      {kindHint}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onRecall(item.index, 'end')}
                  title={`Rappeler ${item.fullTitle} à la fin`}
                  aria-label={`Rappeler ${item.fullTitle} à la fin`}
                  className="w-9 h-9 sm:w-7 sm:h-7 rounded-lg border border-blue-500/30 bg-blue-50 dark:bg-blue-950/35 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer"
                >
                  <CornerDownLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleHide(item.index)}
                  title={item.hidden ? `Réafficher ${item.fullTitle}` : `Masquer ${item.fullTitle}`}
                  aria-label={item.hidden ? `Réafficher ${item.fullTitle}` : `Masquer ${item.fullTitle}`}
                  className={`w-9 h-9 sm:w-7 sm:h-7 rounded-lg border flex items-center justify-center shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 transition-all cursor-pointer ${
                    item.hidden
                      ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-300 dark:border-[#32323E] bg-white dark:bg-[#1E1E26] hover:bg-amber-50 dark:hover:bg-amber-950/30 text-slate-700 dark:text-gray-300 hover:text-amber-700 dark:hover:text-amber-300'
                  }`}
                >
                  {item.hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteClick(item.index)}
                  title={
                    confirmDeleteIdx === item.index
                      ? 'Cliquer encore pour confirmer la suppression'
                      : isSetlistMode
                      ? `Retirer ${item.fullTitle} de la setlist`
                      : `Supprimer ${item.fullTitle}`
                  }
                  aria-label={isSetlistMode ? `Retirer ${item.fullTitle}` : `Supprimer ${item.fullTitle}`}
                  className={`w-9 h-9 sm:w-7 sm:h-7 rounded-lg border flex items-center justify-center shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 transition-all cursor-pointer ${
                    confirmDeleteIdx === item.index
                      ? 'border-rose-500 bg-rose-600 text-white'
                      : 'border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100 dark:hover:bg-rose-900/45 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Footer reset for Setlist overrides */}
      {isSetlistMode && canResetStructure && hasStructureOverride && (
        <div className="pt-2.5 mt-2.5 border-t border-slate-200 dark:border-[#262630] shrink-0">
          <button
            type="button"
            onClick={onResetStructure}
            className="w-full min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-xl sm:rounded-lg border border-slate-300 dark:border-[#32323E] bg-slate-100 dark:bg-[#1E1E26] hover:bg-slate-200 dark:hover:bg-[#282834] text-slate-800 dark:text-gray-200 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Réinitialiser la structure d'origine</span>
          </button>
        </div>
      )}
    </ResponsivePopoverSheet>
  );
};
