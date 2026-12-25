import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LayoutGrid } from 'lucide-react';

export interface SongAlphabetRailProps {
  letters: readonly string[];
  availableLettersSet: Set<string>;
  letterSongCounts: Map<string, number>;
  isAlphabeticalMode: boolean;
  hasAlphabetGroups: boolean;
  onScrollToLetter: (letter: string, behavior?: ScrollBehavior) => void;
  onOpenAlphabetGrid: (activeLetter: string) => void;
  emptyLetterLabel?: (letter: string) => string;
}

export const SongAlphabetRail: React.FC<SongAlphabetRailProps> = React.memo(({
  letters,
  availableLettersSet,
  letterSongCounts,
  isAlphabeticalMode,
  hasAlphabetGroups,
  onScrollToLetter,
  onOpenAlphabetGrid,
  emptyLetterLabel
}) => {
  const [activeLetter, setActiveLetter] = useState<string>('A');
  const [scrubbingInfo, setScrubbingInfo] = useState<{ letter: string; topPercent: number } | null>(null);
  const alphabetRailRef = useRef<HTMLDivElement | null>(null);
  const isMouseScrubbingRef = useRef(false);
  const lastScrubbedLetterRef = useRef<string | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  // Throttled scroll listener via rAF so activeLetter updates never re-render the song list
  useEffect(() => {
    if (!isAlphabeticalMode || !hasAlphabetGroups) return;

    const updateActiveLetterFromDom = () => {
      scrollRafRef.current = null;
      const headerOffset = 140;
      const sections = document.querySelectorAll<HTMLElement>('[data-letter-section]');
      let current = '';

      sections.forEach((sec) => {
        const rect = sec.getBoundingClientRect();
        if (rect.top <= headerOffset) {
          const l = sec.getAttribute('data-letter-section');
          if (l) current = l;
        }
      });

      if (current) {
        setActiveLetter(prev => (prev !== current ? current : prev));
      } else if (sections.length > 0) {
        const first = sections[0].getAttribute('data-letter-section');
        if (first) setActiveLetter(prev => (prev !== first ? first : prev));
      }
    };

    const handleScroll = () => {
      if (scrollRafRef.current !== null) return;
      scrollRafRef.current = window.requestAnimationFrame(updateActiveLetterFromDom);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, [isAlphabeticalMode, hasAlphabetGroups]);

  const handleLetterClick = useCallback((letter: string) => {
    setActiveLetter(letter);
    onScrollToLetter(letter, 'smooth');
  }, [onScrollToLetter]);

  const resolveLetterAtClientY = useCallback((clientY: number) => {
    const rail = alphabetRailRef.current;
    if (!rail) return;
    const rect = rail.getBoundingClientRect();
    if (rect.height <= 0) return;
    const ratio = Math.min(0.9999, Math.max(0, (clientY - rect.top) / rect.height));
    const index = Math.floor(ratio * letters.length);
    const letter = letters[index];
    if (!letter) return;
    const topPercent = ((index + 0.5) / letters.length) * 100;
    setScrubbingInfo({ letter, topPercent });
    if (availableLettersSet.has(letter) && lastScrubbedLetterRef.current !== letter) {
      lastScrubbedLetterRef.current = letter;
      setActiveLetter(letter);
      onScrollToLetter(letter, 'auto');
    }
  }, [letters, availableLettersSet, onScrollToLetter]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isMouseScrubbingRef.current) return;
      resolveLetterAtClientY(e.clientY);
    };
    const handleMouseUp = () => {
      if (!isMouseScrubbingRef.current) return;
      isMouseScrubbingRef.current = false;
      lastScrubbedLetterRef.current = null;
      setScrubbingInfo(null);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [resolveLetterAtClientY]);

  const handleScrubberTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches[0]) {
      resolveLetterAtClientY(e.touches[0].clientY);
    }
  };

  const handleScrubberTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches[0]) {
      resolveLetterAtClientY(e.touches[0].clientY);
    }
  };

  const handleScrubberTouchEnd = () => {
    lastScrubbedLetterRef.current = null;
    setScrubbingInfo(null);
  };

  return (
    <div
      className="fixed right-1.5 sm:right-3 lg:right-[max(1rem,calc((100vw-56rem)/2-3rem))] top-1/2 -translate-y-1/2 z-30 flex items-center select-none pointer-events-auto"
      aria-label="Barre alphabétique"
    >
      <div
        className={`relative flex flex-col items-center py-1.5 px-1 rounded-2xl transition-all duration-150 border max-h-[78dvh] ${
          scrubbingInfo
            ? 'bg-white/95 dark:bg-[#141416]/95 backdrop-blur-md border-slate-200 dark:border-white/15 shadow-xl'
            : 'bg-white/75 dark:bg-[#111112]/75 sm:bg-transparent sm:dark:bg-transparent backdrop-blur-xs sm:backdrop-blur-none border-slate-200/70 dark:border-white/10 sm:border-transparent hover:bg-white/90 dark:hover:bg-[#141416]/90 hover:backdrop-blur-md hover:border-slate-200 dark:hover:border-white/10 hover:shadow-lg'
        }`}
      >
        <button
          type="button"
          onClick={() => onOpenAlphabetGrid(activeLetter)}
          className="w-5 h-5 sm:w-6 sm:h-6 rounded-lg flex items-center justify-center text-slate-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-500/10 mb-1 transition-colors cursor-pointer shrink-0"
          title="Ouvrir la grille A–Z"
          aria-label="Ouvrir la grille A–Z"
        >
          <LayoutGrid className="w-3 h-3" />
        </button>

        <div
          ref={alphabetRailRef}
          onTouchStart={handleScrubberTouchStart}
          onTouchMove={handleScrubberTouchMove}
          onTouchEnd={handleScrubberTouchEnd}
          onTouchCancel={handleScrubberTouchEnd}
          onMouseDown={(e) => {
            isMouseScrubbingRef.current = true;
            resolveLetterAtClientY(e.clientY);
          }}
          className="relative touch-none flex flex-col items-center justify-between flex-1 min-h-0 w-full cursor-ns-resize"
        >
          {scrubbingInfo && (
            <div
              style={{ top: `${scrubbingInfo.topPercent}%` }}
              className={`absolute right-full mr-3 -translate-y-1/2 w-12 h-12 rounded-2xl flex flex-col items-center justify-center shadow-2xl border pointer-events-none transition-transform duration-75 ${
                availableLettersSet.has(scrubbingInfo.letter)
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-slate-800/95 dark:bg-[#1C1C21]/95 border-slate-700 text-slate-300'
              }`}
            >
              <span className="text-xl font-black leading-none">{scrubbingInfo.letter}</span>
              {availableLettersSet.has(scrubbingInfo.letter) && (
                <span className="text-[9px] font-mono tabular-nums opacity-85 mt-0.5 leading-none">
                  {letterSongCounts.get(scrubbingInfo.letter) ?? 0}
                </span>
              )}
            </div>
          )}

          {letters.map((letter) => {
            const hasSongs = availableLettersSet.has(letter);
            const isActive = (scrubbingInfo?.letter ?? activeLetter) === letter;
            return (
              <button
                key={letter}
                type="button"
                data-letter={letter}
                onClick={() => hasSongs && handleLetterClick(letter)}
                disabled={!hasSongs}
                className={`w-5 sm:w-6 h-[15px] sm:h-[19px] rounded-md text-[9.5px] sm:text-[10.5px] leading-none font-semibold flex items-center justify-center transition-all duration-100 ${
                  isActive
                    ? 'bg-blue-600 text-white font-bold shadow-xs scale-110 z-10'
                    : hasSongs
                      ? 'text-slate-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-500/10 cursor-pointer'
                      : 'text-slate-400/45 dark:text-gray-600/45 cursor-default'
                }`}
                title={hasSongs ? `${letter} (${letterSongCounts.get(letter) ?? 0})` : (emptyLetterLabel ? emptyLetterLabel(letter) : `Aucun chant en ${letter}`)}
              >
                {letter}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
