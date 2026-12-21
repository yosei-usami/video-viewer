// 大きさの計算だけを置く（画面にはさわらない）
export const CARD_MM = { width: 85.6, height: 53.98 };
export const RATIO = 16 / 9;
const MIN_PX_PER_MM = 2, MAX_PX_PER_MM = 12;

export function pxPerMm(cardWidthPx) {
  const v = cardWidthPx / CARD_MM.width;
  if (!Number.isFinite(v) || v < MIN_PX_PER_MM || v > MAX_PX_PER_MM) throw new RangeError("card width out of range");
  return v;
}

export function pictureSizePx(widthMm, scale) {
  return { width: widthMm * scale, height: (widthMm * scale) / RATIO };
}

export function fits(size, area) {
  return size.width <= area.width + 0.5 && size.height <= area.height + 0.5;
}

/** 確認番号：動画の記号 - 画面の横幅(mm) - けた確認 */
export function confirmCode(videoKey, screenWidthPx, scale) {
  const mm = Math.round(screenWidthPx / scale);
  const sum = [...`${videoKey}${mm}`].reduce((s, c, i) => s + c.charCodeAt(0) * (i + 3), 0);
  return `${videoKey.toUpperCase()}-${mm}-${sum % 97}`;
}

/** 前に合わせた大きさを使ってよいのは、画面と拡大率が同じときだけ */
export function savedScaleFor(saved, screenInfo) {
  if (!saved || saved.dpr !== screenInfo.dpr || saved.w !== screenInfo.w || saved.h !== screenInfo.h) return null;
  try { return pxPerMm(saved.cardPx) ? saved.cardPx : null; } catch { return null; }
}
