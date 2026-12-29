import React, { useCallback, useEffect, useRef, useState } from 'react';

export const MIN_BPM = 30;
export const MAX_BPM = 260;
const TICK_SPACING = 10; // px per 1 BPM
const VISIBLE_RADIUS = 24; // ticks rendered on each side of current value

export interface BpmRulerWheelProps {
  value: number;
  onChange: (bpm: number) => void;
  min?: number;
  max?: number;
  ariaLabel?: string;
}

const clampBpm = (bpm: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Math.round(bpm)));

export const BpmRulerWheel: React.FC<BpmRulerWheelProps> = ({
  value,
  onChange,
  min = MIN_BPM,
  max = MAX_BPM,
  ariaLabel = 'Sélecteur de tempo BPM',
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startValue: number; lastEmitted: number; pointerId: number } | null>(null);
  const [visualOffsetPx, setVisualOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const safeValue = clampBpm(value, min, max);
  const valueRef = useRef(safeValue);
  valueRef.current = safeValue;

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Non-passive wheel listener so vertical scrolling on the ruler adjusts BPM without scrolling the sheet
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    let accum = 0;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      accum += rawDelta;
      const step = Math.trunc(accum / 20);
      if (step !== 0) {
        accum -= step * 20;
        const next = clampBpm(valueRef.current + step, min, max);
        if (next !== valueRef.current) {
          onChangeRef.current(next);
        }
      }
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [min, max]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startValue: valueRef.current,
      lastEmitted: valueRef.current,
      pointerId: e.pointerId,
    };
    setIsDragging(true);
    setVisualOffsetPx(0);
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const floatBpm = drag.startValue - dx / TICK_SPACING;
    const clampedFloat = Math.max(min, Math.min(max, floatBpm));
    const snapped = clampBpm(clampedFloat, min, max);
    setVisualOffsetPx((snapped - clampedFloat) * TICK_SPACING);
    if (snapped !== drag.lastEmitted) {
      drag.lastEmitted = snapped;
      onChangeRef.current(snapped);
    }
  }, [min, max]);

  const endDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setIsDragging(false);
    setVisualOffsetPx(0);
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 1;
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = safeValue + step;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = safeValue - step;
    else if (e.key === 'PageUp') next = safeValue + 10;
    else if (e.key === 'PageDown') next = safeValue - 10;
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;
    if (next !== null) {
      e.preventDefault();
      onChange(clampBpm(next, min, max));
    }
  }, [safeValue, min, max, onChange]);

  const startTick = Math.max(min, safeValue - VISIBLE_RADIUS);
  const endTick = Math.min(max, safeValue + VISIBLE_RADIUS);
  const ticks: number[] = [];
  for (let t = startTick; t <= endTick; t += 1) {
    ticks.push(t);
  }

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={safeValue}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={handleKeyDown}
      className={`relative h-14 w-full overflow-hidden rounded-xl bg-[#EDF1F5] dark:bg-[#101014] border border-slate-300/90 dark:border-[#2A2A34] touch-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 transition-colors ${
        isDragging ? 'cursor-grabbing border-emerald-500/50 dark:border-emerald-500/40' : 'cursor-grab hover:border-slate-400 dark:hover:border-[#3A3A46]'
      }`}
    >
      {/* Tick strip anchored relative to horizontal center */}
      <div
        className="absolute inset-0 will-change-transform"
        style={{
          transform: `translate3d(${visualOffsetPx}px, 0, 0)`,
        }}
      >
        {ticks.map((bpm) => {
          const offsetPx = (bpm - safeValue) * TICK_SPACING;
          const isMajor = bpm % 10 === 0;
          const isMid = !isMajor && bpm % 5 === 0;
          return (
            <div
              key={bpm}
              style={{
                left: `calc(50% + ${offsetPx}px)`,
              }}
              className="absolute top-2 -translate-x-1/2 flex flex-col items-center pointer-events-none"
            >
              <span
                className={
                  isMajor
                    ? 'w-[1.5px] h-5 rounded-full bg-slate-500 dark:bg-gray-300'
                    : isMid
                      ? 'w-[1.5px] h-3.5 rounded-full bg-slate-400 dark:bg-gray-400'
                      : 'w-px h-2.5 rounded-full bg-slate-300 dark:bg-[#3A3A46]'
                }
              />
              {isMajor && (
                <span className="mt-1.5 text-[10px] font-mono tabular-nums font-semibold leading-none text-slate-500 dark:text-gray-400">
                  {bpm}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Subtle edge fade matching track surface */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#EDF1F5] dark:from-[#101014] to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#EDF1F5] dark:from-[#101014] to-transparent"
      />

      {/* Fixed central emerald needle */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1.5 -translate-x-1/2 w-[3px] h-7 rounded-full bg-emerald-600 dark:bg-emerald-400 shadow-xs"
      />
    </div>
  );
};
