import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MODAL_BACKDROP_MOTION, SHEET_PANEL_MOTION } from '../utils/motionPresets';
import { 
  X, 
  Play, 
  Pause, 
  Volume2, 
  VolumeX, 
  Plus, 
  Minus, 
  RotateCcw,
  Zap,
  Clock,
  Music,
  ChevronDown,
  Check
} from 'lucide-react';
import { MetronomeIcon } from './MetronomeIcon';
import { useApp } from '../context/AppContext';
import { 
  metronomeAudio, 
  MetronomeSound, 
  MetronomeSubdivision 
} from '../utils/metronomeAudio';
import { metronome } from '../utils/chordUtils';
import { readScopedStoragePref, writeScopedStoragePref } from '../utils/viewPrefsUtils';

export interface SignatureOption {
  label: string;
  beats: number;
  desc: string;
}

export const SIGNATURE_OPTIONS: SignatureOption[] = [
  { label: '2/4', beats: 2, desc: '2 temps (Marche, Polka)' },
  { label: '3/4', beats: 3, desc: '3 temps (Valse, Ballade)' },
  { label: '4/4', beats: 4, desc: '4 temps (Standard Pop, Rock, Culte)' },
  { label: '5/4', beats: 5, desc: '5 temps (Rythme asymétrique)' },
  { label: '6/8', beats: 6, desc: '6 temps (Balancement ternaire)' },
  { label: '7/8', beats: 7, desc: '7 temps (Rythme complexe)' },
  { label: '9/8', beats: 9, desc: '9 temps (Ternaire composé)' },
  { label: '12/8', beats: 12, desc: '12 temps (Blues, Gospel, Soul)' },
];

export interface SubdivisionOption {
  sub: MetronomeSubdivision;
  label: string;
  notation: string;
  desc: string;
}

export const SUBDIVISION_OPTIONS: SubdivisionOption[] = [
  { sub: 1, label: 'Noires', notation: '♩', desc: '' },
  { sub: 2, label: 'Croches', notation: '♪♪', desc: '' },
  { sub: 3, label: 'Triolets', notation: '³♪', desc: '' },
  { sub: 4, label: 'Doubles', notation: '♬', desc: '' },
];

export interface SoundOption {
  id: MetronomeSound;
  label: string;
  icon: string;
  desc: string;
}

export const SOUND_OPTIONS: SoundOption[] = [
  { id: 'woodblock', label: 'Woodblock', icon: '🪵', desc: 'Bois naturel classique, doux et percutant' },
  { id: 'digital', label: 'Digital', icon: '⚡', desc: 'Bip électronique moderne à haute clarté' },
  { id: 'mechanical', label: 'Mécanique', icon: '⚙️', desc: 'Tic-tac acoustique vintage de studio' },
  { id: 'diapason', label: 'Diapason', icon: '🔔', desc: 'Onde sinusoïdale pure et harmonique' },
];

const TIME_SIGNATURE_PRESETS = SIGNATURE_OPTIONS;

export const MetronomePopup: React.FC = () => {
  const { isMetronomeOpen, setIsMetronomeOpen, currentUser, isGuest } = useApp();
  const prefUid = !isGuest ? currentUser?.uid || null : null;

  const [isPlaying, setIsPlaying] = useState<boolean>(() => metronomeAudio.getState().isPlaying);
  const [bpm, setBpm] = useState<number>(() => metronomeAudio.getState().bpm);
  const [beatsPerMeasure, setBeatsPerMeasure] = useState<number>(() => metronomeAudio.getState().beatsPerMeasure);
  const [subdivision, setSubdivision] = useState<MetronomeSubdivision>(() => metronomeAudio.getState().subdivision);
  const [sound, setSound] = useState<MetronomeSound>(() => metronomeAudio.getState().sound);
  const [volume, setVolume] = useState<number>(() => metronomeAudio.getState().volume);
  const [isMuted, setIsMuted] = useState<boolean>(() => metronomeAudio.getState().isMuted);

  // Active beat animation state
  const [activeBeat, setActiveBeat] = useState<number>(-1);
  const [isAccentBeat, setIsAccentBeat] = useState<boolean>(false);
  const [activeSubBeat, setActiveSubBeat] = useState<number>(0);
  const [enableScreenFlash, setEnableScreenFlash] = useState<boolean>(() => {
    return readScopedStoragePref('songbook_standalone_metronome_flash', prefUid) === 'true';
  });
  const [flashActive, setFlashActive] = useState<boolean>(false);
  const loadedFlashScopeRef = useRef<string>(prefUid || 'guest');

  useEffect(() => {
    const scope = prefUid || 'guest';
    if (loadedFlashScopeRef.current !== scope) {
      loadedFlashScopeRef.current = scope;
      setEnableScreenFlash(readScopedStoragePref('songbook_standalone_metronome_flash', prefUid) === 'true');
      return;
    }
    writeScopedStoragePref('songbook_standalone_metronome_flash', prefUid, enableScreenFlash ? 'true' : 'false');
  }, [prefUid, enableScreenFlash]);

  // Tap tempo state
  const tapTimesRef = useRef<number[]>([]);
  const [tapFeedback, setTapFeedback] = useState<string | null>(null);
  const tapFeedbackTimerRef = useRef<number | null>(null);

  // Dropdown states for signature, subdivision, and sound
  const [activeDropdown, setActiveDropdown] = useState<'signature' | 'subdivision' | 'sound' | null>(null);
  const dropdownContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownContainerRef.current && !dropdownContainerRef.current.contains(e.target as Node)) {
        setActiveDropdown(null);
      }
    };
    if (activeDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [activeDropdown]);

  // Sync state from engine
  useEffect(() => {
    const unsubState = metronomeAudio.subscribeState((st) => {
      setIsPlaying(st.isPlaying);
      setBpm(st.bpm);
      setBeatsPerMeasure(st.beatsPerMeasure);
      setSubdivision(st.subdivision);
      setSound(st.sound);
      setVolume(st.volume);
      setIsMuted(st.isMuted);
    });

    const unsubBeats = metronomeAudio.subscribe((beat, isAccent, sub) => {
      setActiveBeat(beat);
      setIsAccentBeat(isAccent);
      setActiveSubBeat(sub);

      if (enableScreenFlash && sub === 0) {
        setFlashActive(true);
        window.setTimeout(() => setFlashActive(false), 70);
      }
    });

    return () => {
      unsubState();
      unsubBeats();
    };
  }, [enableScreenFlash]);

  // Handle play / stop
  const togglePlay = useCallback(() => {
    if (isPlaying) {
      metronomeAudio.stop();
      setActiveBeat(-1);
    } else {
      // Si le métronome du chant en mode scène était actif, l'arrêter pour éviter tout double clic
      if (metronome.getIsPlaying()) {
        metronome.stop();
      }
      metronomeAudio.start(bpm, beatsPerMeasure);
    }
  }, [isPlaying, bpm, beatsPerMeasure]);

  // Adjust BPM
  const handleBpmChange = useCallback((newBpm: number) => {
    const clamped = Math.max(30, Math.min(300, Math.round(newBpm)));
    setBpm(clamped);
    metronomeAudio.setBpm(clamped);
  }, []);

  const handleBpmStep = useCallback((delta: number) => {
    handleBpmChange(bpm + delta);
  }, [bpm, handleBpmChange]);

  // Change signature
  const handleBeatsChange = useCallback((beats: number) => {
    setBeatsPerMeasure(beats);
    metronomeAudio.setBeatsPerMeasure(beats);
  }, []);

  // Change subdivision
  const handleSubdivisionChange = useCallback((sub: MetronomeSubdivision) => {
    setSubdivision(sub);
    metronomeAudio.setSubdivision(sub);
  }, []);

  // Change sound
  const handleSoundChange = useCallback((s: MetronomeSound) => {
    setSound(s);
    metronomeAudio.setSound(s);
  }, []);

  // Volume
  const handleVolumeChange = useCallback((v: number) => {
    setVolume(v);
    metronomeAudio.setVolume(v);
  }, []);

  // Mute
  const handleToggleMute = useCallback(() => {
    const next = !isMuted;
    setIsMuted(next);
    metronomeAudio.setMuted(next);
  }, [isMuted]);

  // Tap Tempo logic
  const handleTap = useCallback(() => {
    const now = performance.now();
    const taps = tapTimesRef.current;

    // Reset if last tap was more than 2.5s ago
    if (taps.length > 0 && now - taps[taps.length - 1] > 2500) {
      tapTimesRef.current = [];
    }

    tapTimesRef.current.push(now);

    // Keep only last 6 taps for responsive average
    if (tapTimesRef.current.length > 6) {
      tapTimesRef.current.shift();
    }

    const currentTaps = tapTimesRef.current;
    if (currentTaps.length >= 2) {
      const intervals: number[] = [];
      for (let i = 1; i < currentTaps.length; i++) {
        intervals.push(currentTaps[i] - currentTaps[i - 1]);
      }
      const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const calculatedBpm = Math.round(60000 / avgInterval);

      if (calculatedBpm >= 30 && calculatedBpm <= 300) {
        handleBpmChange(calculatedBpm);
        setTapFeedback(`${calculatedBpm} BPM (${currentTaps.length} taps)`);
      }
    } else {
      setTapFeedback('Tapez à nouveau...');
    }

    if (tapFeedbackTimerRef.current) {
      window.clearTimeout(tapFeedbackTimerRef.current);
    }
    tapFeedbackTimerRef.current = window.setTimeout(() => {
      setTapFeedback(null);
    }, 2000);
  }, [handleBpmChange]);

  // Keyboard shortcut listener
  useEffect(() => {
    if (!isMetronomeOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is typing in an input
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        handleBpmStep(e.shiftKey ? 5 : 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        handleBpmStep(e.shiftKey ? -5 : -1);
      } else if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        if (activeDropdown) {
          setActiveDropdown(null);
        } else {
          setIsMetronomeOpen(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMetronomeOpen, activeDropdown, togglePlay, handleBpmStep, setIsMetronomeOpen]);

  const currentSignature = SIGNATURE_OPTIONS.find(s => s.beats === beatsPerMeasure) || {
    label: `${beatsPerMeasure}/4`,
    beats: beatsPerMeasure,
    desc: `${beatsPerMeasure} temps / mesure`
  };

  const currentSubdivision = SUBDIVISION_OPTIONS.find(s => s.sub === subdivision) || SUBDIVISION_OPTIONS[0];

  const currentSound = SOUND_OPTIONS.find(s => s.id === sound) || SOUND_OPTIONS[0];

  return (
    <AnimatePresence>
      {isMetronomeOpen && (
        <motion.div
          initial={MODAL_BACKDROP_MOTION.initial}
          animate={MODAL_BACKDROP_MOTION.animate}
          exit={MODAL_BACKDROP_MOTION.exit}
          transition={MODAL_BACKDROP_MOTION.transition}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs select-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsMetronomeOpen(false);
            }
          }}
        >
          <motion.div
            initial={SHEET_PANEL_MOTION.initial}
            animate={SHEET_PANEL_MOTION.animate}
            exit={SHEET_PANEL_MOTION.exit}
            transition={SHEET_PANEL_MOTION.transition}
            className={`w-full sm:max-w-lg bg-slate-50 dark:bg-[#141416] border ${
              flashActive ? 'border-amber-400 shadow-amber-500/20' : 'border-slate-300 dark:border-[#2B2B30]'
            } rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-[#E0E0E0] transition-colors`}
            role="dialog"
            aria-modal="true"
            aria-label="Métronome"
          >
        {/* Header Bar */}
        <div className="px-4 py-2.5 bg-white dark:bg-[#18181B] border-b border-slate-200 dark:border-[#26262B] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <div className={`p-1.5 rounded-md border ${isPlaying ? 'bg-blue-600/15 border-blue-500/35 text-blue-700 dark:text-blue-400' : 'bg-slate-100 dark:bg-[#222] border-slate-200 dark:border-[#32323A] text-slate-600 dark:text-gray-400'}`}>
              <MetronomeIcon className="w-4 h-4" />
            </div>
            <div>
              <span className="text-sm font-bold text-slate-900 dark:text-white tracking-wide">Métronome</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Flash Screen Toggle Button */}
            <button
              type="button"
              aria-pressed={enableScreenFlash}
              onClick={() => setEnableScreenFlash(prev => !prev)}
              className={`min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 px-2.5 sm:px-2 py-1.5 rounded-xl sm:rounded-md border transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 cursor-pointer flex items-center justify-center gap-1.5 ${
                enableScreenFlash 
                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/50 shadow-xs' 
                  : 'bg-[#EDF1F5] dark:bg-[#1F1F24] hover:bg-slate-200 dark:hover:bg-[#28282F] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white border-slate-300 dark:border-[#333]'
              }`}
              title={enableScreenFlash ? "Désactiver le flash visuel de l'écran" : "Activer le flash visuel de l'écran à chaque temps"}
              aria-label="Flash visuel"
            >
              <Zap className={`w-4 h-4 ${enableScreenFlash ? 'text-amber-600 dark:text-amber-400 fill-amber-400' : 'text-slate-700 dark:text-gray-300'}`} />
              <span className="text-[11px] font-semibold hidden sm:inline">
                {enableScreenFlash ? 'Flash On' : 'Flash'}
              </span>
            </button>

            {/* Volume & Mute */}
            <button
              type="button"
              aria-pressed={isMuted}
              aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
              onClick={handleToggleMute}
              className={`min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 rounded-xl sm:rounded-md border inline-flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer ${
                isMuted 
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/45' 
                  : 'bg-[#EDF1F5] dark:bg-[#1F1F24] hover:bg-slate-200 dark:hover:bg-[#28282F] text-slate-700 dark:text-gray-200 border-slate-300 dark:border-[#333]'
              }`}
              title={isMuted ? 'Activer le son' : 'Couper le son'}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
            </button>

            {/* Close */}
            <button
              type="button"
              aria-label="Fermer le métronome"
              onClick={() => setIsMetronomeOpen(false)}
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 rounded-xl sm:rounded-md bg-[#EDF1F5] dark:bg-[#1F1F24] hover:bg-rose-100 dark:hover:bg-rose-900/30 text-slate-700 dark:text-gray-300 hover:text-rose-800 dark:hover:text-rose-300 border border-slate-300 dark:border-[#333] hover:border-rose-500/40 inline-flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 cursor-pointer"
              title="Fermer le métronome"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Content Area - Sans barre de défilement ni scroll */}
        <div className="p-4 sm:p-5 flex flex-col gap-3.5 sm:gap-4 overflow-visible">
          
          {/* Visual Beat Indicator Dots */}
          <div className="bg-white dark:bg-[#0F0F12] border border-slate-200 dark:border-[#222226] rounded-xl p-3 sm:p-4 flex flex-col items-center justify-center">
            <div className="flex items-center justify-center gap-2 sm:gap-3 flex-wrap">
              {Array.from({ length: beatsPerMeasure }).map((_, index) => {
                const isCurrent = isPlaying && activeBeat === index;
                const isDownbeat = index === 0;

                return (
                  <div
                    key={index}
                    className={`relative flex flex-col items-center justify-center transition-all duration-75 ${
                      isDownbeat ? 'w-10 h-10 sm:w-12 sm:h-12' : 'w-8 h-8 sm:w-10 sm:h-10'
                    }`}
                  >
                    <div
                      className={`w-full h-full rounded-full flex items-center justify-center font-bold text-xs sm:text-sm transition-all duration-75 ${
                        isCurrent
                          ? isDownbeat
                            ? 'bg-amber-400 text-black scale-110 shadow-lg shadow-amber-400/50 ring-2 ring-amber-300'
                            : 'bg-blue-500 text-white scale-110 shadow-lg shadow-blue-500/50 ring-2 ring-blue-300'
                          : isDownbeat
                          ? 'bg-[#EDF1F5] dark:bg-[#25252B] text-amber-800 dark:text-amber-300 border border-amber-500/45'
                          : 'bg-[#EDF1F5] dark:bg-[#1C1C20] text-slate-600 dark:text-gray-400 border border-slate-300 dark:border-[#2C2C32]'
                      }`}
                    >
                      {index + 1}
                    </div>

                    {/* Subdivisions dots if active */}
                    {subdivision > 1 && isCurrent && (
                      <div className="absolute -bottom-2 flex gap-0.5">
                        {Array.from({ length: subdivision }).map((_, sIdx) => (
                          <div
                            key={sIdx}
                            className={`w-1 h-1 rounded-full transition-colors ${
                              activeSubBeat === sIdx ? 'bg-blue-600 dark:bg-white' : 'bg-slate-400 dark:bg-gray-600'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Huge BPM display & adjustment buttons */}
          <div className="flex flex-col items-center justify-center gap-1">
            <div className="flex items-center justify-center gap-3">
              {/* Decrement buttons */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleBpmStep(-5)}
                  className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 px-2.5 sm:px-2 py-1.5 rounded-xl sm:rounded-lg bg-white dark:bg-[#1B1B1F] hover:bg-slate-200 dark:hover:bg-[#26262B] text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#2F2F36] text-xs font-semibold transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                  title="-5 BPM"
                  aria-label="Diminuer de 5 BPM"
                >
                  -5
                </button>
                <button
                  type="button"
                  onClick={() => handleBpmStep(-1)}
                  className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 rounded-xl sm:rounded-lg bg-white dark:bg-[#1B1B1F] hover:bg-slate-200 dark:hover:bg-[#26262B] text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#2F2F36] inline-flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                  title="-1 BPM"
                  aria-label="Diminuer de 1 BPM"
                >
                  <Minus className="w-4 h-4" />
                </button>
              </div>

              {/* Large BPM number */}
              <div className="flex flex-col items-center px-2 sm:px-4 py-1 min-w-[100px] sm:min-w-[130px]">
                <span className="text-4xl sm:text-5xl font-black font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
                  {bpm}
                </span>
                <span className="text-[11px] font-semibold text-slate-600 dark:text-gray-400 uppercase tracking-widest mt-1">
                  BPM
                </span>
              </div>

              {/* Increment buttons */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleBpmStep(1)}
                  className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2 rounded-xl sm:rounded-lg bg-white dark:bg-[#1B1B1F] hover:bg-slate-200 dark:hover:bg-[#26262B] text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#2F2F36] inline-flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                  title="+1 BPM"
                  aria-label="Augmenter de 1 BPM"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleBpmStep(5)}
                  className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 px-2.5 sm:px-2 py-1.5 rounded-xl sm:rounded-lg bg-white dark:bg-[#1B1B1F] hover:bg-slate-200 dark:hover:bg-[#26262B] text-slate-800 dark:text-gray-200 border border-slate-300 dark:border-[#2F2F36] text-xs font-semibold transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
                  title="+5 BPM"
                  aria-label="Augmenter de 5 BPM"
                >
                  +5
                </button>
              </div>
            </div>

            {/* Slider */}
            <div className="w-full mt-2 px-1">
              <input
                type="range"
                min={30}
                max={260}
                value={bpm}
                aria-label="Régler le tempo en BPM"
                onChange={(e) => handleBpmChange(Number(e.target.value))}
                className="w-full h-2.5 bg-slate-200 dark:bg-[#232328] rounded-lg appearance-none cursor-pointer accent-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
              />
              <div className="flex justify-between text-[10px] font-mono text-slate-600 dark:text-gray-400 mt-1">
                <span>30</span>
                <span>80</span>
                <span>120</span>
                <span>160</span>
                <span>200</span>
                <span>260</span>
              </div>
            </div>
          </div>

          {/* Play/Stop and Tap Tempo Actions */}
          <div className="grid grid-cols-2 gap-3 mt-1">
            {/* Big Play / Stop Button */}
            <button
              type="button"
              onClick={togglePlay}
              className={`min-h-[48px] flex items-center justify-center gap-2 py-3 rounded-xl border font-bold text-sm transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 cursor-pointer shadow-lg ${
                isPlaying
                  ? 'bg-rose-600 hover:bg-rose-500 border-rose-500 text-white shadow-rose-900/30 focus-visible:ring-rose-500/60'
                  : 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white shadow-blue-900/30 focus-visible:ring-blue-500/60'
              }`}
            >
              {isPlaying ? (
                <>
                  <Pause className="w-5 h-5 fill-current" />
                  <span>Arrêter</span>
                </>
              ) : (
                <>
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                  <span>Démarrer</span>
                </>
              )}
            </button>

            {/* Tap Tempo Button */}
            <button
              type="button"
              onClick={handleTap}
              className="min-h-[48px] flex flex-col items-center justify-center py-2.5 rounded-xl bg-white dark:bg-[#1D1D22] hover:bg-slate-100 dark:hover:bg-[#26262D] text-slate-800 dark:text-gray-200 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-[#33333C] transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
            >
              <span className="font-bold text-xs uppercase tracking-wider">Tap Tempo</span>
              <span className="text-[10px] text-blue-700 dark:text-blue-400 font-mono mt-0.5 truncate max-w-full px-2">
                {tapFeedback || 'Tapez en rythme'}
              </span>
            </button>
          </div>

          {/* Advanced Controls Toolbar - Grille de 3 éléments avec uniquement les textes utiles */}
          <div ref={dropdownContainerRef} className="grid grid-cols-3 gap-2 bg-white dark:bg-[#101014] border border-slate-200 dark:border-[#222228] rounded-xl p-2.5 sm:p-3 text-xs">
            {/* 1. Mesure */}
            <div className="relative">
              <div className="flex items-center gap-1.5 mb-1.5 text-[11px] font-semibold text-slate-700 dark:text-gray-300">
                <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="truncate">Mesure</span>
              </div>

              <button
                type="button"
                onClick={() => setActiveDropdown(prev => prev === 'signature' ? null : 'signature')}
                className={`w-full min-h-[44px] sm:min-h-0 flex items-center justify-between px-2.5 py-2 rounded-xl sm:rounded-lg border text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer ${
                  activeDropdown === 'signature'
                    ? 'bg-[#EDF1F5] dark:bg-[#181822] border-blue-500 ring-2 ring-blue-500/25 text-slate-900 dark:text-white'
                    : 'bg-slate-50 dark:bg-[#141418] hover:bg-slate-200/70 dark:hover:bg-[#1A1A22] border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200'
                }`}
                aria-expanded={activeDropdown === 'signature'}
                aria-haspopup="listbox"
                aria-label="Sélectionner la mesure"
              >
                <span className="font-mono font-bold text-blue-700 dark:text-blue-400 text-xs truncate">
                  {currentSignature.label}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-600 dark:text-gray-400 shrink-0 transition-transform duration-200 ${activeDropdown === 'signature' ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''}`} />
              </button>

              {activeDropdown === 'signature' && (
                <div 
                  role="listbox"
                  aria-label="Mesures disponibles"
                  className="absolute left-0 min-w-full sm:min-w-[128px] bottom-full mb-1.5 z-40 bg-slate-50 dark:bg-[#141418] border border-slate-300 dark:border-[#2B2B36] rounded-xl shadow-2xl p-1.5 max-h-56 overflow-y-auto custom-scrollbar space-y-1 animate-in fade-in zoom-in-95 duration-100"
                >
                  {SIGNATURE_OPTIONS.map((sig) => {
                    const isSelected = beatsPerMeasure === sig.beats;
                    return (
                      <button
                        key={sig.label}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          handleBeatsChange(sig.beats);
                          setActiveDropdown(null);
                        }}
                        className={`w-full min-h-[40px] sm:min-h-0 flex items-center justify-between px-2.5 py-2 sm:py-1.5 rounded-lg border text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer text-left ${
                          isSelected
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold border-blue-400/70 dark:border-blue-500/60 shadow-xs'
                            : 'bg-white dark:bg-[#101014] text-slate-800 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#1E1E28] border-slate-200/80 dark:border-[#262630] hover:border-slate-300 dark:hover:border-[#343442]'
                        }`}
                      >
                        <span className="font-mono font-bold">{sig.label}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 ml-1.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Subdivision */}
            <div className="relative">
              <div className="flex items-center gap-1.5 mb-1.5 text-[11px] font-semibold text-slate-700 dark:text-gray-300">
                <Music className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="truncate">Subdivision</span>
              </div>

              <button
                type="button"
                onClick={() => setActiveDropdown(prev => prev === 'subdivision' ? null : 'subdivision')}
                className={`w-full min-h-[44px] sm:min-h-0 flex items-center justify-between px-2.5 py-2 rounded-xl sm:rounded-lg border text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 cursor-pointer ${
                  activeDropdown === 'subdivision'
                    ? 'bg-[#EDF1F5] dark:bg-[#181822] border-indigo-500 ring-2 ring-indigo-500/25 text-slate-900 dark:text-white'
                    : 'bg-slate-50 dark:bg-[#141418] hover:bg-slate-200/70 dark:hover:bg-[#1A1A22] border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200'
                }`}
                aria-expanded={activeDropdown === 'subdivision'}
                aria-haspopup="listbox"
                aria-label="Sélectionner la subdivision"
              >
                <div className="flex items-center gap-1.5 truncate">
                  <span className="font-serif font-bold text-indigo-700 dark:text-indigo-400 shrink-0">
                    {currentSubdivision.notation}
                  </span>
                  <span className="text-slate-700 dark:text-gray-300 truncate text-[11px] sm:text-xs">
                    {currentSubdivision.label}
                  </span>
                </div>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-600 dark:text-gray-400 shrink-0 transition-transform duration-200 ${activeDropdown === 'subdivision' ? 'rotate-180 text-indigo-600 dark:text-indigo-400' : ''}`} />
              </button>

              {activeDropdown === 'subdivision' && (
                <div 
                  role="listbox"
                  aria-label="Subdivisions disponibles"
                  className="absolute left-1/2 -translate-x-1/2 min-w-full sm:min-w-[140px] bottom-full mb-1.5 z-40 bg-slate-50 dark:bg-[#141418] border border-slate-300 dark:border-[#2B2B36] rounded-xl shadow-2xl p-1.5 space-y-1 animate-in fade-in zoom-in-95 duration-100"
                >
                  {SUBDIVISION_OPTIONS.map((subItem) => {
                    const isSelected = subdivision === subItem.sub;
                    return (
                      <button
                        key={subItem.sub}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          handleSubdivisionChange(subItem.sub);
                          setActiveDropdown(null);
                        }}
                        className={`w-full min-h-[40px] sm:min-h-0 flex items-center justify-between px-2.5 py-2 sm:py-1.5 rounded-lg border text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 cursor-pointer text-left ${
                          isSelected
                            ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold border-indigo-400/70 dark:border-indigo-500/60 shadow-xs'
                            : 'bg-white dark:bg-[#101014] text-slate-800 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#1E1E28] border-slate-200/80 dark:border-[#262630] hover:border-slate-300 dark:hover:border-[#343442]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-serif font-bold text-indigo-700 dark:text-indigo-400 w-5 text-center">
                            {subItem.notation}
                          </span>
                          <span>{subItem.label}</span>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 ml-1.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. Son */}
            <div className="relative">
              <div className="flex items-center gap-1.5 mb-1.5 text-[11px] font-semibold text-slate-700 dark:text-gray-300">
                <Volume2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="truncate">Son</span>
              </div>

              <button
                type="button"
                onClick={() => setActiveDropdown(prev => prev === 'sound' ? null : 'sound')}
                className={`w-full min-h-[44px] sm:min-h-0 flex items-center justify-between px-2.5 py-2 rounded-xl sm:rounded-lg border text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 cursor-pointer ${
                  activeDropdown === 'sound'
                    ? 'bg-[#EDF1F5] dark:bg-[#181822] border-amber-500 ring-2 ring-amber-500/25 text-slate-900 dark:text-white'
                    : 'bg-slate-50 dark:bg-[#141418] hover:bg-slate-200/70 dark:hover:bg-[#1A1A22] border-slate-300 dark:border-[#2E2E38] text-slate-800 dark:text-gray-200'
                }`}
                aria-expanded={activeDropdown === 'sound'}
                aria-haspopup="listbox"
                aria-label="Sélectionner le son"
              >
                <div className="flex items-center gap-1.5 truncate">
                  <span className="text-sm shrink-0">{currentSound.icon}</span>
                  <span className="text-slate-700 dark:text-gray-300 truncate text-[11px] sm:text-xs">
                    {currentSound.label}
                  </span>
                </div>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-600 dark:text-gray-400 shrink-0 transition-transform duration-200 ${activeDropdown === 'sound' ? 'rotate-180 text-amber-600 dark:text-amber-400' : ''}`} />
              </button>

              {activeDropdown === 'sound' && (
                <div 
                  role="listbox"
                  aria-label="Sons disponibles"
                  className="absolute right-0 min-w-full sm:min-w-[140px] bottom-full mb-1.5 z-40 bg-slate-50 dark:bg-[#141418] border border-slate-300 dark:border-[#2B2B36] rounded-xl shadow-2xl p-1.5 space-y-1 animate-in fade-in zoom-in-95 duration-100"
                >
                  {SOUND_OPTIONS.map((soundItem) => {
                    const isSelected = sound === soundItem.id;
                    return (
                      <button
                        key={soundItem.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          handleSoundChange(soundItem.id);
                          setActiveDropdown(null);
                        }}
                        className={`w-full min-h-[40px] sm:min-h-0 flex items-center justify-between px-2.5 py-2 sm:py-1.5 rounded-lg border text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 cursor-pointer text-left ${
                          isSelected
                            ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-bold border-amber-400/70 dark:border-amber-500/60 shadow-xs'
                            : 'bg-white dark:bg-[#101014] text-slate-800 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-[#1E1E28] border-slate-200/80 dark:border-[#262630] hover:border-slate-300 dark:hover:border-[#343442]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm">{soundItem.icon}</span>
                          <span>{soundItem.label}</span>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 ml-1.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

