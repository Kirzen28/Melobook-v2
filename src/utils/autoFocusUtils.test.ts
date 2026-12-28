import assert from 'node:assert/strict';
import { canAutoFocusSearch } from './autoFocusUtils';

const mockWin = (matchesByQuery: Record<string, boolean>) => ({
  matchMedia: (query: string) => ({ matches: Boolean(matchesByQuery[query]) }),
});

assert.equal(canAutoFocusSearch(undefined), false, 'SSR/no window must not autofocus');
assert.equal(canAutoFocusSearch({}), false, 'missing matchMedia must not autofocus');
assert.equal(
  canAutoFocusSearch(mockWin({ '(pointer: coarse)': true, '(max-width: 639px)': false })),
  false,
  'tablet with coarse pointer must not autofocus'
);
assert.equal(
  canAutoFocusSearch(mockWin({ '(pointer: coarse)': false, '(max-width: 639px)': true })),
  false,
  'narrow phone viewport must not autofocus'
);
assert.equal(
  canAutoFocusSearch(mockWin({ '(pointer: coarse)': false, '(max-width: 639px)': false })),
  true,
  'desktop fine pointer >= 640px should autofocus'
);

console.log('autoFocusUtils self-check passed');
