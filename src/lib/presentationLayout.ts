// Estimate the text color from pixels removed from the background. PDF.js
// exposes text geometry but not the fill color in getTextContent().
export function estimateTextColor(original: ImageData, background: ImageData, bounds: { x: number; y: number; width: number; height: number }): string | null {
  const left = Math.max(0, Math.floor(bounds.x));
  const top = Math.max(0, Math.floor(bounds.y));
  const right = Math.min(original.width, Math.ceil(bounds.x + bounds.width));
  const bottom = Math.min(original.height, Math.ceil(bounds.y + bounds.height));
  const step = Math.max(1, Math.floor(Math.sqrt(Math.max(0, (right - left) * (bottom - top)) / 6000)));
  const bins = new Map<string, { count: number; r: number; g: number; b: number }>();
  for (let y = top; y < bottom; y += step) for (let x = left; x < right; x += step) {
    const index = (y * original.width + x) * 4;
    const r = original.data[index], g = original.data[index + 1], b = original.data[index + 2];
    const difference = Math.abs(r - background.data[index]) + Math.abs(g - background.data[index + 1]) + Math.abs(b - background.data[index + 2]);
    if (difference < 90) continue;
    const key = `${r >> 5},${g >> 5},${b >> 5}`;
    const bin = bins.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bin.count++; bin.r += r; bin.g += g; bin.b += b; bins.set(key, bin);
  }
  const best = [...bins.values()].sort((a, b) => b.count - a.count)[0];
  if (!best) return null;
  return [best.r, best.g, best.b].map((value) => Math.round(value / best.count).toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Detect visible marks removed outside the text boxes we know how to rebuild. */
export function hasUnmappedTextPixels(original: ImageData, background: ImageData, boxes: Array<{ x: number; y: number; width: number; height: number }>): boolean {
  const coverage = new Uint8Array(original.width * original.height);
  for (const box of boxes) {
    const left = Math.max(0, Math.floor(box.x));
    const right = Math.min(original.width, Math.ceil(box.x + box.width));
    const top = Math.max(0, Math.floor(box.y));
    const bottom = Math.min(original.height, Math.ceil(box.y + box.height));
    if (right <= left || bottom <= top) continue;
    for (let y = top; y < bottom; y++) coverage.fill(1, y * original.width + left, y * original.width + right);
  }
  let unmatched = 0;
  for (let pixel = 0; pixel < coverage.length; pixel++) {
    if (coverage[pixel]) continue;
    const index = pixel * 4;
    const difference = Math.abs(original.data[index] - background.data[index]) + Math.abs(original.data[index + 1] - background.data[index + 1]) + Math.abs(original.data[index + 2] - background.data[index + 2]);
    if (difference > 90 && ++unmatched > 16) return true;
  }
  return false;
}

