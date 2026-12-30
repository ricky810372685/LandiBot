export function computeFullWidthWatermarkSize(letterCount: number): string {
  const preferred = letterCount <= 5 ? 'clamp(132px, 16vw, 236px)'
    : letterCount <= 7 ? 'clamp(108px, 13vw, 196px)'
    : letterCount <= 10 ? 'clamp(84px, 10vw, 152px)' : 'clamp(64px, 7.6vw, 118px)';
  return `min(${preferred}, calc((100vw - 80px) / ${Math.max(1, letterCount)}))`;
}
