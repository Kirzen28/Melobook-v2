type LeaveGuard = (onProceed: () => void) => boolean;

let activeGuard: LeaveGuard | null = null;
let bypassDepth = 0;

export function setEditorLeaveGuard(guard: LeaveGuard | null): () => void {
  activeGuard = guard;
  return () => {
    if (activeGuard === guard) activeGuard = null;
  };
}

/** Runs `onProceed` immediately unless the active editor blocks it to confirm unsaved edits. */
export function requestLeaveEditor(onProceed: () => void): void {
  if (bypassDepth === 0 && activeGuard && activeGuard(onProceed)) return;
  onProceed();
}

/** Runs `action` while temporarily skipping the active editor leave guard. */
export function bypassEditorLeaveGuard<T>(action: () => T): T {
  bypassDepth += 1;
  try {
    return action();
  } finally {
    bypassDepth -= 1;
  }
}
