import { useEffect, useRef, useState } from 'react';

export interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void) => void;
  removeEventListener?: (type: 'release', listener: () => void) => void;
}

export interface WakeLockNavigatorLike {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

export interface WakeLockState {
  isSupported: boolean;
  isActive: boolean;
}

/**
 * Pure controller helper for Screen Wake Lock acquisition, visibility rebind, and cleanup.
 * Exported separately so it can be unit-tested without DOM rendering overhead.
 */
export function createWakeLockController(
  nav: WakeLockNavigatorLike | undefined,
  doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'> | undefined,
  onStatusChange: (status: WakeLockState) => void
) {
  const isSupported = Boolean(nav?.wakeLock && typeof nav.wakeLock.request === 'function');
  let sentinel: WakeLockSentinelLike | null = null;
  let disposed = false;
  let enabled = false;

  const emit = (active: boolean) => {
    if (!disposed) {
      onStatusChange({ isSupported, isActive: active });
    }
  };

  const handleRelease = () => {
    sentinel = null;
    emit(false);
  };

  let inFlightAcquire: Promise<void> | null = null;

  const acquire = async () => {
    if (disposed || !enabled) return;
    if (!isSupported) {
      emit(false);
      return;
    }
    if (doc && doc.visibilityState === 'hidden') return;
    if (sentinel && !sentinel.released) {
      emit(true);
      return;
    }
    if (inFlightAcquire) {
      await inFlightAcquire;
      return;
    }

    inFlightAcquire = (async () => {
      try {
        const nextSentinel = await nav!.wakeLock!.request('screen');
        if (disposed || !enabled) {
          await nextSentinel.release().catch(() => {});
          return;
        }
        sentinel = nextSentinel;
        nextSentinel.addEventListener?.('release', handleRelease);
        emit(true);
      } catch {
        sentinel = null;
        emit(false);
      } finally {
        inFlightAcquire = null;
      }
    })();

    await inFlightAcquire;
  };

  const release = async () => {
    const current = sentinel;
    sentinel = null;
    if (current) {
      current.removeEventListener?.('release', handleRelease);
      try {
        if (!current.released) {
          await current.release();
        }
      } catch {
        // Ignore release errors on already-released sentinels
      }
    }
    emit(false);
  };

  const handleVisibilityChange = () => {
    if (doc && doc.visibilityState === 'visible' && enabled && !disposed) {
      void acquire();
    }
  };

  if (doc) {
    doc.addEventListener('visibilitychange', handleVisibilityChange);
  }

  return {
    isSupported,
    setEnabled: (nextEnabled: boolean) => {
      enabled = nextEnabled;
      if (enabled) {
        void acquire();
      } else {
        void release();
      }
    },
    destroy: () => {
      disposed = true;
      enabled = false;
      if (doc) {
        doc.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      void release();
    },
  };
}

export function useWakeLock(enabled: boolean): WakeLockState {
  const [state, setState] = useState<WakeLockState>(() => ({
    isSupported:
      typeof navigator !== 'undefined' &&
      Boolean((navigator as unknown as WakeLockNavigatorLike).wakeLock?.request),
    isActive: false,
  }));

  const controllerRef = useRef<ReturnType<typeof createWakeLockController> | null>(null);

  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof document === 'undefined') return;
    const controller = createWakeLockController(
      navigator as unknown as WakeLockNavigatorLike,
      document,
      setState
    );
    controllerRef.current = controller;
    controller.setEnabled(enabled);

    return () => {
      controller.destroy();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.setEnabled(enabled);
  }, [enabled]);

  return state;
}
