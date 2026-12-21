import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { X, Check, ExternalLink, AlertCircle, Link2, Loader2 } from 'lucide-react';
import { Song } from '../types';
import { useApp } from '../context/AppContext';
import { parseChordPro } from '../utils/chordUtils';
import { getSectionColor } from '../utils/displayDefaults';
import {
  VisualSection,
  chordProToVisualSections,
  visualSectionsToChordPro,
  syncLinkedSectionUpdate,
  extractAllChordsFromSections,
  insertChordInLine,
  cleanUpLineItems,
  getSectionTypeConfig,
} from '../utils/visualEditorUtils';
import { VisualSectionCard } from './editor/VisualSectionCard';
import { ChordPickerModal } from './editor/ChordPickerModal';

interface QuickSectionEditModalProps {
  song: Song;
  sectionIndex: number;
  onClose: () => void;
  onOpenInEditor: (sectionIndex: number, updatedContentChordPro?: string) => void;
}

const noop = () => {};

function buildSongMetadata(song: Song) {
  const parsed = parseChordPro(song.contentChordPro || '');
  const resolvedTempo = song.bpm || song.tempo || parsed.tempo;
  return {
    title: (song.title || parsed.title || '').trim(),
    artist: (song.artist || parsed.artist || '').trim(),
    album: (song.album || parsed.album || '').trim(),
    key: song.key || parsed.key || '',
    tempo: resolvedTempo ? Number(resolvedTempo) : undefined,
    bpm: resolvedTempo ? Number(resolvedTempo) : undefined,
    timeSignature: song.timeSignature || parsed.timeSignature || '',
    duration: song.duration || parsed.duration || '',
    capo: Number(song.capo ?? parsed.capo ?? 0) || 0,
    ccli: (song.ccli || parsed.ccli || '').trim(),
    copyright: (song.copyright || parsed.copyright || '').trim(),
    youtubeUrl: (song.youtubeUrl || parsed.youtubeUrl || '').trim(),
    audioUrl: (song.audioUrl || parsed.audioUrl || '').trim(),
    spotifyUrl: (song.spotifyUrl || parsed.spotifyUrl || '').trim(),
  };
}

export const QuickSectionEditModal: React.FC<QuickSectionEditModalProps> = ({
  song,
  sectionIndex,
  onClose,
  onOpenInEditor,
}) => {
  const {
    canManageSongs,
    updateSong,
    selectedSong,
    setSelectedSong,
    displaySettings,
    showNotification,
  } = useApp();

  const initialSections = useMemo(
    () => chordProToVisualSections(song.contentChordPro || ''),
    [song.id, sectionIndex] // Snapshot once when modal opens for this song/section
  );
  const metadata = useMemo(
    () => buildSongMetadata(song),
    [song.id, sectionIndex] // Keep headers consistent with snapshot
  );
  const initialSnapshotRef = useRef<string>(JSON.stringify(initialSections));

  const [sections, setSections] = useState<VisualSection[]>(initialSections);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmEditorNav, setConfirmEditorNav] = useState(false);
  const [chordPickerState, setChordPickerState] = useState<{
    isOpen: boolean;
    sectionId: string;
    lineId: string;
    itemId?: string;
    charOffset?: number;
    currentChord: string;
    lyricsSnippet?: string;
    sectionTitle?: string;
  }>({
    isOpen: false,
    sectionId: '',
    lineId: '',
    currentChord: '',
  });

  const targetSection = sections[sectionIndex];
  const isDirty = useMemo(
    () => JSON.stringify(sections) !== initialSnapshotRef.current,
    [sections]
  );

  const linkCount = useMemo(() => {
    if (!targetSection?.linkGroupId) return 0;
    return sections.filter(s => s.linkGroupId === targetSection.linkGroupId).length;
  }, [sections, targetSection?.linkGroupId]);

  const availableSongChords = useMemo(() => {
    const fromVisual = extractAllChordsFromSections(sections);
    if (fromVisual.length > 0) return fromVisual;
    const parsed = parseChordPro(song.contentChordPro || '');
    const set = new Set<string>();
    parsed.sections.forEach(sec => {
      sec.lines.forEach(l => {
        l.items.forEach(it => {
          if (it.chord && it.chord.trim()) set.add(it.chord.trim());
        });
      });
    });
    return Array.from(set);
  }, [sections, song.contentChordPro]);

  const sectionColor = targetSection
    ? getSectionColor(targetSection.type, displaySettings?.sectionColors || {})
    : '#3b82f6';
  const sectionLabel = targetSection
    ? (targetSection.title?.trim() || getSectionTypeConfig(targetSection.type).label || targetSection.type || `Section ${sectionIndex + 1}`)
    : `Section ${sectionIndex + 1}`;

  const handleUpdateSection = useCallback((updated: VisualSection) => {
    setErrorMessage(null);
    setConfirmEditorNav(false);
    setSections(prev => syncLinkedSectionUpdate(prev, updated));
  }, []);

  const handleSaveChordFromPicker = useCallback((newChord: string) => {
    const { sectionId, lineId, itemId, charOffset } = chordPickerState;
    if (!sectionId || !lineId) return;
    setErrorMessage(null);
    setConfirmEditorNav(false);
    setSections(prev => {
      const target = prev.find(s => s.id === sectionId);
      if (!target) return prev;
      const updatedLines = target.lines.map(line => {
        if (line.id !== lineId) return line;
        if (itemId) {
          return { ...line, items: line.items.map(it => (it.id === itemId ? { ...it, chord: newChord } : it)) };
        }
        if (charOffset !== undefined) {
          return insertChordInLine(line, charOffset, newChord);
        }
        return line;
      });
      return syncLinkedSectionUpdate(prev, { ...target, lines: updatedLines });
    });
  }, [chordPickerState]);

  const handleDeleteChordFromPicker = useCallback(() => {
    const { sectionId, lineId, itemId } = chordPickerState;
    if (!sectionId || !lineId || !itemId) return;
    setErrorMessage(null);
    setConfirmEditorNav(false);
    setSections(prev => {
      const target = prev.find(s => s.id === sectionId);
      if (!target) return prev;
      const updatedLines = target.lines.map(line => {
        if (line.id !== lineId) return line;
        return {
          ...line,
          items: cleanUpLineItems(line.items.map(it => (it.id === itemId ? { ...it, chord: '' } : it))),
        };
      });
      return syncLinkedSectionUpdate(prev, { ...target, lines: updatedLines });
    });
  }, [chordPickerState]);

  const persistChanges = useCallback(async (): Promise<string | null> => {
    if (!canManageSongs) {
      setErrorMessage("Vous n'avez pas les droits pour modifier ce chant.");
      return null;
    }
    setIsSaving(true);
    setErrorMessage(null);
    try {
      const nextChordPro = visualSectionsToChordPro(sections, metadata);
      await updateSong(song.id, { contentChordPro: nextChordPro });
      if (selectedSong && selectedSong.id === song.id) {
        setSelectedSong({ ...selectedSong, contentChordPro: nextChordPro });
      }
      initialSnapshotRef.current = JSON.stringify(sections);
      showNotification(`Section « ${sectionLabel} » enregistrée`, 'success');
      return nextChordPro;
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Erreur lors de la sauvegarde';
      setErrorMessage(detail);
      return null;
    } finally {
      setIsSaving(false);
    }
  }, [canManageSongs, sections, metadata, updateSong, song.id, selectedSong, setSelectedSong, showNotification, sectionLabel]);

  const handleSave = async () => {
    const saved = await persistChanges();
    if (saved !== null) onClose();
  };

  const handleOpenEditorClick = () => {
    if (isDirty) {
      setConfirmEditorNav(true);
      return;
    }
    onOpenInEditor(sectionIndex);
  };

  const handleSaveAndOpenEditor = async () => {
    const saved = await persistChanges();
    if (saved !== null) onOpenInEditor(sectionIndex, saved);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || chordPickerState.isOpen) return;
      e.preventDefault();
      if (confirmEditorNav) {
        setConfirmEditorNav(false);
        return;
      }
      if (!isSaving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chordPickerState.isOpen, confirmEditorNav, isSaving, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Édition rapide : ${sectionLabel}`}
      className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 pt-[var(--safe-top)] pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)] animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="w-full sm:max-w-3xl max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom))] sm:max-h-[88dvh] flex flex-col bg-white dark:bg-[#141418] border border-slate-200 dark:border-white/10 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div
          className="px-4 py-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0"
          style={{ backgroundColor: `${sectionColor}14` }}
        >
          <div className="min-w-0 flex items-center gap-2 flex-wrap">
            <span
              className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: sectionColor }}
            />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {sectionLabel}
            </h2>
            {targetSection?.hidden && (
              <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300">
                Masquée
              </span>
            )}
            {linkCount > 1 && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300">
                <Link2 className="w-3 h-3" />
                <span>Liée ({linkCount})</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1E1E24] hover:bg-slate-200 dark:hover:bg-[#2A2A34] text-slate-700 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer disabled:opacity-50 shrink-0"
            title="Fermer (Échap)"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 custom-scrollbar">
          {errorMessage && (
            <div className="mb-3 flex items-start gap-2 p-2.5 rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {targetSection ? (
            <VisualSectionCard
              section={targetSection}
              index={sectionIndex}
              totalSections={sections.length}
              allSections={sections}
              onUpdateSection={handleUpdateSection}
              onDuplicateSection={noop}
              onDeleteSection={noop}
              onMoveSection={noop}
              onOpenChordPicker={(ctx) => setChordPickerState({ isOpen: true, ...ctx })}
              availableSongChords={availableSongChords}
              quickEditMode
            />
          ) : (
            <div className="py-8 text-center text-sm text-slate-600 dark:text-gray-400 border border-dashed border-slate-200 dark:border-white/10 rounded-xl">
              Impossible de charger cette section. Utilisez l'éditeur complet.
            </div>
          )}
        </div>

        {/* Unsaved changes confirmation before jumping to full editor */}
        {confirmEditorNav && (
          <div className="px-4 py-2.5 border-t border-amber-500/30 bg-amber-50 dark:bg-amber-950/25 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-medium text-amber-800 dark:text-amber-200">
              Modifications non enregistrées avant d'ouvrir l'éditeur.
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setConfirmEditorNav(false)}
                disabled={isSaving}
                className="min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1 rounded-xl sm:rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1E1E24] hover:bg-slate-100 dark:hover:bg-[#2A2A34] text-xs font-semibold text-slate-700 dark:text-gray-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer disabled:opacity-50"
              >
                Continuer ici
              </button>
              <button
                type="button"
                onClick={() => onOpenInEditor(sectionIndex)}
                disabled={isSaving}
                className="min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1 rounded-xl sm:rounded-lg border border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-semibold text-amber-800 dark:text-amber-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 transition-all cursor-pointer disabled:opacity-50"
              >
                Ignorer et ouvrir
              </button>
              <button
                type="button"
                onClick={handleSaveAndOpenEditor}
                disabled={isSaving}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 sm:px-2.5 py-2 sm:py-1 rounded-xl sm:rounded-lg border border-blue-500 bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer disabled:opacity-50"
              >
                {isSaving && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>Enregistrer et ouvrir</span>
              </button>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#18181D] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleOpenEditorClick}
            disabled={isSaving}
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl sm:rounded-lg border border-amber-500/45 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-semibold text-amber-800 dark:text-amber-300 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 transition-all cursor-pointer disabled:opacity-50"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Ouvrir dans l'éditeur</span>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="min-h-[44px] sm:min-h-0 px-3.5 sm:px-3 py-2 rounded-xl sm:rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1F1F26] hover:bg-slate-100 dark:hover:bg-[#2A2A34] text-xs font-semibold text-slate-700 dark:text-gray-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer disabled:opacity-50"
            >
              Annuler
            </button>
            {targetSection && (
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving || !isDirty || !canManageSongs}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-4 sm:px-3.5 py-2 rounded-xl sm:rounded-lg border border-blue-500 bg-blue-600 hover:bg-blue-500 disabled:opacity-45 text-xs font-semibold text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 transition-all cursor-pointer disabled:cursor-not-allowed shadow-sm"
              >
                {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                <span>Enregistrer</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <ChordPickerModal
        isOpen={chordPickerState.isOpen}
        onClose={() => setChordPickerState(prev => ({ ...prev, isOpen: false }))}
        currentChord={chordPickerState.currentChord}
        onSaveChord={handleSaveChordFromPicker}
        onDeleteChord={handleDeleteChordFromPicker}
        availableSongChords={availableSongChords}
        anchorContext={{
          lyricsSnippet: chordPickerState.lyricsSnippet,
          sectionTitle: chordPickerState.sectionTitle,
        }}
      />
    </div>
  );
};
