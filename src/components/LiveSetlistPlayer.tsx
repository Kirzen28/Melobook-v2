import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { cacheSetlistInWorker } from '../utils/pwaCache';
import { SongReader } from './SongReader';
import { SetlistAddSongsModal } from './SetlistAddSongsModal';
import { useMidi } from '../context/MidiContext';
import { resolveSetlistSongLead } from '../utils/planningUtils';
import { isSetlistSeparatorId } from '../utils/setlistUtils';
import { 
  requestFullscreenSafe, 
  exitFullscreenSafe, 
  addFullscreenChangeListener, 
  getIsNativeFullscreen 
} from '../utils/fullscreen';
import { 
  ListMusic
} from 'lucide-react';

interface LiveSetlistPlayerProps {
  onClose: () => void;
}

const songTransitionVariants = {
  enter: (dir: number) => ({
    x: dir >= 0 ? '100%' : '-100%',
    opacity: 0,
  }),
  center: {
    x: '0%',
    opacity: 1,
  },
  exit: (dir: number) => ({
    x: dir >= 0 ? '-100%' : '100%',
    opacity: 0,
  }),
};

export const LiveSetlistPlayer: React.FC<LiveSetlistPlayerProps> = ({ onClose }) => {
  const { 
    setlists,
    selectedSetlist, 
    songs, 
    activeSetlistIndex, 
    setActiveSetlistIndex,
    updateStageSettings,
    stageSettings,
    currentGroup,
    canManageSongs,
    updateSetlist,
    isLiveAddSongModalOpen,
    setIsLiveAddSongModalOpen
  } = useApp();

  const { registerActionHandler } = useMidi();

  const [direction, setDirection] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isAutoScrollPanelActive, setIsAutoScrollPanelActive] = useState<boolean>(() => Boolean(stageSettings.isAutoScrolling));
  const prevIndexRef = useRef<number>(activeSetlistIndex);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchStartY, setTouchStartY] = useState<number | null>(null);

  useEffect(() => {
    if (stageSettings.isAutoScrolling) {
      setIsAutoScrollPanelActive(true);
    }
  }, [stageSettings.isAutoScrolling]);

  useEffect(() => {
    return () => {
      updateStageSettings({ isAutoScrolling: false });
      setIsLiveAddSongModalOpen(false);
    };
  }, [updateStageSettings, setIsLiveAddSongModalOpen]);

  const setlistsRef = useRef(setlists);
  useEffect(() => {
    setlistsRef.current = setlists;
  }, [setlists]);

  const existingSongIdsSet = useMemo(() => new Set(songs.map(s => s.id)), [songs]);
  const liveSetlist = useMemo(
    () => (selectedSetlist ? setlists.find(s => s.id === selectedSetlist.id) || selectedSetlist : null),
    [selectedSetlist, setlists]
  );

  const handleToggleSongInSetlist = async (songId: string) => {
    if (!liveSetlist) return;
    const latest = setlistsRef.current.find(s => s.id === liveSetlist.id) || liveSetlist;
    const validIds = latest.songIds.filter(id => isSetlistSeparatorId(id) || existingSongIdsSet.has(id) || id === songId);
    const isPresent = validIds.includes(songId);
    const newSongIds = isPresent
      ? validIds.filter(id => id !== songId)
      : [...validIds, songId];
    setlistsRef.current = setlistsRef.current.map(s => s.id === latest.id ? { ...s, songIds: newSongIds } : s);
    await updateSetlist(latest.id, { songIds: newSongIds });
  };

  const handleAddMultipleSongs = async (songIdsToAdd: string[]) => {
    if (!liveSetlist) return;
    const latest = setlistsRef.current.find(s => s.id === liveSetlist.id) || liveSetlist;
    const addSet = new Set(songIdsToAdd);
    const newIds = latest.songIds.filter(id => isSetlistSeparatorId(id) || existingSongIdsSet.has(id) || addSet.has(id));
    const existing = new Set(newIds);
    songIdsToAdd.forEach(id => {
      if (!existing.has(id)) {
        newIds.push(id);
        existing.add(id);
      }
    });
    setlistsRef.current = setlistsRef.current.map(s => s.id === latest.id ? { ...s, songIds: newIds } : s);
    await updateSetlist(latest.id, { songIds: newIds });
  };

  const handleRemoveMultipleSongs = async (songIdsToRemove: string[]) => {
    if (!liveSetlist) return;
    const latest = setlistsRef.current.find(s => s.id === liveSetlist.id) || liveSetlist;
    const toRemove = new Set(songIdsToRemove);
    const newSongIds = latest.songIds.filter(id => !toRemove.has(id) && (isSetlistSeparatorId(id) || existingSongIdsSet.has(id)));
    setlistsRef.current = setlistsRef.current.map(s => s.id === latest.id ? { ...s, songIds: newSongIds } : s);
    await updateSetlist(latest.id, { songIds: newSongIds });
  };

  useEffect(() => {
    return addFullscreenChangeListener((isFs) => {
      setIsFullscreen(isFs);
    });
  }, []);

  const toggleFullscreen = () => {
    if (!isFullscreen) {
      requestFullscreenSafe(document.documentElement);
      setIsFullscreen(true);
    } else {
      exitFullscreenSafe();
      setIsFullscreen(false);
    }
  };

  // Track transition direction whenever index changes
  useEffect(() => {
    if (activeSetlistIndex > prevIndexRef.current) {
      setDirection(1);
    } else if (activeSetlistIndex < prevIndexRef.current) {
      setDirection(-1);
    }
    prevIndexRef.current = activeSetlistIndex;
  }, [activeSetlistIndex]);

  // Ordered list of songs in this setlist
  const setlistSongs = useMemo(() => {
    if (!liveSetlist) return [];
    return liveSetlist.songIds
      .map(id => songs.find(s => s.id === id))
      .filter((s): s is typeof songs[0] => s !== undefined);
  }, [liveSetlist, songs]);

  useEffect(() => {
    if (liveSetlist) {
      cacheSetlistInWorker(liveSetlist, setlistSongs);
    }
  }, [liveSetlist, setlistSongs]);

  const currentSong = setlistSongs[activeSetlistIndex] || null;
  const setlistDirectorName = liveSetlist?.directorName?.trim() || undefined;
  const currentSongLead = useMemo(
    () => resolveSetlistSongLead(liveSetlist, currentSong?.id),
    [liveSetlist, currentSong?.id]
  );

  // Next / Previous navigation with direction tracking
  const handleNext = useCallback(() => {
    if (activeSetlistIndex < setlistSongs.length - 1) {
      setDirection(1);
      setActiveSetlistIndex(activeSetlistIndex + 1);
      // Reset scroll position and auto-scroll state on song change
      updateStageSettings({ isAutoScrolling: false });
    }
  }, [activeSetlistIndex, setlistSongs.length, setActiveSetlistIndex, updateStageSettings]);

  const handlePrev = useCallback(() => {
    if (activeSetlistIndex > 0) {
      setDirection(-1);
      setActiveSetlistIndex(activeSetlistIndex - 1);
      updateStageSettings({ isAutoScrolling: false });
    }
  }, [activeSetlistIndex, setActiveSetlistIndex, updateStageSettings]);

  // Touch Swipe for mobile/tablet
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) {
      setTouchStartX(null);
      setTouchStartY(null);
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select, [role="dialog"], [role="menu"], [data-chord-trigger="true"], [data-diagram-strip="true"], [data-edge-swipe-ignore="true"], .overflow-x-auto')) {
      setTouchStartX(null);
      setTouchStartY(null);
      return;
    }
    setTouchStartX(e.touches[0].clientX);
    setTouchStartY(e.touches[0].clientY);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null || touchStartY === null || e.changedTouches.length !== 1) {
      setTouchStartX(null);
      setTouchStartY(null);
      return;
    }
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const diffX = touchStartX - touchEndX;
    const diffY = touchStartY - touchEndY;

    // Minimum swipe threshold 60px and must be predominantly horizontal
    if (Math.abs(diffX) > 60 && Math.abs(diffX) > Math.abs(diffY) * 1.3) {
      if (diffX > 0) {
        handleNext();
      } else {
        handlePrev();
      }
    }
    setTouchStartX(null);
    setTouchStartY(null);
  };

  const handleTouchCancel = () => {
    setTouchStartX(null);
    setTouchStartY(null);
  };

  // Register MIDI Remote Handlers for live performance (Next/Prev Song & Auto-scroll)
  useEffect(() => {
    const unsubNext = registerActionHandler('next_song', () => {
      handleNext();
    });

    const unsubPrev = registerActionHandler('prev_song', () => {
      handlePrev();
    });

    const unsubToggleAuto = registerActionHandler('toggle_autoscroll', () => {
      updateStageSettings({ isAutoScrolling: !stageSettings.isAutoScrolling });
    });

    const unsubSpeedUp = registerActionHandler('speed_up_autoscroll', () => {
      updateStageSettings({ 
        autoScrollSpeed: Math.min(10, (stageSettings.autoScrollSpeed || 3) + 1) 
      });
    });

    const unsubSpeedDown = registerActionHandler('speed_down_autoscroll', () => {
      updateStageSettings({ 
        autoScrollSpeed: Math.max(1, (stageSettings.autoScrollSpeed || 3) - 1) 
      });
    });

    return () => {
      unsubNext();
      unsubPrev();
      unsubToggleAuto();
      unsubSpeedUp();
      unsubSpeedDown();
    };
  }, [handleNext, handlePrev, stageSettings.isAutoScrolling, stageSettings.autoScrollSpeed, updateStageSettings, registerActionHandler]);

  if (!liveSetlist || setlistSongs.length === 0) {
    return (
      <div className="fixed inset-0 top-[var(--app-header-offset)] pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)] z-40 bg-[#F4F6F9] dark:bg-[#0A0A0B] flex flex-col items-center justify-center p-6 text-center text-slate-900 dark:text-[#E0E0E0]">
        <ListMusic className="w-12 h-12 text-slate-500 dark:text-gray-600 mb-4" />
        <h2 className="text-base font-bold text-slate-800 dark:text-gray-200">Cette setlist ne contient aucun chant</h2>
        <p className="text-xs text-gray-500 mt-1 mb-6">
          Ajoutez des morceaux à votre setlist avant de lancer le mode Scène Live.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl sm:rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-500 text-white font-semibold text-xs shadow-sm transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 cursor-pointer"
        >
          Retour aux setlists
        </button>
      </div>
    );
  }

  return (
    <div 
      className={`fixed inset-0 ${isFullscreen ? 'top-0 pt-[var(--safe-top)] z-50' : 'top-[var(--app-header-offset)] z-30'} pl-[var(--safe-left)] pr-[var(--safe-right)] bg-[#F4F6F9] dark:bg-[#0A0A0B] flex flex-col text-slate-900 dark:text-[#E0E0E0] overflow-hidden transition-all print:static print:inset-auto print:top-0 print:pt-0 print:px-0 print:w-full print:h-auto print:overflow-visible print:bg-white print:text-black`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      {/* Embedded Active Song Reader with animated transition */}
      <div className="flex-1 min-h-0 relative overflow-hidden bg-[#F4F6F9] dark:bg-[#0A0A0B] print:static print:overflow-visible print:h-auto print:w-full print:bg-white">
        <AnimatePresence initial={false} custom={direction}>
          {currentSong && (
            <motion.div
              key={`${currentSong.id}-${activeSetlistIndex}`}
              custom={direction}
              variants={songTransitionVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{
                x: { type: 'spring', stiffness: 320, damping: 32, mass: 0.8 },
                opacity: { duration: 0.2, ease: 'easeInOut' }
              }}
              className="w-full h-full absolute inset-0 flex flex-col overflow-hidden print:static print:inset-auto print:overflow-visible print:h-auto print:w-full"
            >
              <SongReader
                song={currentSong}
                setlistId={liveSetlist.id}
                onBack={onClose}
                onNext={activeSetlistIndex < setlistSongs.length - 1 ? handleNext : undefined}
                onPrev={activeSetlistIndex > 0 ? handlePrev : undefined}
                hasNext={activeSetlistIndex < setlistSongs.length - 1}
                hasPrev={activeSetlistIndex > 0}
                setlistContextName={liveSetlist.name}
                setlistDirectorName={setlistDirectorName}
                songLeadName={currentSongLead.name || undefined}
                setlistPosition={{ current: activeSetlistIndex + 1, total: setlistSongs.length }}
                autoScrollPanelOpen={isAutoScrollPanelActive}
                onAutoScrollPanelChange={setIsAutoScrollPanelActive}
                isFullscreen={isFullscreen}
                onToggleFullscreen={toggleFullscreen}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Modal d'ajout rapide de chants pendant le mode Live */}
      {isLiveAddSongModalOpen && liveSetlist && (
        <SetlistAddSongsModal
          isOpen={isLiveAddSongModalOpen}
          onClose={() => setIsLiveAddSongModalOpen(false)}
          setlist={liveSetlist}
          songs={songs}
          onToggleSong={handleToggleSongInSetlist}
          onAddMultipleSongs={handleAddMultipleSongs}
          onRemoveMultipleSongs={handleRemoveMultipleSongs}
        />
      )}
    </div>
  );
};
