import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { useLocalSync } from '../context/LocalSyncContext';
import { WifiOff, Database, ChevronDown, Radio } from 'lucide-react';
import { STAGE_EASE } from '../utils/motionPresets';

export const OfflineIndicator: React.FC = React.memo(() => {
  const { isOnline, songs } = useApp();
  const { openSyncPanel, peers } = useLocalSync();
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={{ duration: 0.18, ease: STAGE_EASE }}
          className="fixed bottom-[max(0.75rem,var(--safe-bottom))] left-[max(0.75rem,var(--safe-left))] z-40"
          role="status"
          aria-live="polite"
        >
          {isCollapsed ? (
            <button
              type="button"
              onClick={() => setIsCollapsed(false)}
              title="Mode hors-ligne actif — Cliquer pour afficher les détails"
              aria-label="Afficher le statut hors-ligne"
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-amber-50/95 dark:bg-amber-950/90 border border-amber-500/50 backdrop-blur-md text-xs font-medium text-amber-800 dark:text-amber-200 shadow-lg flex items-center gap-2 cursor-pointer"
            >
              <WifiOff className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
              <span className="tabular-nums font-semibold">{songs.length}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-amber-50/95 dark:bg-amber-950/90 border border-amber-500/50 backdrop-blur-md pl-3 pr-1.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-200 shadow-xl">
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <WifiOff className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
                <span>Hors-ligne</span>
              </div>
              <span className="hidden sm:inline text-amber-500/60" aria-hidden="true">·</span>
              <div className="hidden sm:flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300/90 whitespace-nowrap">
                <Database className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="tabular-nums">{songs.length} chants en cache</span>
              </div>
              <button
                type="button"
                onClick={() => openSyncPanel('live')}
                className="min-h-[36px] px-2.5 rounded-lg border border-amber-500/50 bg-white/80 dark:bg-amber-900/50 hover:bg-white dark:hover:bg-amber-900/80 text-[11px] font-semibold text-amber-900 dark:text-amber-100 flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Radio className="w-3 h-3 shrink-0" />
                <span>{peers.length > 0 ? `Local (${peers.length})` : 'Sync locale'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsCollapsed(true)}
                aria-label="Réduire l'indicateur hors-ligne"
                title="Réduire"
                className="min-h-[44px] min-w-[44px] -my-1 flex items-center justify-center rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 transition-colors cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
});

