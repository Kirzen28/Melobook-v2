import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { shouldDismissSwipeDown } from '../utils/stageDockUtils';

interface ResponsivePopoverSheetProps {
  onClose: () => void;
  desktopClassName: string;
  desktopStyle?: React.CSSProperties;
  mobileTitle?: string;
  ariaLabel: string;
  children: React.ReactNode;
}

export const ResponsivePopoverSheet: React.FC<ResponsivePopoverSheetProps> = ({
  onClose,
  desktopClassName,
  desktopStyle,
  mobileTitle,
  ariaLabel,
  children,
}) => {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false
  );
  const [dragY, setDragY] = useState<number>(0);
  const dragStartRef = useRef<{ y: number; t: number } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const handleChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    dragStartRef.current = { y: e.touches[0].clientY, t: Date.now() };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - start.y;
    setDragY(dy > 0 ? dy : 0);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) {
      setDragY(0);
      return;
    }
    const dy = e.changedTouches[0].clientY - start.y;
    const elapsed = Date.now() - start.t;
    setDragY(0);
    if (shouldDismissSwipeDown(dy, elapsed)) {
      onClose();
    }
  };

  if (!isMobile) {
    return (
      <>
        <div className="fixed inset-0 z-40" onClick={onClose} />
        <div style={desktopStyle} className={desktopClassName}>
          {children}
        </div>
      </>
    );
  }

  return createPortal(
    <>
      <div
        className="no-print fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-150"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        style={{
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          transition: dragY > 0 ? 'none' : 'transform 180ms ease-out',
        }}
        className="no-print fixed inset-x-0 bottom-0 z-[71] max-h-[calc(100dvh-var(--safe-top)-1rem)] flex flex-col bg-slate-50 dark:bg-[#16161A] border-t border-slate-300 dark:border-[#2E2E36] rounded-t-2xl shadow-2xl pb-[max(0.75rem,var(--safe-bottom))] pl-[var(--safe-left)] pr-[var(--safe-right)] animate-in slide-in-from-bottom duration-200 box-border text-xs"
      >
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="shrink-0 pt-2.5 pb-2 px-3.5 flex flex-col items-center gap-2 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <span
            aria-hidden="true"
            className="w-10 h-1 rounded-full bg-slate-300 dark:bg-[#3A3A44]"
          />
          {mobileTitle && (
            <div className="w-full flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200 dark:border-[#26262E]">
              <span className="font-bold text-slate-800 dark:text-gray-100 text-xs truncate">
                {mobileTitle}
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl sm:rounded-lg bg-white dark:bg-[#101014] hover:bg-slate-200/70 dark:hover:bg-[#22222C] border border-slate-300 dark:border-[#2E2E38] text-slate-600 dark:text-gray-300 flex items-center justify-center cursor-pointer shrink-0 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
        <div className="overflow-y-auto custom-scrollbar px-3.5 pb-2">
          {children}
        </div>
      </div>
    </>,
    document.body
  );
};
