import React, { useMemo } from 'react';
import { Volume2 } from 'lucide-react';
import { NotationSystem } from '../../types';
import { chordSynth, getChordData, getNotePitchClass } from '../../utils/chordDictionary';
import { AnchorRect, GuitarDiagram, PianoDiagram } from '../ChordModal';

interface ChordDiagramStripProps {
  chords: string[];
  instrument: 'guitar' | 'piano';
  notation: NotationSystem;
  capo?: number;
  position: 'top' | 'bottom';
  layout?: 'carousel' | 'grid';
  onOpenChord: (chord: string, rect: AnchorRect) => void;
}

export const ChordDiagramStrip: React.FC<ChordDiagramStripProps> = ({
  chords,
  instrument,
  notation,
  capo = 0,
  position,
  layout = 'carousel',
  onOpenChord
}) => {
  const entries = useMemo(
    () => chords.map((chord) => ({ raw: chord, data: getChordData(chord) })),
    [chords]
  );

  if (entries.length === 0) return null;

  const isPiano = instrument === 'piano';
  const isGrid = layout === 'grid';
  const stopCarouselTouch = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isGrid) e.stopPropagation();
  };

  return (
    <section
      aria-label={`Diagrammes d'accords (${isPiano ? 'Piano' : 'Guitare'})`}
      className={`w-full ${
        position === 'top' ? 'mb-3 pb-2.5 border-b' : 'mt-6 pt-3 border-t'
      } border-slate-200 dark:border-[#23232C] print:break-inside-avoid`}
    >
      <div
        data-diagram-strip={isGrid ? undefined : 'true'}
        data-edge-swipe-ignore={isGrid ? undefined : 'true'}
        onTouchStart={stopCarouselTouch}
        onTouchMove={stopCarouselTouch}
        onTouchEnd={stopCarouselTouch}
        onTouchCancel={stopCarouselTouch}
        className={
          isGrid
            ? 'flex flex-wrap items-start gap-2 pb-0.5'
            : 'flex items-center gap-2 overflow-x-auto overscroll-x-contain scrollbar-none pb-0.5'
        }
      >
        {entries.map(({ raw, data }) => {
          const guitarVoicing = data.guitarVoicings?.[0] || {
            frets: [-1, -1, -1, -1, -1, -1],
            baseFret: 1,
            positionName: 'Standard'
          };
          const pianoVoicing = data.pianoVoicings?.[0] || {
            keys: [0, 4, 7],
            rootKey: 0,
            notes: ['C', 'E', 'G'],
            inversion: 0,
            inversionName: 'Fondamentale'
          };

          const handlePlay = (e: React.MouseEvent) => {
            e.stopPropagation();
            if (isPiano) {
              chordSynth.playPiano(pianoVoicing.keys, pianoVoicing.rootKey, capo);
            } else {
              chordSynth.playGuitar(guitarVoicing, getNotePitchClass(data.root), capo);
            }
          };

          return (
            <div
              key={raw}
              className={`group relative shrink-0 flex flex-col items-center rounded-xl bg-slate-50 dark:bg-[#141418] border border-slate-200 dark:border-[#23232C] transition-colors ${
                isPiano
                  ? 'hover:border-cyan-500/50 px-2 pt-1.5 pb-2'
                  : 'hover:border-amber-500/50 px-1.5 pt-1.5 pb-1'
              }`}
            >
              <div className="w-full flex items-center justify-between gap-1 mb-0.5">
                <button
                  type="button"
                  data-chord-trigger="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    const rect = (e.currentTarget.closest('[data-diagram-card="true"]') || e.currentTarget).getBoundingClientRect();
                    onOpenChord(raw, {
                      top: rect.top,
                      left: rect.left,
                      right: rect.right,
                      bottom: rect.bottom,
                      width: rect.width,
                      height: rect.height
                    });
                  }}
                  className={`font-mono font-bold text-xs leading-none cursor-pointer truncate ${
                    isPiano
                      ? 'text-cyan-700 dark:text-cyan-300'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                  title={`Ouvrir ${data.formattedName}`}
                >
                  {data.formattedName}
                </button>
                <button
                  type="button"
                  onClick={handlePlay}
                  className="no-print p-0.5 rounded bg-[#EDF1F5] dark:bg-[#1E1E26] hover:bg-emerald-500/20 border border-slate-300 dark:border-[#2E2E3A] text-emerald-600 dark:text-emerald-400 transition-colors cursor-pointer shrink-0"
                  title={`Écouter ${data.formattedName}`}
                  aria-label={`Écouter ${data.formattedName}`}
                >
                  <Volume2 className="w-2.5 h-2.5" />
                </button>
              </div>

              <button
                type="button"
                data-diagram-card="true"
                data-chord-trigger="true"
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  onOpenChord(raw, {
                    top: rect.top,
                    left: rect.left,
                    right: rect.right,
                    bottom: rect.bottom,
                    width: rect.width,
                    height: rect.height
                  });
                }}
                className="flex items-center justify-center p-1 rounded-lg bg-[#F4F6F9] dark:bg-[#0B0B0E] border border-slate-200/80 dark:border-[#1E1E26] cursor-pointer transition-transform active:scale-95"
                title={`Voir les positions de ${data.formattedName}`}
                aria-label={`Diagramme ${data.formattedName}`}
              >
                {isPiano ? (
                  <PianoDiagram voicing={pianoVoicing} notation={notation} mini />
                ) : (
                  <GuitarDiagram voicing={guitarVoicing} mini />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};
