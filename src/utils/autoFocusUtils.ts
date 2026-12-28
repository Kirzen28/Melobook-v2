export function canAutoFocusSearch(
  win: { matchMedia?: (query: string) => { matches: boolean } } | undefined =
    typeof window !== 'undefined' ? window : undefined
): boolean {
  if (!win || typeof win.matchMedia !== 'function') return false;
  if (win.matchMedia('(pointer: coarse)').matches) return false;
  if (win.matchMedia('(max-width: 639px)').matches) return false;
  return true;
}
