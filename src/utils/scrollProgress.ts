export interface ScrollProgressMetrics {
  ratio: number;
  percent: number;
  shouldShowBackToTop: boolean;
}

export const computeScrollMetrics = (
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
  backToTopThresholdPercent = 15
): ScrollProgressMetrics => {
  const totalScrollable = Math.max(0, scrollHeight - clientHeight);
  if (totalScrollable <= 0) {
    return { ratio: 0, percent: 0, shouldShowBackToTop: false };
  }
  const clampedRatio = Math.min(1, Math.max(0, scrollTop / totalScrollable));
  const percent = Math.round(clampedRatio * 100);
  return {
    ratio: clampedRatio,
    percent,
    shouldShowBackToTop: percent > backToTopThresholdPercent
  };
};
