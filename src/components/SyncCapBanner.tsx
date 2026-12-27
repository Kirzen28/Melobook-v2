import React, { useMemo, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SYNC_SOFT_CAPS } from '../context/appContextShared';

export function getReachedSyncCaps(counts: {
  songs: number;
  setlists: number;
  members: number;
  customPads: number;
}): string[] {
  const hit: string[] = [];
  if (counts.songs >= SYNC_SOFT_CAPS.songs) hit.push(`chants (${SYNC_SOFT_CAPS.songs})`);
  if (counts.setlists >= SYNC_SOFT_CAPS.setlists) hit.push(`setlists (${SYNC_SOFT_CAPS.setlists})`);
  if (counts.members >= SYNC_SOFT_CAPS.members) hit.push(`membres (${SYNC_SOFT_CAPS.members})`);
  if (counts.customPads >= SYNC_SOFT_CAPS.customPads) hit.push(`pads (${SYNC_SOFT_CAPS.customPads})`);
  return hit;
}

export const SyncCapBanner: React.FC = React.memo(() => {
  const { songs, setlists, allUsers, customPads, currentGroup } = useApp();
  const [dismissedSig, setDismissedSig] = useState<string>('');

  const reachedCaps = useMemo(
    () =>
      getReachedSyncCaps({
        songs: songs.length,
        setlists: setlists.length,
        members: allUsers.length,
        customPads: customPads.length,
      }),
    [songs.length, setlists.length, allUsers.length, customPads.length]
  );

  const sig = `${currentGroup?.id || 'none'}:${reachedCaps.join('|')}`;
  if (reachedCaps.length === 0 || dismissedSig === sig) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print border-b border-amber-500/35 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-100"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="truncate">
            Limite de synchro atteinte : <strong className="font-semibold">{reachedCaps.join(', ')}</strong>. Les éléments au-delà peuvent être masqués.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setDismissedSig(sig)}
          aria-label="Masquer l'alerte de limite"
          title="Masquer"
          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});
