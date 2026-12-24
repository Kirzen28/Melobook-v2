import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MODAL_BACKDROP_MOTION, SHEET_PANEL_MOTION } from '../utils/motionPresets';
import { 
  X, 
  ChevronLeft, 
  ChevronRight,
  Music,
  Volume2,
  VolumeX,
  Layers,
  Sparkles,
  ChevronDown,
  Check,
  Sliders,
  Settings
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PianoNoteDisplayMode } from '../types';
import { AppSelect } from './AppSelect';
import { 
  pianoAudio, 
  TimbreType, 
  SCALES, 
  KEY_SIGNATURES,
  PIANO_DISPLAY_OPTIONS,
  detectChord,
  formatPianoKeyLabel,
  formatPianoTonalityLabel,
  midiToNoteInfo,
  ActiveNoteInfo
} from '../utils/pianoAudio';

// White keys definition relative to an octave (offsets 0, 2, 4, 5, 7, 9, 11)
const WHITE_KEY_OFFSETS = [
  { pitch: 0, anglo: 'C', latin: 'Do' },
  { pitch: 2, anglo: 'D', latin: 'Ré' },
  { pitch: 4, anglo: 'E', latin: 'Mi' },
  { pitch: 5, anglo: 'F', latin: 'Fa' },
  { pitch: 7, anglo: 'G', latin: 'Sol' },
  { pitch: 9, anglo: 'A', latin: 'La' },
  { pitch: 11, anglo: 'B', latin: 'Si' },
];

// Black keys definition relative to octave
const BLACK_KEY_OFFSETS = [
  { pitch: 1, anglo: 'C#', latin: 'Do#', whiteIndexBefore: 0 },
  { pitch: 3, anglo: 'D#', latin: 'Ré#', whiteIndexBefore: 1 },
  { pitch: 6, anglo: 'F#', latin: 'Fa#', whiteIndexBefore: 3 },
  { pitch: 8, anglo: 'G#', latin: 'Sol#', whiteIndexBefore: 4 },
  { pitch: 10, anglo: 'A#', latin: 'La#', whiteIndexBefore: 5 },
];

interface KeyChoicePair {
  root: number;
  latin: string;
  anglo: string;
}

const MAJOR_KEY_CHOICES: KeyChoicePair[] = [
  { root: 0, latin: 'Do', anglo: 'C' },
  { root: 1, latin: 'Do#', anglo: 'C#' },
  { root: 1, latin: 'Réb', anglo: 'Db' },
  { root: 2, latin: 'Ré', anglo: 'D' },
  { root: 3, latin: 'Mib', anglo: 'Eb' },
  { root: 4, latin: 'Mi', anglo: 'E' },
  { root: 5, latin: 'Fa', anglo: 'F' },
  { root: 6, latin: 'Fa#', anglo: 'F#' },
  { root: 6, latin: 'Solb', anglo: 'Gb' },
  { root: 7, latin: 'Sol', anglo: 'G' },
  { root: 8, latin: 'Lab', anglo: 'Ab' },
  { root: 9, latin: 'La', anglo: 'A' },
  { root: 10, latin: 'Sib', anglo: 'Bb' },
  { root: 11, latin: 'Si', anglo: 'B' },
];

const MINOR_KEY_CHOICES: KeyChoicePair[] = [
  { root: 0, latin: 'Do', anglo: 'C' },
  { root: 1, latin: 'Do#', anglo: 'C#' },
  { root: 2, latin: 'Ré', anglo: 'D' },
  { root: 3, latin: 'Mib', anglo: 'Eb' },
  { root: 4, latin: 'Mi', anglo: 'E' },
  { root: 5, latin: 'Fa', anglo: 'F' },
  { root: 6, latin: 'Fa#', anglo: 'F#' },
  { root: 7, latin: 'Sol', anglo: 'G' },
  { root: 8, latin: 'Lab', anglo: 'Ab' },
  { root: 9, latin: 'La', anglo: 'A' },
  { root: 10, latin: 'Sib', anglo: 'Bb' },
  { root: 11, latin: 'Si', anglo: 'B' },
];

function parseSongKeyForPiano(rawKey?: string | null): { pair: KeyChoicePair; scaleId: 'major' | 'minor_nat' } | null {
  if (!rawKey) return null;
  const cleaned = rawKey.trim().replace(/♭/g, 'b').replace(/♯/g, '#');
  if (!cleaned) return null;
  const match = cleaned.match(/^(Do|Ré|Re|Mi|Fa|Sol|La|Si|[A-Ga-g])([#b]?)(m|min|mineur)?$/i);
  if (!match) return null;
  const token = (match[1] + (match[2] || '')).toLowerCase().replace(/^re/, 'ré');
  const isMinor = Boolean(match[3]);
  const pool = isMinor ? MINOR_KEY_CHOICES : MAJOR_KEY_CHOICES;
  const exact = pool.find(
    c => c.anglo.toLowerCase() === token || c.latin.toLowerCase() === token
  );
  if (exact) return { pair: exact, scaleId: isMinor ? 'minor_nat' : 'major' };
  const enharmonic: Record<string, string> = {
    db: 'c#', eb: 'd#', gb: 'f#', ab: 'g#', bb: 'a#',
    'réb': 'do#', mib: 'ré#', solb: 'fa#', lab: 'sol#', sib: 'la#'
  };
  const alt = enharmonic[token];
  if (!alt) return null;
  const fallback = pool.find(
    c => c.anglo.toLowerCase() === alt || c.latin.toLowerCase() === alt
  );
  return fallback ? { pair: fallback, scaleId: isMinor ? 'minor_nat' : 'major' } : null;
}

export const MiniPianoPopup: React.FC = () => {
  const { isPianoOpen, setIsPianoOpen, pianoNoteDisplay, setPianoNoteDisplay, selectedSong } = useApp();

  const openSongPianoKey = useMemo(() => {
    if (!selectedSong) return null;
    const rawKey =
      (selectedSong.key || '').trim() ||
      ((selectedSong.contentChordPro || '').match(/^\s*\{key\s*:\s*([^}]+)\s*\}\s*$/im)?.[1] || '').trim();
    return parseSongKeyForPiano(rawKey);
  }, [selectedSong]);
  const syncedPianoSongRef = useRef<string | null>(null);

  // Responsive default octaves based on screen size and orientation
  const [numOctaves, setNumOctaves] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const isLandscape = window.innerWidth > window.innerHeight;
      if (window.innerWidth >= 1200) return 3;
      if (window.innerWidth >= 768) return isLandscape ? 3 : 2;
      return isLandscape ? 2 : 1;
    }
    return 2;
  });

  const [baseOctave, setBaseOctave] = useState<number>(4); // C4 is middle C (MIDI 60)

  // Audio settings
  const [volume, setVolume] = useState<number>(0.8);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [timbre, setTimbre] = useState<TimbreType>('acoustic');
  const [isSustainOn, setIsSustainOn] = useState<boolean>(false);

  // Tonality / Scale finder state
  const [isTheoryOpen, setIsTheoryOpen] = useState(false);
  const [selectedRoot, setSelectedRoot] = useState<number | null>(null);
  const [selectedScaleId, setSelectedScaleId] = useState<string>('major');
  const [selectedKeyPair, setSelectedKeyPair] = useState<KeyChoicePair | null>(null);

  // Currently pressed keys (set of MIDI numbers)
  const [pressedMidis, setPressedMidis] = useState<Set<number>>(new Set());
  const [lastPlayedNote, setLastPlayedNote] = useState<ActiveNoteInfo | null>(null);

  // Reference for dragging note slides
  const isPointerDownRef = useRef(false);

  // Popover states & refs
  const [showKeyMenu, setShowKeyMenu] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const keyMenuRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('[data-app-select-portal="true"]')) return;
      if (keyMenuRef.current && !keyMenuRef.current.contains(e.target as Node)) {
        setShowKeyMenu(false);
      }
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setIsSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const currentKeyDisplay = useMemo(() => {
    return formatPianoTonalityLabel(
      selectedRoot,
      selectedScaleId === 'minor_nat',
      pianoNoteDisplay,
      selectedKeyPair ?? undefined
    );
  }, [selectedRoot, selectedScaleId, pianoNoteDisplay, selectedKeyPair]);

  // Adapt on orientation / resize changes
  useEffect(() => {
    const handleResize = () => {
      const isLandscape = window.innerWidth > window.innerHeight;
      if (window.innerWidth < 640 && !isLandscape && numOctaves > 2) {
        setNumOctaves(1);
      }
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, [numOctaves]);

  // Sync audio engine volume & timbre
  useEffect(() => {
    pianoAudio.setVolume(isMuted ? 0 : volume);
    pianoAudio.setMuted(isMuted);
    pianoAudio.setTimbre(timbre);
  }, [volume, isMuted, timbre]);

  // Clean up sounds when popup closes, sync key with open song when opened
  useEffect(() => {
    if (!isPianoOpen) {
      pianoAudio.stopAll();
      setPressedMidis(new Set());
      syncedPianoSongRef.current = null;
      return;
    }
    const nextKey = selectedSong ? `${selectedSong.id}:${openSongPianoKey?.pair.anglo || ''}:${openSongPianoKey?.scaleId || ''}` : null;
    if (!nextKey || !openSongPianoKey || syncedPianoSongRef.current === nextKey) return;
    syncedPianoSongRef.current = nextKey;
    setSelectedRoot(openSongPianoKey.pair.root);
    setSelectedScaleId(openSongPianoKey.scaleId);
    setSelectedKeyPair(openSongPianoKey.pair);
  }, [isPianoOpen, selectedSong, openSongPianoKey]);

  // Global mouse/pointer up listener to stop notes
  useEffect(() => {
    const handleGlobalPointerUp = () => {
      isPointerDownRef.current = false;
      if (!isSustainOn && pressedMidis.size > 0) {
        pressedMidis.forEach(m => pianoAudio.stopNote(m, false, isSustainOn));
        setPressedMidis(new Set());
      }
    };

    window.addEventListener('pointerup', handleGlobalPointerUp);
    window.addEventListener('pointercancel', handleGlobalPointerUp);
    return () => {
      window.removeEventListener('pointerup', handleGlobalPointerUp);
      window.removeEventListener('pointercancel', handleGlobalPointerUp);
    };
  }, [isSustainOn, pressedMidis]);

  // Computer keyboard support when modal is open and not typing into an input
  useEffect(() => {
    if (!isPianoOpen) return;

    // Keyboard mapping for Octave 4
    const keyToMidiOffset: Record<string, number> = {
      'a': 0, 'w': 1, 's': 2, 'e': 3, 'd': 4,
      'f': 5, 't': 6, 'g': 7, 'y': 8, 'h': 9, 'u': 10, 'j': 11, 'k': 12
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.repeat) return;

      const k = e.key.toLowerCase();
      if (k in keyToMidiOffset) {
        e.preventDefault();
        const baseMidi = (baseOctave + 1) * 12;
        const midi = baseMidi + keyToMidiOffset[k];
        handleNoteStart(midi);
      } else if (k === 'escape') {
        if (e.defaultPrevented || document.querySelector('[data-app-select-portal="true"]')) return;
        if (showKeyMenu) { setShowKeyMenu(false); return; }
        if (isSettingsOpen) { setIsSettingsOpen(false); return; }
        setIsPianoOpen(false);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k in keyToMidiOffset) {
        const baseMidi = (baseOctave + 1) * 12;
        const midi = baseMidi + keyToMidiOffset[k];
        handleNoteStop(midi);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isPianoOpen, baseOctave, isSustainOn, showKeyMenu, isSettingsOpen, setIsPianoOpen]);

  // Calculate notes for current scale / tonality highlighting
  const tonalityNotes = useMemo(() => {
    if (selectedRoot === null) return { pitchClasses: new Set<number>(), rootPitch: null, keySig: null, scaleObj: null };
    const scaleObj = SCALES.find(s => s.id === selectedScaleId) || SCALES[0];
    const pitchClasses = new Set<number>();
    scaleObj.intervals.forEach(interval => {
      pitchClasses.add((selectedRoot + interval) % 12);
    });

    const keySigKey = `${selectedRoot}-${selectedScaleId}`;
    const keySig = KEY_SIGNATURES[keySigKey] || null;

    return { pitchClasses, rootPitch: selectedRoot, keySig, scaleObj };
  }, [selectedRoot, selectedScaleId]);

  // Keys list generation
  const keyboardKeys = useMemo(() => {
    const whiteKeys: Array<{
      midi: number;
      pitch: number;
      octave: number;
      anglo: string;
      latin: string;
      isWhite: true;
      whiteIndex: number;
    }> = [];

    const blackKeys: Array<{
      midi: number;
      pitch: number;
      octave: number;
      anglo: string;
      latin: string;
      isWhite: false;
      whiteIndexBefore: number;
    }> = [];

    let currentWhiteIndex = 0;

    for (let octIdx = 0; octIdx < numOctaves; octIdx++) {
      const currentOct = baseOctave + octIdx;
      const octaveBaseMidi = (currentOct + 1) * 12;

      // Add white keys for this octave
      WHITE_KEY_OFFSETS.forEach(wk => {
        whiteKeys.push({
          midi: octaveBaseMidi + wk.pitch,
          pitch: wk.pitch,
          octave: currentOct,
          anglo: wk.anglo,
          latin: wk.latin,
          isWhite: true,
          whiteIndex: currentWhiteIndex++,
        });
      });

      // Add black keys for this octave
      BLACK_KEY_OFFSETS.forEach(bk => {
        const whiteOffset = octIdx * 7;
        blackKeys.push({
          midi: octaveBaseMidi + bk.pitch,
          pitch: bk.pitch,
          octave: currentOct,
          anglo: bk.anglo,
          latin: bk.latin,
          isWhite: false,
          whiteIndexBefore: whiteOffset + bk.whiteIndexBefore,
        });
      });
    }

    return { whiteKeys, blackKeys, totalWhiteCount: whiteKeys.length };
  }, [baseOctave, numOctaves]);

  // Note triggering
  const handleNoteStart = useCallback((midi: number) => {
    pianoAudio.startNote(midi, 0.85);
    setPressedMidis(prev => new Set(prev).add(midi));
    setLastPlayedNote(midiToNoteInfo(midi));
  }, []);

  const handleNoteStop = useCallback((midi: number) => {
    if (!isSustainOn) {
      pianoAudio.stopNote(midi, false, false);
      setPressedMidis(prev => {
        const next = new Set(prev);
        next.delete(midi);
        return next;
      });
    }
  }, [isSustainOn]);

  // Play scale arpeggio
  const handlePlayScalePreview = useCallback(() => {
    if (selectedRoot === null) return;
    const scaleObj = SCALES.find(s => s.id === selectedScaleId) || SCALES[0];
    const baseMidi = (baseOctave + 1) * 12 + selectedRoot;
    const midisToPlay = scaleObj.intervals.map(int => baseMidi + int);
    
    if (scaleObj.intervals.length >= 7) {
      midisToPlay.push(baseMidi + 12);
    }
    pianoAudio.playSequence(midisToPlay, 220, 500);
  }, [selectedRoot, selectedScaleId, baseOctave]);

  // Readout text for chord/note
  const readoutText = useMemo(() => {
    if (pressedMidis.size > 0) {
      const arr: number[] = Array.from(pressedMidis);
      return detectChord(arr, pianoNoteDisplay, selectedRoot, selectedScaleId);
    }
    if (lastPlayedNote) {
      const pitchClass = ((lastPlayedNote.midi % 12) + 12) % 12;
      if (pianoNoteDisplay === 'standard') {
        return `${lastPlayedNote.anglo} • ${lastPlayedNote.freq} Hz`;
      }
      if (pianoNoteDisplay === 'latin') {
        return `${lastPlayedNote.latin} • ${lastPlayedNote.freq} Hz`;
      }
      if (pianoNoteDisplay === 'roman' || pianoNoteDisplay === 'nashville') {
        const degree = formatPianoKeyLabel(pitchClass, pianoNoteDisplay, selectedRoot, selectedScaleId);
        return `${degree} — ${lastPlayedNote.latin} (${lastPlayedNote.anglo}) • ${lastPlayedNote.freq} Hz`;
      }
      return `${lastPlayedNote.anglo} — ${lastPlayedNote.latin} • ${lastPlayedNote.freq} Hz`;
    }
    if (selectedRoot !== null) {
      const isMinor = selectedScaleId === 'minor_nat';
      return `Tonalité active : ${currentKeyDisplay} • ${isMinor ? 'Mineur' : 'Majeur'}`;
    }
    return 'Touchez les touches pour entendre les notes et accords';
  }, [pressedMidis, lastPlayedNote, selectedRoot, selectedScaleId, pianoNoteDisplay, currentKeyDisplay]);

  return (
    <AnimatePresence>
      {isPianoOpen && (
        <motion.div
          initial={MODAL_BACKDROP_MOTION.initial}
          animate={MODAL_BACKDROP_MOTION.animate}
          exit={MODAL_BACKDROP_MOTION.exit}
          transition={MODAL_BACKDROP_MOTION.transition}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs select-none"
          onClick={() => setIsPianoOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Piano"
        >
          <motion.div
            initial={SHEET_PANEL_MOTION.initial}
            animate={SHEET_PANEL_MOTION.animate}
            exit={SHEET_PANEL_MOTION.exit}
            transition={SHEET_PANEL_MOTION.transition}
            onClick={(e) => e.stopPropagation()}
            className="h-[340px] sm:h-[400px] max-h-[75dvh] w-full max-w-xl md:max-w-2xl lg:max-w-3xl bg-slate-50 dark:bg-[#141416] text-slate-900 dark:text-[#E0E0E0] rounded-t-2xl sm:rounded-2xl border border-slate-300 dark:border-[#2B2B30] shadow-2xl flex flex-col select-none touch-none relative overflow-hidden pb-[var(--safe-bottom)] sm:pb-0"
          >
        {/* 1. Header Toolbar */}
      <header className="relative sm:static shrink-0 px-4 py-2.5 bg-white dark:bg-[#18181B] border-b border-slate-200 dark:border-[#26262B] flex items-center justify-between gap-2 flex-wrap text-xs z-30">
        {/* Left: Branding & Octave navigation */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white tracking-wide">
            <div className="p-1.5 rounded-md bg-blue-600/15 border border-blue-500/35 flex items-center justify-center text-blue-700 dark:text-blue-400">
              <Music className="w-4 h-4" />
            </div>
            <span className="hidden xs:inline text-sm font-bold tracking-wide">Piano</span>
          </div>

          {/* Octave Shift Controls */}
          <div className="flex items-center gap-1 bg-[#EDF1F5] dark:bg-[#1A1A20] rounded-lg border border-slate-300 dark:border-[#2D2D36] p-0.5">
            <button
              onClick={() => setBaseOctave(prev => Math.max(1, prev - 1))}
              disabled={baseOctave <= 1}
              className="p-1 rounded text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#282832] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              title="Octave inférieure"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <span className="px-2 font-mono text-[11px] sm:text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">
              {numOctaves === 1 ? `C${baseOctave}` : `C${baseOctave} - C${baseOctave + numOctaves - 1}`}
            </span>

            <button
              onClick={() => setBaseOctave(prev => Math.min(7 - numOctaves, prev + 1))}
              disabled={baseOctave >= (7 - numOctaves)}
              className="p-1 rounded text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#282832] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              title="Octave supérieure"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right: Tonalité (même affichage que dans un chant), Sustain, Réglages, Close */}
        <div className="flex items-center gap-1.5 sm:gap-2 ml-auto flex-wrap">
          {selectedSong && openSongPianoKey && (selectedRoot !== openSongPianoKey.pair.root || selectedScaleId !== openSongPianoKey.scaleId) && (
            <button
              type="button"
              onClick={() => {
                setSelectedRoot(openSongPianoKey.pair.root);
                setSelectedScaleId(openSongPianoKey.scaleId);
                setSelectedKeyPair(openSongPianoKey.pair);
              }}
              title={`Revenir à la tonalité du chant « ${selectedSong.title} »`}
              className="h-7 sm:h-8 inline-flex items-center gap-1 px-2 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 text-[11px] font-semibold transition-colors cursor-pointer"
            >
              <span>Chant</span>
            </button>
          )}
          {/* Tonalité : Identique à l'affichage dans un chant */}
          <div className="sm:relative" ref={keyMenuRef}>
            <button
              type="button"
              onClick={() => {
                setShowKeyMenu(prev => !prev);
                setIsSettingsOpen(false);
              }}
              className={`h-7 sm:h-8 inline-flex items-center gap-1.5 px-2 sm:px-2.5 rounded-lg border font-mono shadow-xs transition-all cursor-pointer ${
                showKeyMenu || selectedRoot !== null
                  ? 'bg-[#EDF1F5] dark:bg-[#1C1C22] border-blue-500 text-slate-900 dark:text-white ring-1 ring-blue-500/40'
                  : 'bg-slate-50 dark:bg-[#141416] hover:bg-slate-200/70 dark:hover:bg-[#1A1A1E] border-slate-200 dark:border-[#242428] hover:border-blue-500/40 text-slate-700 dark:text-gray-300'
              }`}
              title="Choisir la tonalité du piano"
            >
              <Music className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="text-slate-600 dark:text-gray-400 font-sans text-xs hidden xs:inline">Tonalité :</span>
              <span className="text-blue-600 dark:text-blue-400 font-bold font-mono text-xs">{currentKeyDisplay}</span>
              <ChevronDown className={`w-3 h-3 text-blue-600 dark:text-blue-400/80 transition-transform ${showKeyMenu ? 'rotate-180' : ''}`} />
            </button>

            {showKeyMenu && (
              <div 
                className="absolute left-2 right-2 mx-auto top-full mt-1.5 z-50 w-72 max-w-[calc(100%-16px)] sm:left-auto sm:right-0 sm:mx-0 sm:max-w-[calc(100vw-24px)] max-h-[min(320px,62dvh)] flex flex-col bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E36] rounded-xl shadow-2xl p-2.5 backdrop-blur-md animate-in fade-in zoom-in-95 duration-100"
              >
                <div className="shrink-0 text-[11px] font-semibold text-slate-600 dark:text-gray-400 pb-2 mb-2 border-b border-slate-300 dark:border-[#282830] flex items-center justify-between">
                  <span>Choisir la tonalité</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-blue-600 dark:text-blue-400 font-mono">
                      {selectedRoot === null ? 'Aucune' : currentKeyDisplay}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRoot(null);
                        setSelectedKeyPair(null);
                        setShowKeyMenu(false);
                      }}
                      className={`text-[10px] px-2 py-0.5 rounded font-semibold cursor-pointer transition-colors ${
                        selectedRoot === null 
                          ? 'bg-blue-600 text-white' 
                          : 'bg-[#EDF1F5] dark:bg-[#22222A] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#2A2A34]'
                      }`}
                    >
                      Aucune
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs min-h-0 flex-1">
                  {/* Colonne Gauche : Majeur */}
                  <div className="flex flex-col min-h-0">
                    <div className="shrink-0 text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider px-1 pb-1 mb-1 border-b border-slate-300 dark:border-[#282830] text-center">
                      Majeur
                    </div>
                    <div className="grid grid-cols-1 gap-1 max-h-56 flex-1 min-h-0 overflow-y-auto pr-0.5 custom-scrollbar">
                      {MAJOR_KEY_CHOICES.map((item, idx) => {
                        const isSelected =
                          selectedRoot === item.root &&
                          selectedScaleId === 'major' &&
                          (!selectedKeyPair || selectedKeyPair.anglo === item.anglo);
                        const itemLabel = formatPianoTonalityLabel(item.root, false, pianoNoteDisplay, item);
                        return (
                          <button
                            key={`maj-${idx}-${item.anglo}`}
                            type="button"
                            onClick={() => {
                              setSelectedRoot(item.root);
                              setSelectedScaleId('major');
                              setSelectedKeyPair(item);
                              setShowKeyMenu(false);
                            }}
                            className={`w-full py-1 px-2 rounded-md font-mono font-bold text-xs transition-colors flex items-center justify-between cursor-pointer ${
                              isSelected
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-[#25252D] hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <span>{itemLabel}</span>
                            {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Colonne Droite : Mineur */}
                  <div className="border-l border-slate-300 dark:border-[#282830] pl-2 flex flex-col min-h-0">
                    <div className="shrink-0 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider px-1 pb-1 mb-1 border-b border-slate-300 dark:border-[#282830] text-center">
                      Mineur
                    </div>
                    <div className="grid grid-cols-1 gap-1 max-h-56 flex-1 min-h-0 overflow-y-auto pr-0.5 custom-scrollbar">
                      {MINOR_KEY_CHOICES.map((item, idx) => {
                        const isSelected =
                          selectedRoot === item.root &&
                          selectedScaleId === 'minor_nat' &&
                          (!selectedKeyPair || selectedKeyPair.anglo === item.anglo);
                        const itemLabel = formatPianoTonalityLabel(item.root, true, pianoNoteDisplay, item);
                        return (
                          <button
                            key={`min-${idx}-${item.anglo}`}
                            type="button"
                            onClick={() => {
                              setSelectedRoot(item.root);
                              setSelectedScaleId('minor_nat');
                              setSelectedKeyPair(item);
                              setShowKeyMenu(false);
                            }}
                            className={`w-full py-1 px-2 rounded-md font-mono font-bold text-xs transition-colors flex items-center justify-between cursor-pointer ${
                              isSelected
                                ? 'bg-indigo-600 text-white shadow-xs'
                                : 'text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-[#25252D] hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <span>{itemLabel}</span>
                            {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Sustain toggle */}
          <button
            onClick={() => {
              setIsSustainOn(!isSustainOn);
              if (isSustainOn) {
                pianoAudio.stopAll();
                setPressedMidis(new Set());
              }
            }}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer ${
              isSustainOn
                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/50 shadow-xs'
                : 'bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-600 dark:text-gray-400 border border-slate-300 dark:border-[#2E2E38]'
            }`}
            title="Pédale de sustain : maintenir la note"
          >
            <span>Sustain</span>
            {isSustainOn && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />}
          </button>

          {/* Réglages Button & Dropdown */}
          <div className="relative" ref={settingsRef}>
            <button
              type="button"
              onClick={() => {
                setIsSettingsOpen(prev => !prev);
                setShowKeyMenu(false);
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                isSettingsOpen 
                  ? 'bg-blue-600 text-white border-blue-500 shadow-xs' 
                  : 'bg-[#EDF1F5] dark:bg-[#1C1C22] hover:bg-slate-200 dark:hover:bg-[#282832] text-slate-700 dark:text-gray-300 border-slate-300 dark:border-[#2E2E38]'
              }`}
              title="Réglages du piano"
              aria-expanded={isSettingsOpen}
              aria-haspopup="true"
            >
              <Sliders className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Réglages</span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-600 dark:text-gray-400 transition-transform duration-150 ${isSettingsOpen ? 'rotate-180 text-slate-900 dark:text-white' : ''}`} />
            </button>

            {isSettingsOpen && (
              <div 
                className="absolute right-0 top-full mt-1.5 w-72 sm:w-80 max-h-[min(340px,65vh)] overflow-y-auto bg-slate-50 dark:bg-[#141418] border border-slate-300 dark:border-[#2D2D36] rounded-2xl shadow-2xl p-3.5 z-50 animate-in fade-in zoom-in-95 duration-100 flex flex-col gap-3.5 custom-scrollbar"
              >
                {/* 1. Octaves count */}
                <div>
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 mb-1.5 flex items-center justify-between">
                    <span>Nombre d'octaves</span>
                    <span className="text-blue-600 dark:text-blue-400 font-mono text-xs">{numOctaves} {numOctaves > 1 ? 'octaves' : 'octave'}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 bg-[#EDF1F5] dark:bg-[#1A1A20] p-1 rounded-xl border border-slate-300 dark:border-[#2A2A34]">
                    {[1, 2, 3, 4].map(n => (
                      <button
                        key={`set-oct-${n}`}
                        type="button"
                        onClick={() => {
                          setNumOctaves(n);
                          if (baseOctave + n > 7) {
                            setBaseOctave(Math.max(1, 8 - n));
                          }
                        }}
                        className={`py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer text-center ${
                          numOctaves === n
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-[#252530]'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Son du clavier */}
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 mb-1.5 block">
                    Son du clavier
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTimbre('acoustic')}
                      className={`py-1.5 px-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer text-center ${
                        timbre === 'acoustic'
                          ? 'bg-blue-600/20 text-blue-700 dark:text-blue-300 border-blue-500/50'
                          : 'bg-[#EDF1F5] dark:bg-[#1A1A20] text-slate-600 dark:text-gray-400 border-slate-300 dark:border-[#2A2A34] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Piano acoustique
                    </button>
                    <button
                      type="button"
                      onClick={() => setTimbre('pure')}
                      className={`py-1.5 px-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer text-center ${
                        timbre === 'pure'
                          ? 'bg-blue-600/20 text-blue-700 dark:text-blue-300 border-blue-500/50'
                          : 'bg-[#EDF1F5] dark:bg-[#1A1A20] text-slate-600 dark:text-gray-400 border-slate-300 dark:border-[#2A2A34] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Diapason pur
                    </button>
                  </div>
                </div>

                {/* 3. Affichage des notes (identique au réglage Notation d'un chant) */}
                <div>
                  <label
                    htmlFor="select-piano-note-display"
                    className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 mb-1.5 block"
                  >
                    Affichage des notes
                  </label>
                  <AppSelect
                    id="select-piano-note-display"
                    value={pianoNoteDisplay}
                    onChange={(val) => void setPianoNoteDisplay(val as PianoNoteDisplayMode)}
                    ariaLabel="Affichage des notes"
                    options={PIANO_DISPLAY_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: opt.label
                    }))}
                    triggerClassName="w-full h-8 bg-[#EDF1F5] dark:bg-[#1A1A20] border border-slate-300 dark:border-[#2A2A34] hover:border-blue-500/60 rounded-xl px-3 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>

                {/* 4. Tonalité active */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-300 dark:border-[#262632]">
                  <div className="flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span className="text-xs font-medium text-slate-700 dark:text-gray-300">Tonalité</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSettingsOpen(false);
                      setShowKeyMenu(true);
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#EDF1F5] dark:bg-[#1A1A20] hover:bg-slate-200 dark:hover:bg-[#252530] text-blue-600 dark:text-blue-400 border border-slate-300 dark:border-[#2A2A34] cursor-pointer"
                  >
                    {currentKeyDisplay}
                  </button>
                </div>

                {/* 5. Volume */}
                <div className="flex items-center gap-2 pt-2 border-t border-slate-300 dark:border-[#262632]">
                  <button
                    type="button"
                    onClick={() => setIsMuted(prev => !prev)}
                    className="p-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1A1A20] hover:bg-slate-200 dark:hover:bg-[#252530] text-slate-700 dark:text-gray-300 border border-slate-300 dark:border-[#2A2A34] cursor-pointer"
                    title={isMuted ? 'Rétablir le son' : 'Couper le son'}
                  >
                    {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      setVolume(v);
                      if (isMuted && v > 0) setIsMuted(false);
                    }}
                    className="flex-1 accent-blue-500 cursor-pointer h-1.5 bg-[#EDF1F5] dark:bg-[#252530] rounded-lg"
                  />
                  <span className="text-[11px] font-mono text-slate-600 dark:text-gray-400 w-8 text-right">
                    {isMuted ? '0%' : `${Math.round(volume * 100)}%`}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Close button */}
          <button
            type="button"
            aria-label="Fermer le piano"
            onClick={() => setIsPianoOpen(false)}
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 rounded-xl sm:rounded-md bg-[#EDF1F5] dark:bg-[#1F1F24] hover:bg-rose-100 dark:hover:bg-rose-900/30 text-slate-700 dark:text-gray-300 hover:text-rose-800 dark:hover:text-rose-300 border border-slate-300 dark:border-[#333] hover:border-rose-500/40 inline-flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 cursor-pointer ml-1"
            title="Fermer le piano"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* 3. Readout & Info strip */}
      <div className="shrink-0 px-4 py-1.5 bg-white dark:bg-[#0F0F13] border-b border-slate-200 dark:border-[#1C1C24] flex items-center justify-between text-xs text-slate-700 dark:text-gray-300 font-mono">
        <div className="flex items-center gap-2 truncate">
          <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
          <span className="text-slate-900 dark:text-white font-medium truncate">{readoutText}</span>
        </div>

        {selectedRoot !== null && (
          <div className="hidden sm:flex items-center gap-3 text-[11px] text-slate-600 dark:text-gray-400">
            <span className="flex items-center gap-1 text-amber-700 dark:text-amber-300 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" />
              Fondamentale
            </span>
            <span className="flex items-center gap-1 text-blue-700 dark:text-blue-300 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 inline-block" />
              Notes de la tonalité
            </span>
          </div>
        )}
      </div>

      {/* 4. Fullscreen Piano Keyboard Viewport */}
      <div className="flex-1 w-full h-full min-h-0 relative flex flex-col items-stretch justify-stretch p-1 sm:p-2 bg-[#F4F6F9] dark:bg-[#09090B] overflow-hidden rounded-b-2xl">
        <div className="relative w-full h-full select-none flex items-stretch">
          {/* White Keys Row (fills 100% of height) */}
          <div className="w-full h-full flex items-stretch">
            {keyboardKeys.whiteKeys.map((key) => {
              const isPressed = pressedMidis.has(key.midi);
              const isInTonality = tonalityNotes.pitchClasses.has(key.pitch);
              const isRoot = tonalityNotes.rootPitch === key.pitch;

              return (
                <div
                  key={key.midi}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    isPointerDownRef.current = true;
                    handleNoteStart(key.midi);
                  }}
                  onPointerUp={(e) => {
                    e.preventDefault();
                    handleNoteStop(key.midi);
                  }}
                  onPointerEnter={(e) => {
                    if (isPointerDownRef.current) {
                      e.preventDefault();
                      handleNoteStart(key.midi);
                    }
                  }}
                  onPointerLeave={(e) => {
                    if (isPointerDownRef.current) {
                      e.preventDefault();
                      handleNoteStop(key.midi);
                    }
                  }}
                  className={`flex-1 h-full border-r last:border-r-0 border-gray-400/40 rounded-b-md sm:rounded-b-xl flex flex-col justify-end items-center pb-3 sm:pb-5 transition-all cursor-pointer relative shadow-md active:scale-y-[0.99] origin-top select-none touch-none ${
                    isPressed
                      ? 'bg-blue-100 text-blue-900 border-blue-500 translate-y-0.5 shadow-inner'
                      : isInTonality
                        ? isRoot
                          ? 'bg-amber-50 text-amber-950 ring-2 ring-inset ring-amber-400 font-bold'
                          : 'bg-blue-50/95 text-blue-950 ring-1 ring-inset ring-blue-300'
                        : 'bg-gradient-to-b from-gray-100 via-white to-gray-50 text-gray-800 hover:from-white hover:to-gray-100'
                  }`}
                >
                  {/* Tonality / Scale dot indicator */}
                  {isInTonality && (
                    <div className="absolute top-2 sm:top-3 flex flex-col items-center">
                      <span className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full ${isRoot ? 'bg-amber-500 shadow-md ring-2 ring-amber-300' : 'bg-blue-500 shadow-sm'}`} />
                    </div>
                  )}

                  {/* Key Note Label */}
                  {pianoNoteDisplay !== 'none' && (
                    <div className="text-center pointer-events-none select-none">
                      <span className={`block font-bold text-xs sm:text-base leading-none ${isPressed ? 'text-blue-900' : isRoot ? 'text-amber-900 font-extrabold' : 'text-gray-900'}`}>
                        {formatPianoKeyLabel(key.pitch, pianoNoteDisplay, selectedRoot, selectedScaleId)}
                      </span>
                      <span className="text-[10px] sm:text-xs text-gray-500 font-mono leading-tight mt-0.5">
                        {key.octave}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Black Keys Layer (spans 62% height of the keyboard) */}
          {keyboardKeys.blackKeys.map((key) => {
            const isPressed = pressedMidis.has(key.midi);
            const isInTonality = tonalityNotes.pitchClasses.has(key.pitch);
            const isRoot = tonalityNotes.rootPitch === key.pitch;
            const totalWhite = keyboardKeys.totalWhiteCount;

            const leftPercent = ((key.whiteIndexBefore + 1) / totalWhite) * 100;
            const widthPercent = (1 / totalWhite) * 64;

            return (
              <div
                key={key.midi}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  isPointerDownRef.current = true;
                  handleNoteStart(key.midi);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  handleNoteStop(key.midi);
                }}
                onPointerEnter={(e) => {
                  if (isPointerDownRef.current) {
                    e.stopPropagation();
                    e.preventDefault();
                    handleNoteStart(key.midi);
                  }
                }}
                onPointerLeave={(e) => {
                  if (isPointerDownRef.current) {
                    e.stopPropagation();
                    e.preventDefault();
                    handleNoteStop(key.midi);
                  }
                }}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: `${leftPercent}%`,
                  width: `${widthPercent}%`,
                  height: '62%',
                  transform: 'translateX(-50%)',
                  zIndex: 20
                }}
                className={`rounded-b-md sm:rounded-b-lg flex flex-col justify-end items-center pb-2 sm:pb-3.5 transition-all cursor-pointer shadow-xl active:scale-y-[0.99] origin-top select-none touch-none ${
                  isPressed
                    ? 'bg-blue-600 text-white ring-2 ring-blue-300 translate-y-0.5 shadow-blue-500/30'
                    : isInTonality
                      ? isRoot
                        ? 'bg-amber-600 text-white ring-2 ring-amber-300 font-bold'
                        : 'bg-[#EDF1F5] dark:bg-[#26283C] text-blue-700 dark:text-blue-200 ring-1 ring-blue-400'
                      : 'bg-gradient-to-b from-slate-100 dark:from-[#101014] to-white dark:to-[#1E1E24] hover:bg-slate-200 dark:hover:to-[#2A2A32] text-slate-700 dark:text-gray-300 border-x border-b border-black'
                }`}
              >
                {/* Tonality indicator for black key */}
                {isInTonality && (
                  <div className="absolute top-2 flex flex-col items-center">
                    <span className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full ${isRoot ? 'bg-amber-300 shadow-md ring-1 ring-white' : 'bg-blue-400'}`} />
                  </div>
                )}

                {/* Black key label */}
                {pianoNoteDisplay !== 'none' && (
                  <span className="text-[10px] sm:text-xs font-bold tracking-tight pointer-events-none select-none">
                    {formatPianoKeyLabel(key.pitch, pianoNoteDisplay, selectedRoot, selectedScaleId)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
