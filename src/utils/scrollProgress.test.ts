import test from 'node:test';
import assert from 'node:assert/strict';
import { computeScrollMetrics } from './scrollProgress';

test('computeScrollMetrics returns zeroed metrics when content is not scrollable', () => {
  assert.deepEqual(computeScrollMetrics(0, 500, 600), {
    ratio: 0,
    percent: 0,
    shouldShowBackToTop: false
  });
  assert.deepEqual(computeScrollMetrics(100, 600, 600), {
    ratio: 0,
    percent: 0,
    shouldShowBackToTop: false
  });
});

test('computeScrollMetrics clamps ratio and only enables back-to-top above 15%', () => {
  assert.deepEqual(computeScrollMetrics(150, 1600, 600), {
    ratio: 0.15,
    percent: 15,
    shouldShowBackToTop: false
  });
  assert.deepEqual(computeScrollMetrics(160, 1600, 600), {
    ratio: 0.16,
    percent: 16,
    shouldShowBackToTop: true
  });
  assert.deepEqual(computeScrollMetrics(1500, 1600, 600), {
    ratio: 1,
    percent: 100,
    shouldShowBackToTop: true
  });
  assert.deepEqual(computeScrollMetrics(-50, 1600, 600), {
    ratio: 0,
    percent: 0,
    shouldShowBackToTop: false
  });
});
