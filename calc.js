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

/** 確認番号：動画の記号 - 横幅(mm。パソコンは画面、スマホは動画) - けた確認 */
export function confirmCode(videoKey, widthPx, scale) {
  const mm = Math.round(widthPx / scale);
  const sum = [...`${videoKey}${mm}`].reduce((s, c, i) => s + c.charCodeAt(0) * (i + 3), 0);
  return `${videoKey.toUpperCase()}-${mm}-${sum % 97}`;
}

/** 前に合わせた大きさを使ってよいのは、画面と拡大率が同じときだけ */
export function savedScaleFor(saved, screenInfo) {
  if (!saved || saved.dpr !== screenInfo.dpr || saved.w !== screenInfo.w || saved.h !== screenInfo.h) return null;
  try { return pxPerMm(saved.cardPx) ? saved.cardPx : null; } catch { return null; }
}

const PHONE_MAX_SHORT_SIDE = 600, TABLET_MAX_LONG_SIDE = 1400;
export function deviceKind({ coarse, hasMouse = false, w, h }) {
  if (!coarse) return "computer";
  if (Math.min(w, h) < PHONE_MAX_SHORT_SIDE) return "phone";
  if (hasMouse) return "computer"; // 画面にさわれるパソコン
  return Math.max(w, h) <= TABLET_MAX_LONG_SIDE ? "tablet" : "computer";
}

/** スマホで流す動画の横幅(mm)。入るかぎり同じ大きさにそろえる。カードより小さくなるときは null */
const PHONE_PICTURE_MM = 110;
export function phonePictureMm(area, scale) {
  const widest = Math.min(area.width, area.height * RATIO) / scale;
  return widest < CARD_MM.width ? null : Math.min(PHONE_PICTURE_MM, widest);
}

/** スマホは向きを変えると縦と横の数字が入れ替わるので、いつも横長でくらべる */
export function landscapeScreen({ dpr, w, h }) {
  return { dpr, w: Math.max(w, h), h: Math.min(w, h) };
}

const SEEK_SLACK_S = 1;
export function isSkip(to, seenUntil) { return to > seenUntil + SEEK_SLACK_S; }
