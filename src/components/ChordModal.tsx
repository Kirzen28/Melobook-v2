import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from 'react';
import {
  X,
  Volume2,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import {
  getChordData,
  chordSynth,
  GuitarVoicing,
  PianoVoicing,
  getNotePitchClass
} from '../utils/chordDictionary';
import { LATIN_NOTES, transposeChord } from '../utils/chordUtils';
import { NotationSystem } from '../types';
import { useModalEscape } from '../hooks/useModalEscape';

export interface AnchorRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface ChordModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialChord?: string;
  songChords?: string[];
  notation?: NotationSystem;
  onSelectChord?: (chord: string) => void;
  capo?: number;
  anchorRect?: AnchorRect | null;
  defaultInstrument?: 'guitar' | 'piano';
}

const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];

const PIANO_WHITE_KEYS = [
  { note: 'C', offset: 0 },
  { note: 'D', offset: 2 },
  { note: 'E', offset: 4 },
  { note: 'F', offset: 5 },
  { note: 'G', offset: 7 },
  { note: 'A', offset: 9 },
  { note: 'B', offset: 11 },
  { note: 'C', offset: 12 },
  { note: 'D', offset: 14 },
  { note: 'E', offset: 16 },
  { note: 'F', offset: 17 },
  { note: 'G', offset: 19 },
  { note: 'A', offset: 21 },
  { note: 'B', offset: 23 },
];

const PIANO_BLACK_KEYS = [
  { note: 'C#', offset: 1, leftRatio: 1 / 14 },
  { note: 'D#', offset: 3, leftRatio: 2 / 14 },
  { note: 'F#', offset: 6, leftRatio: 4 / 14 },
  { note: 'G#', offset: 8, leftRatio: 5 / 14 },
  { note: 'A#', offset: 10, leftRatio: 6 / 14 },
  { note: 'C#', offset: 13, leftRatio: 8 / 14 },
  { note: 'D#', offset: 15, leftRatio: 9 / 14 },
  { note: 'F#', offset: 18, leftRatio: 11 / 14 },
  { note: 'G#', offset: 20, leftRatio: 12 / 14 },
  { note: 'A#', offset: 22, leftRatio: 13 / 14 },
];

const VIEWPORT_MARGIN = 8;
const ANCHOR_GAP = 8;

export const ChordModal: React.FC<ChordModalProps> = ({
  isOpen,
  onClose,
  initialChord = 'C',
  notation = 'standard' as NotationSystem,
  capo = 0,
  anchorRect = null,
  defaultInstrument = 'guitar'
}) => {
  const [currentChordStr, setCurrentChordStr] = useState<string>(initialChord || 'C');
  const [instrument, setInstrument] = useState<'guitar' | 'piano'>(defaultInstrument);
  const [guitarVoicingIndex, setGuitarVoicingIndex] = useState<number>(0);
  const [pianoVoicingIndex, setPianoVoicingIndex] = useState<number>(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
    placement: 'bottom' | 'top' | 'center';
    arrowLeft: number;
  }>({ top: 16, left: 16, placement: 'bottom', arrowLeft: 120 });

  useEffect(() => {
    if (isOpen) {
      setInstrument(defaultInstrument);
    }
  }, [isOpen, defaultInstrument]);

  useEffect(() => {
    if (initialChord) {
      setCurrentChordStr(initialChord);
      setGuitarVoicingIndex(0);
      setPianoVoicingIndex(0);
    }
  }, [initialChord, isOpen]);

  const chordData = useMemo(() => getChordData(currentChordStr), [currentChordStr]);

  const soundedChord = useMemo(() => {
    if (!capo || capo === 0) return null;
    return transposeChord(currentChordStr, capo, notation);
  }, [currentChordStr, capo, notation]);

  const activeGuitarVoicing: GuitarVoicing = useMemo(() => {
    const voicings = chordData.guitarVoicings;
    if (!voicings || voicings.length === 0) {
      return { frets: [-1, -1, -1, -1, -1, -1], baseFret: 1, positionName: 'Standard' };
    }
    const idx = Math.min(Math.max(0, guitarVoicingIndex), voicings.length - 1);
    return voicings[idx];
  }, [chordData.guitarVoicings, guitarVoicingIndex]);

  const activePianoVoicing: PianoVoicing = useMemo(() => {
    const voicings = chordData.pianoVoicings;
    if (!voicings || voicings.length === 0) {
      return { keys: [0, 4, 7], rootKey: 0, notes: ['C', 'E', 'G'], inversion: 0, inversionName: 'Fondamentale' };
    }
    const idx = Math.min(Math.max(0, pianoVoicingIndex), voicings.length - 1);
    return voicings[idx];
  }, [chordData.pianoVoicings, pianoVoicingIndex]);

  const computePosition = useCallback(() => {
    const el = popoverRef.current;
    if (!el || typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popRect = el.getBoundingClientRect();
    const popW = popRect.width || (instrument === 'piano' ? 268 : 216);
    const popH = popRect.height || 240;

    if (!anchorRect) {
      setPosition({
        top: Math.max(VIEWPORT_MARGIN, (vh - popH) / 2),
        left: Math.max(VIEWPORT_MARGIN, (vw - popW) / 2),
        placement: 'center',
        arrowLeft: popW / 2
      });
      return;
    }

    const anchorCenterX = anchorRect.left + anchorRect.width / 2;
    const spaceBelow = vh - anchorRect.bottom - VIEWPORT_MARGIN;
    const spaceAbove = anchorRect.top - VIEWPORT_MARGIN;

    let placement: 'bottom' | 'top' = 'bottom';
    let top = anchorRect.bottom + ANCHOR_GAP;

    if (spaceBelow < popH + ANCHOR_GAP && spaceAbove > spaceBelow) {
      placement = 'top';
      top = anchorRect.top - popH - ANCHOR_GAP;
    }

    // Clamp vertically inside viewport even on very short screens
    top = Math.max(VIEWPORT_MARGIN, Math.min(top, vh - popH - VIEWPORT_MARGIN));

    let left = anchorCenterX - popW / 2;
    left = Math.max(VIEWPORT_MARGIN, Math.min(left, vw - popW - VIEWPORT_MARGIN));

    const arrowLeft = Math.max(16, Math.min(anchorCenterX - left, popW - 16));
    setPosition({ top, left, placement, arrowLeft });
  }, [anchorRect, instrument]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    computePosition();
  }, [isOpen, computePosition, currentChordStr, guitarVoicingIndex, pianoVoicingIndex, capo]);

  const handlePlaySound = useCallback(() => {
    setIsPlayingAudio(true);
    if (instrument === 'guitar') {
      chordSynth.playGuitar(activeGuitarVoicing, getNotePitchClass(chordData.root), capo);
    } else {
      chordSynth.playPiano(activePianoVoicing.keys, activePianoVoicing.rootKey, capo);
    }
    setTimeout(() => {
      setIsPlayingAudio(false);
    }, 1000);
  }, [instrument, activeGuitarVoicing, activePianoVoicing, chordData.root, capo]);

  useModalEscape(isOpen, onClose);

  // Close on outside click, viewport resize, or external scroll
  useEffect(() => {
    if (!isOpen) return;

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      // Clicking another chord trigger lets SongReader swap the bubble smoothly
      if (target.closest('[data-chord-trigger="true"]')) return;
      onClose();
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && popoverRef.current?.contains(target)) return;
      onClose();
    };

    const handleResize = () => computePosition();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, onClose, computePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' && !['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        handlePlaySound();
      } else if (e.key === 'ArrowLeft' && instrument === 'guitar') {
        setGuitarVoicingIndex(prev => Math.max(0, prev - 1));
      } else if (e.key === 'ArrowRight' && instrument === 'guitar') {
        setGuitarVoicingIndex(prev => Math.min(chordData.guitarVoicings.length - 1, prev + 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handlePlaySound, instrument, chordData.guitarVoicings.length]);

  if (!isOpen) return null;

  const isPiano = instrument === 'piano';

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-modal="false"
      aria-label={`Diagramme de l'accord ${chordData.formattedName}`}
      style={{ top: `${position.top}px`, left: `${position.left}px` }}
      className={`no-print fixed z-50 ${
        isPiano ? 'w-[272px]' : 'w-[216px]'
      } max-w-[calc(100vw-16px)] flex flex-col bg-white dark:bg-[#141418] border border-slate-300 dark:border-[#2C2C36] rounded-xl shadow-2xl text-slate-800 dark:text-gray-200 select-none animate-in fade-in zoom-in-95 duration-150`}
    >
      {/* Subtle anchor pointer arrow */}
      {position.placement === 'bottom' && anchorRect && (
        <span
          aria-hidden="true"
          style={{ left: `${position.arrowLeft}px` }}
          className="absolute -top-1.5 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-slate-50 dark:bg-[#1A1A20] border-l border-t border-slate-300 dark:border-[#2C2C36]"
        />
      )}
      {position.placement === 'top' && anchorRect && (
        <span
          aria-hidden="true"
          style={{ left: `${position.arrowLeft}px` }}
          className="absolute -bottom-1.5 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-white dark:bg-[#141418] border-r border-b border-slate-300 dark:border-[#2C2C36]"
        />
      )}

      {/* Compact Header */}
      <div className="relative flex items-center justify-between gap-1.5 px-2.5 py-2 border-b border-slate-200 dark:border-[#23232C] bg-slate-50 dark:bg-[#1A1A20] rounded-t-xl">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <span className="text-base font-black font-mono text-slate-900 dark:text-white tracking-tight leading-none">
            {chordData.formattedName}
          </span>
          {notation === 'latin' && chordData.latinName && (
            <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 leading-none">
              {chordData.latinName}
            </span>
          )}
          <button
            type="button"
            onClick={handlePlaySound}
            className={`p-1 rounded-md border transition-colors cursor-pointer shrink-0 ${
              isPlayingAudio
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-[#EDF1F5] dark:bg-[#22222A] border-slate-300 dark:border-[#32323E] text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15'
            }`}
            title={capo > 0 && soundedChord
              ? `Écouter (Capo ${capo} : sonne ${soundedChord})`
              : "Écouter l'accord"}
            aria-label="Écouter l'accord"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="p-1 rounded-md bg-[#EDF1F5] dark:bg-[#22222A] hover:bg-slate-200 dark:hover:bg-[#2E2E38] border border-slate-300 dark:border-[#32323E] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
          title="Fermer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {capo > 0 && soundedChord && (
        <div className="px-2.5 pt-1.5 flex items-center justify-center">
          <span className="text-[10px] font-medium text-blue-700 dark:text-blue-300">
            Capo {capo} · Sonne <strong className="font-mono">{soundedChord}</strong>
          </span>
        </div>
      )}

      {/* Segmented Instrument Switcher */}
      <div className="px-2.5 pt-2">
        <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#F4F6F9] dark:bg-[#0E0E12] border border-slate-300 dark:border-[#262630] shadow-inner gap-0.5">
          <button
            type="button"
            onClick={() => setInstrument('guitar')}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
              instrument === 'guitar'
                ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40 shadow-xs font-bold'
                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
            }`}
          >
            Guitare
          </button>
          <button
            type="button"
            onClick={() => setInstrument('piano')}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
              instrument === 'piano'
                ? 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-300 border border-cyan-500/40 shadow-xs font-bold'
                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
            }`}
          >
            Piano
          </button>
        </div>
      </div>

      {/* Compact Diagram Area */}
      <div className="p-2.5 flex flex-col items-center">
        {instrument === 'guitar' ? (
          <div className="flex flex-col items-center w-full gap-1.5">
            {chordData.guitarVoicings.length > 1 && (
              <div className="flex items-center justify-between w-full px-0.5">
                <span className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-gray-400">
                  Pos. {guitarVoicingIndex + 1}/{chordData.guitarVoicings.length}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={guitarVoicingIndex === 0}
                    onClick={() => setGuitarVoicingIndex(prev => Math.max(0, prev - 1))}
                    className="p-0.5 rounded-md bg-[#EDF1F5] dark:bg-[#1E1E26] hover:bg-slate-200 dark:hover:bg-[#2A2A34] border border-slate-300 dark:border-[#2E2E3A] text-slate-700 dark:text-gray-300 disabled:opacity-30 transition-colors cursor-pointer"
                    title="Position précédente"
                    aria-label="Position précédente"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={guitarVoicingIndex === chordData.guitarVoicings.length - 1}
                    onClick={() => setGuitarVoicingIndex(prev => Math.min(chordData.guitarVoicings.length - 1, prev + 1))}
                    className="p-0.5 rounded-md bg-[#EDF1F5] dark:bg-[#1E1E26] hover:bg-slate-200 dark:hover:bg-[#2A2A34] border border-slate-300 dark:border-[#2E2E3A] text-slate-700 dark:text-gray-300 disabled:opacity-30 transition-colors cursor-pointer"
                    title="Position suivante"
                    aria-label="Position suivante"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div className="p-2 bg-[#F4F6F9] dark:bg-[#0B0B0E] border border-slate-200 dark:border-[#22222A] rounded-lg flex items-center justify-center w-full shadow-inner">
              <GuitarDiagram voicing={activeGuitarVoicing} compact />
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center w-full gap-1.5">
            {chordData.pianoVoicings.length > 1 && (
              <div className="flex items-center justify-center gap-1 flex-wrap">
                {chordData.pianoVoicings.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPianoVoicingIndex(idx)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                      pianoVoicingIndex === idx
                        ? 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-300 border-cyan-500/40'
                        : 'bg-[#EDF1F5] dark:bg-[#1E1E26] text-slate-600 dark:text-gray-400 border-slate-300 dark:border-[#2E2E3A] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {idx === 0 ? 'Fond.' : `Renv. ${idx}`}
                  </button>
                ))}
              </div>
            )}

            <div className="p-1.5 bg-[#F4F6F9] dark:bg-[#0B0B0E] border border-slate-200 dark:border-[#22222A] rounded-lg flex items-center justify-center w-full shadow-inner">
              <PianoDiagram voicing={activePianoVoicing} notation={notation} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export interface GuitarDiagramProps {
  voicing: GuitarVoicing;
  compact?: boolean;
  mini?: boolean;
}

export const GuitarDiagram: React.FC<GuitarDiagramProps> = ({ voicing, compact = false, mini = false }) => {
  const width = 210;
  const height = 240;
  const numFrets = 5;
  const numStrings = 6;

  const marginX = 36;
  const marginTop = 40;
  const gridWidth = 138;
  const gridHeight = 155;

  const stringSpacing = gridWidth / (numStrings - 1);
  const fretSpacing = gridHeight / numFrets;

  const isNut = voicing.baseFret === 1;
  const sizeClass = mini
    ? 'w-[76px] h-[86px]'
    : compact
      ? 'w-[144px] h-[164px]'
      : 'w-[210px] h-[240px]';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`${sizeClass} select-none shrink-0`}
      aria-hidden="true"
    >
      {!isNut && (
        <text
          x={marginX - 10}
          y={marginTop + fretSpacing * 0.7}
          fill="#F59E0B"
          fontSize={mini ? '15' : '11'}
          fontWeight="bold"
          fontFamily="monospace"
          textAnchor="end"
        >
          {voicing.baseFret}fr
        </text>
      )}

      {voicing.frets.map((fret, stringIdx) => {
        const x = marginX + stringIdx * stringSpacing;
        const y = marginTop - 12;

        if (fret === -1) {
          return (
            <text
              key={stringIdx}
              x={x}
              y={y}
              fill="#EF4444"
              fontSize={mini ? '15' : '12'}
              fontWeight="bold"
              fontFamily="sans-serif"
              textAnchor="middle"
              dominantBaseline="middle"
            >
              ✕
            </text>
          );
        } else if (fret === 0) {
          return (
            <circle
              key={stringIdx}
              cx={x}
              cy={y}
              r={mini ? '5' : '4'}
              fill="none"
              stroke="#10B981"
              strokeWidth={mini ? '2.2' : '1.8'}
            />
          );
        }
        return null;
      })}

      <rect
        x={marginX}
        y={marginTop}
        width={gridWidth}
        height={gridHeight}
        fill="#161619"
        stroke="#2E2E36"
        strokeWidth="1.2"
        rx="2"
      />

      {isNut ? (
        <rect
          x={marginX - 1}
          y={marginTop - 3}
          width={gridWidth + 2}
          height={5}
          fill="#D1D5DB"
          rx="1"
        />
      ) : (
        <line
          x1={marginX}
          y1={marginTop}
          x2={marginX + gridWidth}
          y2={marginTop}
          stroke="#4B5563"
          strokeWidth="1.5"
        />
      )}

      {Array.from({ length: numFrets }).map((_, fIdx) => {
        const y = marginTop + (fIdx + 1) * fretSpacing;
        return (
          <line
            key={fIdx}
            x1={marginX}
            y1={y}
            x2={marginX + gridWidth}
            y2={y}
            stroke="#374151"
            strokeWidth="1.2"
          />
        );
      })}

      {Array.from({ length: numStrings }).map((_, sIdx) => {
        const x = marginX + sIdx * stringSpacing;
        const strokeWidth = 2.0 - sIdx * 0.22;
        return (
          <line
            key={sIdx}
            x1={x}
            y1={marginTop}
            x2={x}
            y2={marginTop + gridHeight}
            stroke="#9CA3AF"
            strokeWidth={strokeWidth}
          />
        );
      })}

      {voicing.barres && voicing.barres.map((barre, bIdx) => {
        const leftStringIdx = 6 - barre.fromString;
        const rightStringIdx = 6 - barre.toString;
        const minIdx = Math.min(leftStringIdx, rightStringIdx);
        const maxIdx = Math.max(leftStringIdx, rightStringIdx);

        const x1 = marginX + minIdx * stringSpacing;
        const x2 = marginX + maxIdx * stringSpacing;
        const relFret = barre.fret - (voicing.baseFret - 1);
        if (relFret < 1 || relFret > numFrets) return null;

        const y = marginTop + (relFret - 0.5) * fretSpacing;

        return (
          <g key={bIdx}>
            <rect
              x={x1 - 5}
              y={y - 7}
              width={x2 - x1 + 10}
              height={14}
              rx="7"
              fill="#2563EB"
              fillOpacity="0.95"
              stroke="#60A5FA"
              strokeWidth="1.2"
            />
            {!mini && (
              <text
                x={(x1 + x2) / 2}
                y={y}
                fill="#FFFFFF"
                fontSize="9"
                fontWeight="bold"
                fontFamily="sans-serif"
                textAnchor="middle"
                dominantBaseline="middle"
              >
                1
              </text>
            )}
          </g>
        );
      })}

      {voicing.frets.map((fret, stringIdx) => {
        if (fret <= 0) return null;
        const relFret = fret - (voicing.baseFret - 1);
        if (relFret < 1 || relFret > numFrets) return null;

        const x = marginX + stringIdx * stringSpacing;
        const y = marginTop + (relFret - 0.5) * fretSpacing;
        const finger = voicing.fingers ? voicing.fingers[stringIdx] : '';

        const isBarred = voicing.barres?.some(b => b.fret === fret);
        if (isBarred && finger === '1') return null;

        return (
          <g key={stringIdx}>
            <circle
              cx={x}
              cy={y}
              r={mini ? '9.5' : '8'}
              fill="#2563EB"
              stroke="#60A5FA"
              strokeWidth="1.2"
            />
            {!mini && finger && (
              <text
                x={x}
                y={y}
                fill="#FFFFFF"
                fontSize="10"
                fontWeight="bold"
                fontFamily="sans-serif"
                textAnchor="middle"
                dominantBaseline="middle"
              >
                {finger}
              </text>
            )}
          </g>
        );
      })}

      {!mini && STRING_NAMES.map((name, sIdx) => {
        const x = marginX + sIdx * stringSpacing;
        const y = marginTop + gridHeight + 14;
        return (
          <text
            key={sIdx}
            x={x}
            y={y}
            fill="#6B7280"
            fontSize="9"
            fontWeight="600"
            fontFamily="monospace"
            textAnchor="middle"
          >
            {name}
          </text>
        );
      })}
    </svg>
  );
};

export interface PianoDiagramProps {
  voicing: PianoVoicing;
  notation?: NotationSystem;
  mini?: boolean;
}

export const PianoDiagram: React.FC<PianoDiagramProps> = ({ voicing, notation = 'standard', mini = false }) => {
  const width = 340;
  const height = 114;

  const whiteKeyWidth = width / 14;
  const whiteKeyHeight = 110;
  const blackKeyWidth = whiteKeyWidth * 0.62;
  const blackKeyHeight = whiteKeyHeight * 0.62;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={mini ? 'w-[140px] h-[47px] select-none shrink-0' : 'w-full h-auto select-none'}
      aria-hidden="true"
    >
      <rect x="0" y="0" width={width} height={whiteKeyHeight} fill="#09090B" rx="5" />

      {PIANO_WHITE_KEYS.map((wk, idx) => {
        const isPressed = voicing.keys.includes(wk.offset);
        const isRoot = voicing.rootKey === wk.offset;
        const isBass = voicing.bassKey === wk.offset;
        const x = idx * whiteKeyWidth;

        let fill = '#F3F4F6';
        let stroke = '#D1D5DB';

        if (isPressed) {
          if (isRoot) {
            fill = '#F59E0B';
            stroke = '#FBBF24';
          } else if (isBass) {
            fill = '#A855F7';
            stroke = '#C084FC';
          } else {
            fill = '#06B6D4';
            stroke = '#22D3EE';
          }
        }

        return (
          <g key={idx}>
            <rect
              x={x + 1}
              y={2}
              width={whiteKeyWidth - 2}
              height={whiteKeyHeight - 4}
              rx="2.5"
              fill={fill}
              stroke={stroke}
              strokeWidth="1"
            />
            {isPressed && !mini && (
              <text
                x={x + whiteKeyWidth / 2}
                y={whiteKeyHeight - 10}
                fill="#09090B"
                fontSize="9.5"
                fontWeight="bold"
                fontFamily="sans-serif"
                textAnchor="middle"
              >
                {notation === 'latin' ? (LATIN_NOTES[wk.note] || wk.note) : wk.note}
              </text>
            )}
          </g>
        );
      })}

      {PIANO_BLACK_KEYS.map((bk, idx) => {
        const isPressed = voicing.keys.includes(bk.offset);
        const isRoot = voicing.rootKey === bk.offset;
        const isBass = voicing.bassKey === bk.offset;
        const x = bk.leftRatio * width - blackKeyWidth / 2;

        let fill = '#1F2937';
        let stroke = '#111827';

        if (isPressed) {
          if (isRoot) {
            fill = '#D97706';
            stroke = '#F59E0B';
          } else if (isBass) {
            fill = '#9333EA';
            stroke = '#A855F7';
          } else {
            fill = '#0891B2';
            stroke = '#06B6D4';
          }
        }

        return (
          <g key={idx}>
            <rect
              x={x}
              y={2}
              width={blackKeyWidth}
              height={blackKeyHeight}
              rx="1.5"
              fill={fill}
              stroke={stroke}
              strokeWidth="1.2"
            />
            {isPressed && (
              <>
                <circle
                  cx={x + blackKeyWidth / 2}
                  cy={blackKeyHeight - (mini ? 14 : 12)}
                  r={mini ? '5' : '3.5'}
                  fill="#FFFFFF"
                />
                {!mini && (
                  <text
                    x={x + blackKeyWidth / 2}
                    y={blackKeyHeight - 18}
                    fill="#FFFFFF"
                    fontSize="8"
                    fontWeight="bold"
                    fontFamily="sans-serif"
                    textAnchor="middle"
                  >
                    {notation === 'latin' ? (LATIN_NOTES[bk.note] || bk.note) : bk.note}
                  </text>
                )}
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
};
