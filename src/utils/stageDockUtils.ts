export const MIN_SCROLL_SPEED = 0.5;
export const MAX_SCROLL_SPEED = 3;
export const SCROLL_SPEED_STEP = 0.25;

export function clampScrollSpeed(value: number): number {
  if (!Number.isFinite(value)) return 1;
  const snapped = Math.round(value / SCROLL_SPEED_STEP) * SCROLL_SPEED_STEP;
  return Math.max(MIN_SCROLL_SPEED, Math.min(MAX_SCROLL_SPEED, Number(snapped.toFixed(2))));
}

export function stepScrollSpeed(current: number, direction: -1 | 1): number {
  return clampScrollSpeed(current + direction * SCROLL_SPEED_STEP);
}

export function resolveInitialDockExpanded(savedValue: string | null, isMobile: boolean): boolean {
  if (savedValue === 'true') return true;
  if (savedValue === 'false') return false;
  return !isMobile;
}

export function resolveHorizontalSwipeDirection(
  dx: number,
  dy: number,
  elapsedMs: number
): 'next' | 'prev' | null {
  const MIN_SWIPE_PX = 80;
  const MAX_SWIPE_MS = 600;
  const AXIS_RATIO = 1.8;

  if (elapsedMs <= 0 || elapsedMs > MAX_SWIPE_MS) return null;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < MIN_SWIPE_PX || absX < absY * AXIS_RATIO) return null;
  return dx < 0 ? 'next' : 'prev';
}

export function shouldDismissSwipeDown(dy: number, elapsedMs: number): boolean {
  if (dy <= 0) return false;
  if (dy >= 72) return true;
  return elapsedMs > 0 && elapsedMs <= 250 && dy >= 40;
}

export const DOCK_IDLE_DELAY_MS = 3500;

export const SCROLL_SPEED_PRESETS: ReadonlyArray<{ value: number; hint?: string }> = [
  { value: 0.5, hint: 'Lent' },
  { value: 0.75 },
  { value: 1, hint: 'Normal' },
  { value: 1.25 },
  { value: 1.5 },
  { value: 2, hint: 'Rapide' },
  { value: 2.5 },
  { value: 3 },
];

export function formatRemainingScrollTime(
  durationSeconds: number,
  speedMultiplier: number,
  ratio: number
): string {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return '0:00';
  const safeSpeed = Number.isFinite(speedMultiplier) && speedMultiplier > 0 ? speedMultiplier : 1;
  const clampedRatio = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  const remaining = Math.max(0, Math.round((durationSeconds / safeSpeed) * (1 - clampedRatio)));
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

