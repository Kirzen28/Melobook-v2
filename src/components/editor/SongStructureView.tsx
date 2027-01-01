import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  GripVertical,
  Link2,
  Minus,
  MoreHorizontal,
  Plus,
  Repeat,
  Trash2,
  Unlink2,
  X,
} from 'lucide-react';
import {
  SECTION_TYPES_CONFIG,
  STANDARD_SECTION_TYPES,
  VisualSection,
  getSectionPreviewLine,
} from '../../utils/visualEditorUtils';
import { getSectionColor } from '../../utils/displayDefaults';
import { useApp } from '../../context/AppContext';
import { VocalArrangementSelector } from './VocalArrangementSelector';

interface SongStructureViewProps {
  sections: VisualSection[];
  draggedIndex: number | null;
  dropTargetIndex: number | null;
  onDragStart: (index: number) => void;
  onDragOver: (e: React.DragEvent, index: number) => void;
  onDrop: (index: number) => void;
  onDragEnd: () => void;
  onMoveSection: (fromIndex: number, toIndex: number) => void;
  onUpdateSection: (updated: VisualSection) => void;
  onDuplicateSection: (sectionId: string) => void;
  onDuplicateExistingAt: (sourceSectionId: string, afterIndex?: number) => void;
  onLinkSection: (sectionId: string) => void;
  onLinkExistingAt: (sourceSectionId: string, afterIndex?: number) => void;
  onUnlinkSection: (sectionId: string) => void;
  onAddNewSection: (
    type: VisualSection['type'],
    customTitle?: string,
    afterIndex?: number,
    blockKind?: VisualSection['blockKind']
  ) => void;
  onDeleteSection: (sectionId: string) => void;
  onEditSection: (sectionId: string) => void;
}

export const SongStructureView: React.FC<SongStructureViewProps> = ({
  sections,
  draggedIndex,
  dropTargetIndex,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onMoveSection,
  onUpdateSection,
  onDuplicateSection,
  onDuplicateExistingAt,
  onLinkSection,
  onLinkExistingAt,
  onUnlinkSection,
  onAddNewSection,
  onDeleteSection,
  onEditSection,
}) => {
  const { displaySettings, canManageSongs } = useApp();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [activeInsertAfterIndex, setActiveInsertAfterIndex] = useState<number | null>(null);
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);
  const insertPopoverRef = useRef<HTMLDivElement>(null);
  const actionMenuRef = useRef<HTMLDivElement>(null);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (activeInsertAfterIndex === null && openActionMenuId === null) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (activeInsertAfterIndex !== null && insertPopoverRef.current && !insertPopoverRef.current.contains(target)) {
        setActiveInsertAfterIndex(null);
      }
      if (openActionMenuId !== null && actionMenuRef.current && !actionMenuRef.current.contains(target)) {
        setOpenActionMenuId(null);
        setConfirmDeleteId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveInsertAfterIndex(null);
        setOpenActionMenuId(null);
        setConfirmDeleteId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [activeInsertAfterIndex, openActionMenuId]);

  const handleDeleteRequest = (e: React.MouseEvent, secId: string, closeMenuOnConfirm = false) => {
    e.stopPropagation();
    if (confirmDeleteId === secId) {
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
      setConfirmDeleteId(null);
      if (closeMenuOnConfirm) setOpenActionMenuId(null);
      onDeleteSection(secId);
      return;
    }
    setConfirmDeleteId(secId);
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    deleteTimerRef.current = setTimeout(() => setConfirmDeleteId(null), 3500);
  };

  const handleRepeatDelta = (sec: VisualSection, delta: number) => {
    const current = sec.repeat || 1;
    const nextRepeat = Math.max(1, Math.min(20, current + delta));
    if (nextRepeat === current) return;
    onUpdateSection({
      ...sec,
      repeat: nextRepeat,
    });
  };

  const linkGroupMembers = new Map<string, string[]>();
  sections.forEach((s) => {
    if (s.linkGroupId) {
      const list = linkGroupMembers.get(s.linkGroupId) || [];
      list.push(s.id);
      linkGroupMembers.set(s.linkGroupId, list);
    }
  });

  return (
    <div className="space-y-2">
      {sections.map((sec, idx) => {
        const secColor = getSectionColor(sec.type, displaySettings?.sectionColors || {});
        const preview = getSectionPreviewLine(sec);
        const isDragging = draggedIndex === idx;
        const isDropTarget = dropTargetIndex === idx && draggedIndex !== null && draggedIndex !== idx;
        const isConfirmingDelete = confirmDeleteId === sec.id;
        const isInsertOpen = activeInsertAfterIndex === idx;
        const isActionMenuOpen = openActionMenuId === sec.id;
        const repeatCount = sec.repeat || 1;
        const displayTitle = sec.title?.trim() || SECTION_TYPES_CONFIG[sec.type]?.label || sec.type || 'Section';
        const linkedPeers = sec.linkGroupId ? (linkGroupMembers.get(sec.linkGroupId) || []) : [];
        const isLinked = linkedPeers.length > 1;
        const linkPos = isLinked ? linkedPeers.indexOf(sec.id) + 1 : 0;
        const isLinkedSource = isLinked && linkPos === 1;
        const isLinkedOccurrence = isLinked && linkPos > 1;

        return (
          <React.Fragment key={sec.id}>
            <div
              draggable
              onDragStart={() => onDragStart(idx)}
              onDragOver={(e) => onDragOver(e, idx)}
              onDrop={() => onDrop(idx)}
              onDragEnd={onDragEnd}
              style={{
                zIndex: isActionMenuOpen ? sections.length + 60 : sections.length - idx,
                borderColor: isDropTarget
                  ? '#3b82f6'
                  : sec.hidden
                    ? undefined
                    : isLinkedOccurrence
                      ? `${secColor}99`
                      : `${secColor}48`,
                borderLeftColor: secColor,
                backgroundColor: sec.hidden ? undefined : `${secColor}10`,
                borderStyle: isDragging || sec.hidden
                  ? 'dashed'
                  : isLinkedOccurrence
                    ? 'dashed dashed dashed solid'
                    : undefined,
              }}
              title={
                isLinkedOccurrence
                  ? "Rappel d'une autre section : toute modification ici met à jour l'originale et ses autres rappels"
                  : undefined
              }
              className={`group relative focus-within:z-[60] flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 px-3 py-2.5 rounded-xl border border-l-[5px] transition-all duration-150 ${
                sec.hidden
                  ? 'bg-slate-100/80 dark:bg-[#141418]/80 border-slate-300 dark:border-white/15 opacity-75'
                  : ''
              } ${
                isDragging
                  ? 'opacity-40 scale-[0.99] border-dashed'
                  : isDropTarget
                    ? 'ring-2 ring-blue-500/60 shadow-md translate-y-[1px]'
                    : 'hover:shadow-sm'
              }`}
            >
              {/* Top Row on Mobile / Left Cluster on Desktop */}
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {/* Drag Handle */}
                <div
                  className="cursor-grab active:cursor-grabbing p-1.5 sm:p-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
                  title="Glisser-déposer pour déplacer cette section"
                >
                  <GripVertical className="w-4 h-4" />
                </div>

                {/* Position index */}
                <span className="text-[11px] font-mono font-bold tabular-nums text-slate-500 dark:text-gray-400 w-5 text-center shrink-0">
                  {String(idx + 1).padStart(2, '0')}
                </span>

                {/* Clickable Title + Preview (jumps to edit this section) */}
                <button
                  type="button"
                  onClick={() => onEditSection(sec.id)}
                  className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2.5 text-left cursor-pointer group/title"
                  title="Ouvrir cette section en édition"
                >
                  <span className="inline-flex items-center gap-1.5 shrink-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: secColor }}
                      aria-hidden="true"
                    />
                    <span
                      style={{ color: sec.hidden ? undefined : secColor }}
                      className={`text-xs font-bold uppercase tracking-wider whitespace-nowrap group-hover/title:underline truncate max-w-[190px] sm:max-w-none ${
                        sec.hidden ? 'text-slate-500 dark:text-gray-400 line-through' : ''
                      }`}
                    >
                      {displayTitle}
                    </span>
                    {sec.hidden && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-slate-300 dark:border-white/15 bg-white/80 dark:bg-[#1C1C22] text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-gray-400 shrink-0">
                        <EyeOff className="w-2.5 h-2.5" />
                        <span>Masquée</span>
                      </span>
                    )}
                    {isLinked && (
                      <span
                        style={{
                          color: secColor,
                          borderColor: isLinkedOccurrence ? `${secColor}99` : `${secColor}55`,
                          backgroundColor: `${secColor}14`,
                          borderStyle: isLinkedOccurrence ? 'dashed' : 'solid',
                        }}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-mono font-bold tabular-nums shrink-0 select-none"
                        title={
                          isLinkedSource
                            ? 'Section originale : porte la définition ChordPro et synchronise ses rappels'
                            : "Rappel d'une autre section : toute modification ici met à jour l'originale et ses autres rappels"
                        }
                      >
                        <Link2 className="w-2.5 h-2.5" />
                        <span>{isLinkedSource ? 'Originale' : 'Rappel'} {linkPos}/{linkedPeers.length}</span>
                      </span>
                    )}
                  </span>

                  <span className="text-[11px] sm:text-xs text-slate-600 dark:text-gray-400 truncate min-w-0">
                    {preview}
                  </span>
                </button>

                {/* Mobile 3-Dot Overflow Menu Trigger */}
                <div
                  className="relative sm:hidden shrink-0"
                  ref={isActionMenuOpen ? actionMenuRef : undefined}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveInsertAfterIndex(null);
                      setConfirmDeleteId(null);
                      setOpenActionMenuId(isActionMenuOpen ? null : sec.id);
                    }}
                    aria-haspopup="menu"
                    aria-expanded={isActionMenuOpen}
                    aria-label="Actions de section"
                    className={`min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                      isActionMenuOpen
                        ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                        : 'bg-white/85 dark:bg-[#18181C] border-slate-200 dark:border-white/10 text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#23232B]'
                    }`}
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>

                  {isActionMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-1.5 z-[80] w-52 rounded-xl border border-slate-200 dark:border-[#2E2E36] bg-white dark:bg-[#141418] shadow-2xl p-1.5 space-y-0.5 animate-in fade-in zoom-in-95 duration-100"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        disabled={idx === 0}
                        onClick={() => {
                          onMoveSection(idx, idx - 1);
                          setOpenActionMenuId(null);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-white/[0.07] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer text-left"
                      >
                        <ArrowUp className="w-3.5 h-3.5 shrink-0" />
                        <span>Monter d'un cran</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        disabled={idx === sections.length - 1}
                        onClick={() => {
                          onMoveSection(idx, idx + 1);
                          setOpenActionMenuId(null);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-white/[0.07] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer text-left"
                      >
                        <ArrowDown className="w-3.5 h-3.5 shrink-0" />
                        <span>Descendre d'un cran</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onLinkSection(sec.id);
                          setOpenActionMenuId(null);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-500/10 cursor-pointer text-left"
                      >
                        <Link2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Rappeler en dessous (synchro)</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onDuplicateSection(sec.id);
                          setOpenActionMenuId(null);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-white/[0.07] cursor-pointer text-left"
                      >
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                        <span>Dupliquer en dessous (libre)</span>
                      </button>

                      {isLinked && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onUnlinkSection(sec.id);
                            setOpenActionMenuId(null);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 cursor-pointer text-left"
                        >
                          <Unlink2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Détacher du rappel</span>
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onUpdateSection({ ...sec, hidden: sec.hidden ? undefined : true });
                          setOpenActionMenuId(null);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 cursor-pointer text-left"
                      >
                        {sec.hidden ? <Eye className="w-3.5 h-3.5 shrink-0" /> : <EyeOff className="w-3.5 h-3.5 shrink-0" />}
                        <span>{sec.hidden ? 'Réafficher la section' : 'Masquer la section'}</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenActionMenuId(null);
                          onEditSection(sec.id);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-white/[0.07] cursor-pointer text-left"
                      >
                        <Edit3 className="w-3.5 h-3.5 shrink-0" />
                        <span>Éditer paroles & accords</span>
                      </button>

                      <div className="my-1 border-t border-slate-200 dark:border-white/10" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={(e) => handleDeleteRequest(e, sec.id, true)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold cursor-pointer text-left transition-colors ${
                          isConfirmingDelete
                            ? 'bg-rose-600 text-white'
                            : 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/12'
                        }`}
                      >
                        {isConfirmingDelete ? (
                          <Check className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{isConfirmingDelete ? 'Confirmer suppression' : 'Supprimer la section'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Editable Repeat Stepper + Vocals (Direct on Mobile & Desktop) + Desktop Actions */}
              <div className="flex items-center justify-between sm:justify-end gap-2 pt-1.5 sm:pt-0 border-t border-slate-200/70 dark:border-white/[0.06] sm:border-t-0 shrink-0">
                {/* Left on Mobile: Editable Repeat Mini Stepper (- x1 +) */}
                <div
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg border text-xs font-bold font-mono tabular-nums transition-colors select-none shadow-2xs shrink-0 ${
                    repeatCount > 1
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                      : 'bg-white/85 dark:bg-[#18181C] border-slate-200 dark:border-white/10 text-slate-600 dark:text-gray-400'
                  }`}
                  title={`Répétition de la section : x${repeatCount}`}
                >
                  <Repeat
                    className={`w-3 h-3 shrink-0 mr-0.5 ${
                      repeatCount > 1 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-gray-400'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => handleRepeatDelta(sec, -1)}
                    disabled={repeatCount <= 1}
                    className="min-w-[26px] min-h-[28px] sm:min-w-[20px] sm:min-h-[20px] rounded flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-25 text-slate-700 dark:text-gray-300 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    title="Diminuer les répétitions"
                    aria-label="Diminuer les répétitions"
                  >
                    <Minus className="w-3 h-3 stroke-[2.5]" />
                  </button>

                  <span className="px-1 text-xs font-bold min-w-[2.2ch] text-center leading-none">
                    x{repeatCount}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleRepeatDelta(sec, 1)}
                    disabled={repeatCount >= 20}
                    className="min-w-[26px] min-h-[28px] sm:min-w-[20px] sm:min-h-[20px] rounded flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-25 text-slate-700 dark:text-gray-300 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    title="Augmenter les répétitions"
                    aria-label="Augmenter les répétitions"
                  >
                    <Plus className="w-3 h-3 stroke-[2.5]" />
                  </button>
                </div>

                {/* Right on Mobile: Vocal Arrangement Editor (right-aligned so popover stays inside screen) */}
                <div className="flex items-center justify-end min-w-0">
                  <VocalArrangementSelector
                    vocals={sec.vocals || []}
                    onChange={(newVocals) => {
                      onUpdateSection({
                        ...sec,
                        vocals: newVocals,
                      });
                    }}
                    canEdit={canManageSongs}
                  />
                </div>

                {/* Desktop Inline Reorder & Structure Actions */}
                <div className="hidden sm:flex items-center gap-1 shrink-0 pl-1 border-l border-slate-200 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => onMoveSection(idx, idx - 1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded-lg bg-white/80 dark:bg-[#18181C] hover:bg-slate-200 dark:hover:bg-[#25252C] disabled:opacity-25 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-gray-300 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    title="Monter d'un cran"
                    aria-label="Monter la section"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveSection(idx, idx + 1)}
                    disabled={idx === sections.length - 1}
                    className="p-1.5 rounded-lg bg-white/80 dark:bg-[#18181C] hover:bg-slate-200 dark:hover:bg-[#25252C] disabled:opacity-25 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-gray-300 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    title="Descendre d'un cran"
                    aria-label="Descendre la section"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onLinkSection(sec.id)}
                    className="p-1.5 rounded-lg bg-white/80 dark:bg-[#18181C] hover:bg-blue-500/15 border border-slate-200 dark:border-white/10 hover:border-blue-500/40 text-slate-700 dark:text-gray-300 hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer"
                    title="Créer un rappel synchronisé en dessous (édition liée)"
                    aria-label="Rappeler la section"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </button>

                  {isLinked && (
                    <button
                      type="button"
                      onClick={() => onUnlinkSection(sec.id)}
                      className="p-1.5 rounded-lg bg-white/80 dark:bg-[#18181C] hover:bg-amber-500/15 border border-slate-200 dark:border-white/10 hover:border-amber-500/40 text-slate-700 dark:text-gray-300 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer"
                      title="Détacher ce rappel pour l'éditer indépendamment"
                      aria-label="Détacher le rappel"
                    >
                      <Unlink2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDuplicateSection(sec.id)}
                    className="p-1.5 rounded-lg bg-white/80 dark:bg-[#18181C] hover:bg-blue-500/15 border border-slate-200 dark:border-white/10 hover:border-blue-500/40 text-slate-700 dark:text-gray-300 hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer"
                    title="Dupliquer indépendamment juste en dessous"
                    aria-label="Dupliquer la section"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateSection({ ...sec, hidden: sec.hidden ? undefined : true })}
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                      sec.hidden
                        ? 'bg-blue-500/15 hover:bg-blue-500/25 border-blue-500/40 text-blue-700 dark:text-blue-300'
                        : 'bg-white/80 dark:bg-[#18181C] hover:bg-amber-500/15 border-slate-200 dark:border-white/10 hover:border-amber-500/40 text-slate-700 dark:text-gray-300 hover:text-amber-700 dark:hover:text-amber-300'
                    }`}
                    title={sec.hidden ? 'Réafficher cette section' : 'Masquer cette section sans la supprimer'}
                    aria-label={sec.hidden ? 'Réafficher la section' : 'Masquer la section'}
                  >
                    {sec.hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => onEditSection(sec.id)}
                    className="p-1.5 rounded-lg bg-white/80 dark:bg-[#18181C] hover:bg-slate-200 dark:hover:bg-[#25252C] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-gray-300 transition-colors cursor-pointer"
                    title="Éditer les paroles et accords"
                    aria-label="Éditer la section"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => handleDeleteRequest(e, sec.id)}
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                      isConfirmingDelete
                        ? 'bg-rose-600 border-rose-500 text-white'
                        : 'bg-white/80 dark:bg-[#18181C] hover:bg-rose-500/15 border-slate-200 dark:border-white/10 hover:border-rose-500/40 text-slate-500 dark:text-gray-400 hover:text-rose-700 dark:hover:text-rose-300'
                    }`}
                    title={isConfirmingDelete ? 'Cliquer pour confirmer la suppression' : 'Supprimer cette section'}
                    aria-label={isConfirmingDelete ? 'Confirmer la suppression' : 'Supprimer la section'}
                  >
                    {isConfirmingDelete ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : <Trash2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Compact Insertion Point Between Structure Cards */}
            <div className={`relative py-0.5 flex items-center justify-center group/struct-insert ${isInsertOpen ? 'z-[70]' : ''}`}>
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-dashed border-slate-200 dark:border-white/5 group-hover/struct-insert:border-blue-500/35 transition-colors" />
              </div>

              <div className="relative" ref={isInsertOpen ? insertPopoverRef : undefined}>
                <button
                  type="button"
                  onClick={() => {
                    setOpenActionMenuId(null);
                    setActiveInsertAfterIndex(isInsertOpen ? null : idx);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 sm:py-0.5 rounded-md text-[11px] font-semibold border transition-all cursor-pointer ${
                    isInsertOpen
                      ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                      : 'bg-white dark:bg-[#141418] border-slate-200 dark:border-white/10 text-slate-500 dark:text-gray-400 hover:text-blue-700 dark:hover:text-blue-300 hover:border-blue-500/40'
                  }`}
                  title="Insérer ou dupliquer un bloc ici"
                >
                  <Plus className="w-3 h-3" />
                  <span>Insérer ici</span>
                </button>

                {isInsertOpen && (
                  <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 z-[80] w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-[#141418] border border-slate-200 dark:border-[#2E2E36] rounded-xl shadow-2xl p-2 max-h-88 overflow-y-auto custom-scrollbar animate-in fade-in zoom-in-95 duration-100">
                    <div className="flex items-center justify-between px-2 py-1 border-b border-slate-200 dark:border-white/10 mb-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">
                        Rappeler ou dupliquer un bloc
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveInsertAfterIndex(null)}
                        className="p-1 rounded-md bg-slate-100 dark:bg-[#1C1C22] border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        aria-label="Fermer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="space-y-1 mb-2">
                      {sections.map((src, srcIdx) => {
                        const srcColor = getSectionColor(src.type, displaySettings?.sectionColors || {});
                        const srcTitle = src.title?.trim() || SECTION_TYPES_CONFIG[src.type]?.label || src.type;
                        return (
                          <div
                            key={src.id}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg border border-slate-200/70 dark:border-white/5 bg-slate-50/70 dark:bg-white/[0.02]"
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: srcColor }}
                              />
                              <span className="text-xs font-semibold text-slate-800 dark:text-gray-200 truncate">
                                {srcTitle}
                              </span>
                              <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                                #{srcIdx + 1}
                              </span>
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onLinkExistingAt(src.id, idx);
                                  setActiveInsertAfterIndex(null);
                                }}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-white dark:bg-[#1C1C22] hover:bg-blue-500/15 border border-slate-200 dark:border-white/10 hover:border-blue-500/40 text-slate-700 dark:text-gray-200 hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer whitespace-nowrap"
                                title="Insérer un rappel synchronisé"
                              >
                                <Link2 className="w-2.5 h-2.5" />
                                <span>Rappeler</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onDuplicateExistingAt(src.id, idx);
                                  setActiveInsertAfterIndex(null);
                                }}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-white dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#272730] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-gray-300 transition-colors cursor-pointer whitespace-nowrap"
                                title="Copier indépendamment"
                              >
                                <Copy className="w-2.5 h-2.5" />
                                <span>Copier</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="px-2 py-1 border-t border-b border-slate-200 dark:border-white/10 mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">
                        Ou ajouter une section vierge
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1">
                      {STANDARD_SECTION_TYPES.slice(0, 8).map(({ key, label }) => {
                        const c = getSectionColor(key, displaySettings?.sectionColors || {});
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              onAddNewSection(key, undefined, idx);
                              setActiveInsertAfterIndex(null);
                            }}
                            className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] text-left transition-colors cursor-pointer truncate"
                          >
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c }} />
                            <span className="truncate">{label}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => {
                          onAddNewSection('chorus', 'Refrain', idx, 'chorus_recall');
                          setActiveInsertAfterIndex(null);
                        }}
                        className="col-span-2 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Rappel Refrain {'{chorus}'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};
