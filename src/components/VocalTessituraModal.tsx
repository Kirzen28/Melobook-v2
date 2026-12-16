import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Mic,
  MicOff,
  Music,
  RefreshCw,
  RotateCcw,
  Volume2,
  X
} from 'lucide-react';
import { VocalGender, VocalProfile } from '../types';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../utils/motionPresets';
import { NOTE_NAMES_ANGLO, NOTE_NAMES_LATIN, pianoAudio } from '../utils/pianoAudio';
import { useModalEscape } from '../hooks/useModalEscape';
import {
  DEFAULT_PIANO_OCTAVE_BY_GENDER,
  DetectedPitchInfo,
  autoCorrelateVocalPitch,
  buildVocalProfile,
  classifyVocalRange,
  formatMidiNoteAnglo,
  formatMidiNoteLatin,
  freqToDetectedPitch
} from '../utils/vocalRangeUtils';

interface VocalTessituraModalProps {
  isOpen: boolean;
  memberName: string;
  initialProfile: VocalProfile | null;
  onClose: () => void;
  onApply: (profile: VocalProfile) => void;
}

const WHITE_KEY_OFFSETS = [
  { pitch: 0, anglo: 'C', latin: 'Do' },
  { pitch: 2, anglo: 'D', latin: 'Ré' },
  { pitch: 4, anglo: 'E', latin: 'Mi' },
  { pitch: 5, anglo: 'F', latin: 'Fa' },
  { pitch: 7, anglo: 'G', latin: 'Sol' },
  { pitch: 9, anglo: 'A', latin: 'La' },
  { pitch: 11, anglo: 'B', latin: 'Si' }
];

const BLACK_KEY_OFFSETS = [
  { pitch: 1, anglo: 'C#', latin: 'Do#', whiteIndexBefore: 0 },
  { pitch: 3, anglo: 'D#', latin: 'Ré#', whiteIndexBefore: 1 },
  { pitch: 6, anglo: 'F#', latin: 'Fa#', whiteIndexBefore: 3 },
  { pitch: 8, anglo: 'G#', latin: 'Sol#', whiteIndexBefore: 4 },
  { pitch: 10, anglo: 'A#', latin: 'La#', whiteIndexBefore: 5 }
];

export const VocalTessituraModal: React.FC<VocalTessituraModalProps> = ({
  isOpen,
  memberName,
  initialProfile,
  onClose,
  onApply
}) => {
  const [gender, setGender] = useState<VocalGender>(initialProfile?.gender || 'male');
  const [lowestMidi, setLowestMidi] = useState<number | null>(initialProfile?.lowestMidi ?? null);
  const [highestMidi, setHighestMidi] = useState<number | null>(initialProfile?.highestMidi ?? null);
  const [activeTarget, setActiveTarget] = useState<'low' | 'high'>('low');
  const [baseOctave, setBaseOctave] = useState<number>(
    DEFAULT_PIANO_OCTAVE_BY_GENDER[initialProfile?.gender || 'male']
  );
  const [hasManualOctaveShift, setHasManualOctaveShift] = useState(false);
  const [numOctaves, setNumOctaves] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 2 : 3
  );

  // Active candidate note (from piano key press or live mic)
  const [candidateMidi, setCandidateMidi] = useState<number | null>(null);
  const [candidateSource, setCandidateSource] = useState<'piano' | 'mic' | null>(null);
  const [pressedMidi, setPressedMidi] = useState<number | null>(null);
  const isPointerDownRef = useRef(false);

  // Microphone pitch detection state
  const [isListening, setIsListening] = useState(false);
  const [isRequestingMic, setIsRequestingMic] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [livePitch, setLivePitch] = useState<DetectedPitchInfo | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const smoothedFreqRef = useRef<number | null>(null);

  // Reset modal state each time it opens
  useEffect(() => {
    if (!isOpen) return;
    const initGender: VocalGender = initialProfile?.gender || 'male';
    setGender(initGender);
    setLowestMidi(initialProfile?.lowestMidi ?? null);
    setHighestMidi(initialProfile?.highestMidi ?? null);
    setActiveTarget(initialProfile?.lowestMidi != null && initialProfile?.highestMidi == null ? 'high' : 'low');
    setBaseOctave(DEFAULT_PIANO_OCTAVE_BY_GENDER[initGender]);
    setHasManualOctaveShift(false);
    setCandidateMidi(null);
    setCandidateSource(null);
    setPressedMidi(null);
    setMicError(null);
    setLivePitch(null);
  }, [isOpen, initialProfile]);

  useEffect(() => {
    const handleResize = () => {
      setNumOctaves(window.innerWidth < 640 ? 2 : 3);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const stopListening = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.disconnect();
      } catch {}
      sourceRef.current = null;
    }
    analyserRef.current = null;
    smoothedFreqRef.current = null;
    setIsListening(false);
    setLivePitch(null);
  }, []);

  useModalEscape(isOpen, () => {
    stopListening();
    pianoAudio.stopAll();
    onClose();
  });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopListening();
      pianoAudio.stopAll();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [stopListening]);

  useEffect(() => {
    if (!isOpen) {
      stopListening();
      pianoAudio.stopAll();
    }
  }, [isOpen, stopListening]);

  // Global pointer release for piano drag
  useEffect(() => {
    const handlePointerUp = () => {
      isPointerDownRef.current = false;
      if (pressedMidi !== null) {
        pianoAudio.stopNote(pressedMidi, false, false);
        setPressedMidi(null);
      }
    };
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [pressedMidi]);

  const startListening = async () => {
    try {
      setIsRequestingMic(true);
      setMicError(null);
      pianoAudio.stopAll();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('UNSUPPORTED');
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            autoGainControl: false,
            noiseSuppression: false
          }
        });
      } catch (constraintErr: any) {
        if (
          constraintErr?.name === 'OverconstrainedError' ||
          constraintErr?.name === 'ConstraintNotSatisfiedError'
        ) {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else {
          throw constraintErr;
        }
      }

      if (!isMountedRef.current || !isOpen) {
        stream.getTracks().forEach(t => t.stop());
        setIsRequestingMic(false);
        return;
      }

      streamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = audioCtxRef.current || new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      audioCtxRef.current = ctx;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyserRef.current = analyser;

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);
      sourceRef.current = source;

      setIsListening(true);
      setIsRequestingMic(false);

      const buffer = new Float32Array(analyser.fftSize);
      const tick = () => {
        if (!analyserRef.current || !isMountedRef.current) return;
        analyserRef.current.getFloatTimeDomainData(buffer);
        const rawFreq = autoCorrelateVocalPitch(buffer, ctx.sampleRate);
        if (rawFreq > 0) {
          const prev = smoothedFreqRef.current;
          // Reject sudden octave glitches only smoothly, reset if interval jumps significantly
          const nextFreq =
            prev && Math.abs(Math.log2(rawFreq / prev)) < 0.35
              ? prev * 0.45 + rawFreq * 0.55
              : rawFreq;
          smoothedFreqRef.current = nextFreq;
          const info = freqToDetectedPitch(nextFreq);
          if (info) {
            setLivePitch(info);
            setCandidateMidi(info.midi);
            setCandidateSource('mic');
          }
        }
        animFrameRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (err: any) {
      setIsListening(false);
      setIsRequestingMic(false);
      const errName = err?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setMicError("Accès au microphone refusé. Autorisez le micro dans votre navigateur ou utilisez le piano ci-dessous.");
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setMicError("Aucun microphone détecté. Vous pouvez tester votre voix directement avec le piano.");
      } else if (err?.message === 'UNSUPPORTED') {
        setMicError("Capture micro non supportée sur ce navigateur. Utilisez le piano ci-dessous.");
      } else {
        setMicError("Impossible de démarrer le microphone. Utilisez le piano ou réessayez.");
      }
    }
  };

  const handleGenderChange = (nextGender: VocalGender) => {
    setGender(nextGender);
    if (!hasManualOctaveShift) {
      setBaseOctave(DEFAULT_PIANO_OCTAVE_BY_GENDER[nextGender]);
    }
  };

  const handlePianoKeyDown = useCallback((midi: number) => {
    pianoAudio.setTimbre('acoustic');
    pianoAudio.setVolume(0.75);
    pianoAudio.startNote(midi, 0.85);
    setPressedMidi(midi);
    setCandidateMidi(midi);
    setCandidateSource('piano');
  }, []);

  const handlePianoKeyUp = useCallback((midi: number) => {
    pianoAudio.stopNote(midi, false, false);
    setPressedMidi(prev => (prev === midi ? null : prev));
  }, []);

  const handleValidateCandidate = () => {
    if (candidateMidi === null) return;
    if (activeTarget === 'low') {
      const nextLow = candidateMidi;
      setLowestMidi(nextLow);
      if (highestMidi !== null && nextLow > highestMidi) {
        setHighestMidi(nextLow);
      }
      if (highestMidi === null) {
        setActiveTarget('high');
      }
    } else {
      const nextHigh = candidateMidi;
      setHighestMidi(nextHigh);
      if (lowestMidi !== null && nextHigh < lowestMidi) {
        setLowestMidi(nextHigh);
      }
    }
  };

  const handleResetNotes = () => {
    setLowestMidi(null);
    setHighestMidi(null);
    setCandidateMidi(null);
    setCandidateSource(null);
    setActiveTarget('low');
  };

  const classification = useMemo(
    () => classifyVocalRange(gender, lowestMidi, highestMidi),
    [gender, lowestMidi, highestMidi]
  );

  const builtProfile = useMemo(
    () => buildVocalProfile(gender, lowestMidi, highestMidi),
    [gender, lowestMidi, highestMidi]
  );

  const keyboardKeys = useMemo(() => {
    const whiteKeys: Array<{
      midi: number;
      pitch: number;
      octave: number;
      anglo: string;
      latin: string;
      whiteIndex: number;
    }> = [];
    const blackKeys: Array<{
      midi: number;
      pitch: number;
      octave: number;
      anglo: string;
      latin: string;
      whiteIndexBefore: number;
    }> = [];

    let whiteIdx = 0;
    for (let o = 0; o < numOctaves; o++) {
      const oct = baseOctave + o;
      const octBaseMidi = (oct + 1) * 12;
      WHITE_KEY_OFFSETS.forEach(wk => {
        whiteKeys.push({
          midi: octBaseMidi + wk.pitch,
          pitch: wk.pitch,
          octave: oct,
          anglo: wk.anglo,
          latin: wk.latin,
          whiteIndex: whiteIdx++
        });
      });
      BLACK_KEY_OFFSETS.forEach(bk => {
        blackKeys.push({
          midi: octBaseMidi + bk.pitch,
          pitch: bk.pitch,
          octave: oct,
          anglo: bk.anglo,
          latin: bk.latin,
          whiteIndexBefore: o * 7 + bk.whiteIndexBefore
        });
      });
    }
    return { whiteKeys, blackKeys, totalWhite: whiteKeys.length };
  }, [baseOctave, numOctaves]);

  const isInValidatedRange = (midi: number) =>
    lowestMidi !== null && highestMidi !== null && midi >= lowestMidi && midi <= highestMidi;

  const handleConfirmApply = () => {
    if (!builtProfile) return;
    stopListening();
    pianoAudio.stopAll();
    onApply(builtProfile);
  };

  // Keep candidate note visible in readout
  const candidateDisplay = useMemo(() => {
    if (candidateMidi === null) return null;
    const pc = ((candidateMidi % 12) + 12) % 12;
    const oct = Math.floor(candidateMidi / 12) - 1;
    return {
      latin: `${NOTE_NAMES_LATIN[pc]}${oct}`,
      anglo: `${NOTE_NAMES_ANGLO[pc]}${oct}`,
      freq: livePitch && candidateSource === 'mic' ? livePitch.freq : Math.round(440 * Math.pow(2, (candidateMidi - 69) / 12) * 10) / 10
    };
  }, [candidateMidi, candidateSource, livePitch]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          {...MODAL_BACKDROP_MOTION}
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Testeur de tessiture vocale"
        >
          <motion.div
            {...MODAL_PANEL_MOTION}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-900 dark:text-[#E0E0E0]"
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  Trouver la tessiture de {memberName}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 truncate mt-0.5">
                  Testez au piano ou au microphone puis validez la note la plus basse et la plus haute.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C1C1E] transition-colors cursor-pointer shrink-0"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {/* 1. Gender Selector & Reference Types */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="inline-flex items-center gap-1 bg-[#EDF1F5] dark:bg-[#18181D] p-1 rounded-lg border border-slate-200 dark:border-[#2A2A32] self-start">
                  <button
                    type="button"
                    onClick={() => handleGenderChange('male')}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      gender === 'male'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Voix d’homme
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGenderChange('female')}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      gender === 'female'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Voix de femme
                  </button>
                </div>

                <div className="text-[11px] text-slate-500 dark:text-gray-400">
                  {gender === 'male'
                    ? 'Repères : Basse · Baryton · Ténor'
                    : 'Repères : Alto · Mezzo-soprano · Soprano'}
                </div>
              </div>

              {/* 2. Two-Step Range Bounds (Lowest & Highest) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Lowest note target */}
                <div
                  onClick={() => setActiveTarget('low')}
                  className={`p-3 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    activeTarget === 'low'
                      ? 'bg-blue-600/10 dark:bg-blue-500/10 border-blue-500'
                      : 'bg-[#F8FAFC] dark:bg-[#16161B] border-slate-200 dark:border-[#26262E] hover:border-slate-400'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                      <ArrowDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>1. Note la plus basse</span>
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                      {lowestMidi !== null ? (
                        <span>
                          {formatMidiNoteLatin(lowestMidi)}{' '}
                          <span className="text-slate-500 dark:text-gray-400 font-normal">
                            ({formatMidiNoteAnglo(lowestMidi)})
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-gray-500 font-sans font-normal text-xs">
                          À définir
                        </span>
                      )}
                    </div>
                  </div>

                  {lowestMidi !== null && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        pianoAudio.playNoteOnce(lowestMidi, 0.9);
                      }}
                      className="p-1.5 rounded-md bg-white dark:bg-[#1E1E24] border border-slate-200 dark:border-[#32323C] text-slate-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer shrink-0"
                      title="Réécouter la note basse"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Highest note target */}
                <div
                  onClick={() => setActiveTarget('high')}
                  className={`p-3 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    activeTarget === 'high'
                      ? 'bg-purple-600/10 dark:bg-purple-500/10 border-purple-500'
                      : 'bg-[#F8FAFC] dark:bg-[#16161B] border-slate-200 dark:border-[#26262E] hover:border-slate-400'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-gray-400">
                      <ArrowUp className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                      <span>2. Note la plus haute</span>
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                      {highestMidi !== null ? (
                        <span>
                          {formatMidiNoteLatin(highestMidi)}{' '}
                          <span className="text-slate-500 dark:text-gray-400 font-normal">
                            ({formatMidiNoteAnglo(highestMidi)})
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-gray-500 font-sans font-normal text-xs">
                          Optionnel ou à définir
                        </span>
                      )}
                    </div>
                  </div>

                  {highestMidi !== null && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        pianoAudio.playNoteOnce(highestMidi, 0.9);
                      }}
                      className="p-1.5 rounded-md bg-white dark:bg-[#1E1E24] border border-slate-200 dark:border-[#32323C] text-slate-700 dark:text-gray-300 hover:text-purple-600 dark:hover:text-purple-400 cursor-pointer shrink-0"
                      title="Réécouter la note haute"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* 3. Microphone + Current Note Capture Bar */}
              <div className="p-3 rounded-lg bg-[#F4F6F9] dark:bg-[#15151A] border border-slate-200 dark:border-[#24242C] space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={isListening ? stopListening : startListening}
                      disabled={isRequestingMic}
                      className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isListening
                          ? 'bg-rose-600 hover:bg-rose-500 text-white'
                          : 'bg-blue-600 hover:bg-blue-500 text-white'
                      }`}
                    >
                      {isRequestingMic ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Micro...</span>
                        </>
                      ) : isListening ? (
                        <>
                          <MicOff className="w-3.5 h-3.5" />
                          <span>Arrêter micro</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5" />
                          <span>Capter au micro</span>
                        </>
                      )}
                    </button>

                    <div className="min-w-0">
                      {candidateDisplay ? (
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-white">
                            {candidateDisplay.latin}
                          </span>
                          <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-gray-400">
                            {candidateDisplay.anglo} · {candidateDisplay.freq} Hz
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-gray-400">
                            ({candidateSource === 'mic' ? 'micro' : 'piano'})
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500 dark:text-gray-400">
                          {isListening
                            ? 'Chantez une note tenue...'
                            : 'Touchez le piano ou activez le micro pour détecter votre note.'}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={candidateMidi === null}
                    onClick={handleValidateCandidate}
                    className={`px-3 py-1.5 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                      activeTarget === 'low'
                        ? 'bg-blue-600 hover:bg-blue-500 text-white'
                        : 'bg-purple-600 hover:bg-purple-500 text-white'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {candidateDisplay
                        ? `Valider ${candidateDisplay.latin} (${activeTarget === 'low' ? 'basse' : 'haute'})`
                        : activeTarget === 'low'
                          ? 'Valider note basse'
                          : 'Valider note haute'}
                    </span>
                  </button>
                </div>

                {/* Live tuning cents bar when mic is active */}
                {isListening && (
                  <div className="pt-1">
                    <div className="relative h-2 bg-white dark:bg-[#0D0D10] rounded-full border border-slate-200 dark:border-[#2A2A34] overflow-hidden">
                      <div className="absolute top-0 bottom-0 left-[48%] right-[48%] bg-emerald-500/35" />
                      {livePitch && (
                        <div
                          className={`absolute top-0 bottom-0 w-2 -ml-1 rounded-full transition-all duration-75 ${
                            Math.abs(livePitch.cents) <= 10 ? 'bg-emerald-500' : 'bg-blue-500'
                          }`}
                          style={{ left: `${((livePitch.cents + 50) / 100) * 100}%` }}
                        />
                      )}
                    </div>
                  </div>
                )}

                {micError && (
                  <div className="flex items-start gap-2 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-md px-2.5 py-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{micError}</span>
                  </div>
                )}
              </div>

              {/* 4. Interactive Piano Keyboard */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-slate-700 dark:text-gray-300 font-semibold">
                    <Music className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Piano de référence</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {(lowestMidi !== null || highestMidi !== null) && (
                      <button
                        type="button"
                        onClick={handleResetNotes}
                        className="px-2 py-1 rounded-md text-[11px] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white bg-[#EDF1F5] dark:bg-[#1A1A20] border border-slate-200 dark:border-[#2C2C34] flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Réinitialiser</span>
                      </button>
                    )}

                    <div className="flex items-center gap-0.5 bg-[#EDF1F5] dark:bg-[#1A1A20] border border-slate-200 dark:border-[#2C2C34] rounded-md p-0.5">
                      <button
                        type="button"
                        disabled={baseOctave <= 1}
                        onClick={() => {
                          setHasManualOctaveShift(true);
                          setBaseOctave(prev => Math.max(1, prev - 1));
                        }}
                        className="p-1 rounded text-slate-700 dark:text-gray-300 hover:bg-white dark:hover:bg-[#262630] disabled:opacity-30 cursor-pointer"
                        title="Octave inférieure"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2 font-mono tabular-nums text-[11px] font-bold text-slate-800 dark:text-gray-200">
                        C{baseOctave}–C{baseOctave + numOctaves - 1}
                      </span>
                      <button
                        type="button"
                        disabled={baseOctave >= 7 - numOctaves}
                        onClick={() => {
                          setHasManualOctaveShift(true);
                          setBaseOctave(prev => Math.min(7 - numOctaves, prev + 1));
                        }}
                        className="p-1 rounded text-slate-700 dark:text-gray-300 hover:bg-white dark:hover:bg-[#262630] disabled:opacity-30 cursor-pointer"
                        title="Octave supérieure"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="h-36 sm:h-44 w-full bg-[#E5E9F0] dark:bg-[#09090B] border border-slate-300 dark:border-[#2A2A32] rounded-lg p-1.5 select-none touch-none">
                  <div className="relative w-full h-full flex items-stretch">
                    {/* White Keys */}
                    <div className="w-full h-full flex items-stretch">
                      {keyboardKeys.whiteKeys.map((key) => {
                        const isPressed = pressedMidi === key.midi;
                        const isLow = lowestMidi === key.midi;
                        const isHigh = highestMidi === key.midi;
                        const isMicHit = isListening && livePitch?.midi === key.midi;
                        const inSpan = isInValidatedRange(key.midi);

                        return (
                          <div
                            key={key.midi}
                            onPointerDown={(e) => {
                              e.preventDefault();
                              isPointerDownRef.current = true;
                              handlePianoKeyDown(key.midi);
                            }}
                            onPointerUp={(e) => {
                              e.preventDefault();
                              handlePianoKeyUp(key.midi);
                            }}
                            onPointerEnter={(e) => {
                              if (isPointerDownRef.current) {
                                e.preventDefault();
                                handlePianoKeyDown(key.midi);
                              }
                            }}
                            onPointerLeave={(e) => {
                              if (isPointerDownRef.current) {
                                e.preventDefault();
                                handlePianoKeyUp(key.midi);
                              }
                            }}
                            className={`flex-1 h-full border-r last:border-r-0 border-slate-300 rounded-b-md flex flex-col justify-end items-center pb-2 transition-colors cursor-pointer relative select-none touch-none ${
                              isPressed
                                ? 'bg-blue-200 text-blue-950'
                                : isLow
                                  ? 'bg-blue-100 text-blue-950 ring-2 ring-inset ring-blue-600'
                                  : isHigh
                                    ? 'bg-purple-100 text-purple-950 ring-2 ring-inset ring-purple-600'
                                    : isMicHit
                                      ? 'bg-emerald-100 text-emerald-950 ring-2 ring-inset ring-emerald-500'
                                      : inSpan
                                        ? 'bg-indigo-50 text-slate-900'
                                        : 'bg-white text-slate-800 hover:bg-slate-50'
                            }`}
                          >
                            {(isLow || isHigh) && (
                              <span
                                className={`absolute top-1.5 text-[9px] font-bold font-mono px-1 rounded ${
                                  isLow ? 'bg-blue-600 text-white' : 'bg-purple-600 text-white'
                                }`}
                              >
                                {isLow && isHigh ? 'B/H' : isLow ? 'B' : 'H'}
                              </span>
                            )}
                            <span className="font-bold text-[10px] sm:text-xs leading-none pointer-events-none">
                              {key.latin}
                            </span>
                            <span className="text-[9px] text-slate-500 font-mono leading-tight mt-0.5 pointer-events-none">
                              {key.octave}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Black Keys */}
                    {keyboardKeys.blackKeys.map((key) => {
                      const isPressed = pressedMidi === key.midi;
                      const isLow = lowestMidi === key.midi;
                      const isHigh = highestMidi === key.midi;
                      const isMicHit = isListening && livePitch?.midi === key.midi;
                      const leftPercent = ((key.whiteIndexBefore + 1) / keyboardKeys.totalWhite) * 100;
                      const widthPercent = (1 / keyboardKeys.totalWhite) * 62;

                      return (
                        <div
                          key={key.midi}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            isPointerDownRef.current = true;
                            handlePianoKeyDown(key.midi);
                          }}
                          onPointerUp={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            handlePianoKeyUp(key.midi);
                          }}
                          onPointerEnter={(e) => {
                            if (isPointerDownRef.current) {
                              e.stopPropagation();
                              e.preventDefault();
                              handlePianoKeyDown(key.midi);
                            }
                          }}
                          onPointerLeave={(e) => {
                            if (isPointerDownRef.current) {
                              e.stopPropagation();
                              e.preventDefault();
                              handlePianoKeyUp(key.midi);
                            }
                          }}
                          style={{
                            position: 'absolute',
                            top: 0,
                            left: `${leftPercent}%`,
                            width: `${widthPercent}%`,
                            height: '60%',
                            transform: 'translateX(-50%)',
                            zIndex: 20
                          }}
                          className={`rounded-b-md flex flex-col justify-end items-center pb-1.5 transition-colors cursor-pointer shadow-md select-none touch-none border-x border-b border-black ${
                            isPressed
                              ? 'bg-blue-600 text-white'
                              : isLow
                                ? 'bg-blue-700 text-white ring-2 ring-blue-300'
                                : isHigh
                                  ? 'bg-purple-700 text-white ring-2 ring-purple-300'
                                  : isMicHit
                                    ? 'bg-emerald-600 text-white ring-2 ring-emerald-300'
                                    : 'bg-[#18181D] text-gray-200 hover:bg-[#282832]'
                          }`}
                        >
                          <span className="text-[9px] font-bold pointer-events-none">
                            {key.anglo}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 5. Live Classification Summary */}
              {classification && builtProfile && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#16161B] border border-slate-200 dark:border-[#26262E] space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {classification.voiceType}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono tabular-nums font-semibold text-purple-700 dark:text-purple-300">
                        {builtProfile.lowestNote && builtProfile.highestNote
                          ? `${builtProfile.lowestNote} – ${builtProfile.highestNote}`
                          : builtProfile.lowestNote
                            ? `Dès ${builtProfile.lowestNote}`
                            : `Jusqu'à ${builtProfile.highestNote}`}
                      </span>
                      {classification.spanSemitones !== null && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-gray-400">
                            {classification.spanSemitones} demi-tons
                          </span>
                        </>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-gray-400">
                      Référence {classification.standardRangeLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-gray-400">
                    {classification.description}
                  </p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 border-t border-slate-200 dark:border-[#222224] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={!builtProfile}
                onClick={handleConfirmApply}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Appliquer à la fiche</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
