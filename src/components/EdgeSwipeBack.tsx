import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { globalModalStack } from '../utils/modalStack';
import {
  SwipeEdge,
  detectSwipeEdge,
  evaluateEdgeSwipe,
  shouldIgnoreEdgeSwipeTarget,
} from '../utils/edgeSwipeUtils';

interface ActiveSwipeIndicator {
  edge: SwipeEdge;
  y: number;
  progress: number;
  triggered: boolean;
}

interface SwipeSession {
  edge: SwipeEdge;
  startX: number;
  startY: number;
  startTime: number;
  mode: 'modal' | 'tab';
}

export const EdgeSwipeBack: React.FC = () => {
  const { activeTab, canGoBackTab, goBackTab, stageSettings } = useApp();
  const [indicator, setIndicator] = useState<ActiveSwipeIndicator | null>(null);

  const sessionRef = useRef<SwipeSession | null>(null);
  const activeTabRef = useRef(activeTab);
  const canGoBackTabRef = useRef(canGoBackTab);
  const goBackTabRef = useRef(goBackTab);

  activeTabRef.current = activeTab;
  canGoBackTabRef.current = canGoBackTab;
  goBackTabRef.current = goBackTab;

  useEffect(() => {
    const clearSession = () => {
      sessionRef.current = null;
      setIndicator(null);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || e.defaultPrevented) {
        clearSession();
        return;
      }

      const touch = e.touches[0];
      const edge = detectSwipeEdge(touch.clientX, window.innerWidth);
      if (!edge) {
        sessionRef.current = null;
        return;
      }

      if (shouldIgnoreEdgeSwipeTarget(e.target)) {
        sessionRef.current = null;
        return;
      }

      const modalCount = globalModalStack.size();
      let mode: 'modal' | 'tab';
      if (modalCount > 0) {
        // Respect non-dismissible / busy modals: never fall through to tab navigation.
        if (!globalModalStack.canCloseTop()) {
          sessionRef.current = null;
          return;
        }
        mode = 'modal';
      } else {
        // Preserve Stage horizontal song swipe and prevent accidental Stage exit.
        if (activeTabRef.current === 'stage' || !canGoBackTabRef.current) {
          sessionRef.current = null;
          return;
        }
        mode = 'tab';
      }

      sessionRef.current = {
        edge,
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: Date.now(),
        mode,
      };
    };

    const handleTouchMove = (e: TouchEvent) => {
      const session = sessionRef.current;
      if (!session) return;
      if (e.touches.length !== 1) {
        clearSession();
        return;
      }

      const touch = e.touches[0];
      const result = evaluateEdgeSwipe(
        session.edge,
        touch.clientX - session.startX,
        touch.clientY - session.startY,
        Date.now() - session.startTime
      );

      if (result.cancelled) {
        clearSession();
        return;
      }

      if (!result.valid) return;

      const minY = 96;
      const maxY = Math.max(minY, window.innerHeight - 96);
      const clampedY = Math.min(maxY, Math.max(minY, touch.clientY));

      setIndicator({
        edge: session.edge,
        y: clampedY,
        progress: result.progress,
        triggered: result.triggered,
      });
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const session = sessionRef.current;
      clearSession();
      if (!session || e.changedTouches.length !== 1) return;

      const touch = e.changedTouches[0];
      const result = evaluateEdgeSwipe(
        session.edge,
        touch.clientX - session.startX,
        touch.clientY - session.startY,
        Date.now() - session.startTime
      );

      if (!result.triggered) return;

      if (session.mode === 'modal') {
        globalModalStack.handleEscape();
      } else if (globalModalStack.size() === 0 && activeTabRef.current !== 'stage') {
        goBackTabRef.current();
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', clearSession, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', clearSession);
    };
  }, []);

  if (!indicator) return null;

  const isLeft = indicator.edge === 'left';
  const offsetPx = Math.round(indicator.progress * 26);
  const scale = 0.85 + indicator.progress * 0.15;
  const opacity = 0.35 + indicator.progress * 0.65;
  const motionClass = stageSettings.reduceMotion
    ? ''
    : 'transition-colors duration-100';

  return (
    <div
      aria-hidden="true"
      className="fixed z-[9999] pointer-events-none no-print"
      style={{
        top: `${indicator.y}px`,
        [isLeft ? 'left' : 'right']: 0,
        transform: `translate3d(${isLeft ? offsetPx : -offsetPx}px, -50%, 0) scale(${scale})`,
        opacity,
      }}
    >
      <div
        className={`flex items-center justify-center w-9 h-9 rounded-full border shadow-lg backdrop-blur-md ${motionClass} ${
          indicator.triggered
            ? 'bg-blue-600 border-blue-500 text-white'
            : 'bg-white/90 dark:bg-[#1C1C20]/90 border-slate-300/80 dark:border-white/15 text-slate-700 dark:text-gray-200'
        }`}
      >
        {isLeft ? (
          <ChevronRight className="w-5 h-5" />
        ) : (
          <ChevronLeft className="w-5 h-5" />
        )}
      </div>
    </div>
  );
};
