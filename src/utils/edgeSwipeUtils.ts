export type SwipeEdge = 'left' | 'right';

export const EDGE_SWIPE_ZONE_PX = 28;
export const EDGE_SWIPE_TRIGGER_PX = 68;
export const EDGE_SWIPE_FLICK_PX = 40;
export const EDGE_SWIPE_FLICK_MS = 250;
export const EDGE_SWIPE_DEADZONE_PX = 10;
export const EDGE_SWIPE_AXIS_RATIO = 1.5;
export const MAX_TAB_HISTORY_SIZE = 20;

export interface EdgeSwipeEvaluation {
  valid: boolean;
  progress: number;
  triggered: boolean;
  cancelled: boolean;
}

export function detectSwipeEdge(
  startX: number,
  viewportWidth: number,
  edgeZonePx: number = EDGE_SWIPE_ZONE_PX
): SwipeEdge | null {
  if (!Number.isFinite(startX) || !Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return null;
  }
  if (startX >= 0 && startX <= edgeZonePx) return 'left';
  if (startX >= viewportWidth - edgeZonePx && startX <= viewportWidth) return 'right';
  return null;
}

export function evaluateEdgeSwipe(
  edge: SwipeEdge,
  dx: number,
  dy: number,
  elapsedMs: number
): EdgeSwipeEvaluation {
  const inward = edge === 'left' ? dx : -dx;
  const absY = Math.abs(dy);

  if (inward < -12) {
    return { valid: false, progress: 0, triggered: false, cancelled: true };
  }

  const distance = Math.max(Math.abs(inward), absY);
  if (distance >= EDGE_SWIPE_DEADZONE_PX && inward < absY * EDGE_SWIPE_AXIS_RATIO) {
    return { valid: false, progress: 0, triggered: false, cancelled: true };
  }

  if (inward < EDGE_SWIPE_DEADZONE_PX) {
    return { valid: false, progress: 0, triggered: false, cancelled: false };
  }

  const progress = Math.min(1, Math.max(0, inward / EDGE_SWIPE_TRIGGER_PX));
  const isFlick =
    elapsedMs > 0 &&
    elapsedMs <= EDGE_SWIPE_FLICK_MS &&
    inward >= EDGE_SWIPE_FLICK_PX &&
    inward >= absY * EDGE_SWIPE_AXIS_RATIO;
  const triggered = inward >= EDGE_SWIPE_TRIGGER_PX || isFlick;

  return { valid: true, progress, triggered, cancelled: false };
}

export function shouldIgnoreEdgeSwipeTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as HTMLElement).closest !== 'function') return false;
  const el = target as HTMLElement;
  if (el.closest('input[type="range"], [data-edge-swipe-ignore="true"], [data-app-select-portal="true"]')) {
    return true;
  }

  // Only block inside horizontal scrollers that actually overflow horizontally.
  let current: HTMLElement | null = el;
  while (current) {
    const className = typeof current.className === 'string' ? current.className : '';
    if (
      (className.includes('overflow-x-auto') || className.includes('overflow-x-scroll')) &&
      current.scrollWidth > current.clientWidth + 2
    ) {
      return true;
    }
    current = current.parentElement;
  }
  return false;
}

export function pushTabHistory<T extends string>(
  history: readonly T[],
  tab: T,
  maxSize: number = MAX_TAB_HISTORY_SIZE
): T[] {
  if (history.length > 0 && history[history.length - 1] === tab) {
    return history as T[];
  }
  const next = [...history, tab];
  return next.length > maxSize ? next.slice(next.length - maxSize) : next;
}

export function resolvePreviousTab<T extends string>(
  history: readonly T[],
  currentTab: T,
  canAccessTab: (tab: T) => boolean
): { tab: T; nextHistory: T[] } | null {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const candidate = history[i];
    if (candidate === currentTab) continue;
    if (!canAccessTab(candidate)) continue;
    return {
      tab: candidate,
      nextHistory: history.slice(0, i + 1),
    };
  }
  return null;
}
