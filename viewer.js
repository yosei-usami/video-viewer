import { VIDEOS, SOUND_CHECK_SRC } from "./config.js";
import { CARD_MM, pxPerMm, pictureSizePx, fits, confirmCode, savedScaleFor, deviceKind, phonePictureMm, landscapeScreen, isSkip } from "./calc.js";

const STORE = "lifesize-card-v1";
const STORE_VOLUME = "lifesize-volume-v1";
const DEFAULT_CARD_PX = 324, DEFAULT_CARD_PX_PHONE = 510;
const CARD_SHAPE = CARD_MM.height / CARD_MM.width;
const PHONE_FRAME_HEIGHT = 0.6; // スマホは枠の幅だけを使うので、低くして1画面に収める
const $ = (id) => document.getElementById(id);
const player = $("player");
const key = new URLSearchParams(location.search).get("m") ?? "";
const video = Object.hasOwn(VIDEOS, key) ? VIDEOS[key] : null;
const screenInfo = () => landscapeScreen({ dpr: window.devicePixelRatio, w: screen.width, h: screen.height });
const device = deviceKind({ coarse: matchMedia("(pointer: coarse)").matches, hasMouse: matchMedia("(any-pointer: fine)").matches, w: screen.width, h: screen.height });
const isPhone = device === "phone";
const isPortrait = () => window.innerHeight > window.innerWidth;

document.body.classList.toggle("is-phone", isPhone);
let cardPx = isPhone ? DEFAULT_CARD_PX_PHONE : DEFAULT_CARD_PX;
let calibratedOn = null;
let finished = false;
let seenUntil = 0;
let shownWidthPx = 0; // 確認番号に入れる横幅

const FULLSCREEN_SETTLE_MS = 300;
const FULLSCREEN_WAIT_MS = 4000;
const PHONE_READY_WAIT_MS = 4000;
const settle = () => new Promise((r) => setTimeout(r, FULLSCREEN_SETTLE_MS));

function show(id) {
  for (const s of document.querySelectorAll("main > section")) s.hidden = s.id !== id;
  scrollTo(0, 0);
}
function stop(title, text, canRetry = false) {
  $("stopTitle").textContent = title; $("stopText").textContent = text; $("retry").hidden = !canRetry; show("stop");
}
function loadSaved() {
  try { return savedScaleFor(JSON.parse(localStorage.getItem(STORE)), screenInfo()); } catch { return null; }
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify({ ...screenInfo(), cardPx })); } catch { /* 保存できなくても、この回は続けられる */ }
}

function tooSmall() {
  stop("この画面では、実物の大きさで見られません", `横幅が約${Math.ceil(video.pictureWidthMm / 10) + 1} cm以上の画面（15インチ以上のパソコンやモニター）で、もう一度開いてください。`, true);
}

// 1. カード
function drawCard(px) {
  cardPx = Math.min(Number($("size").max), Math.max(Number($("size").min), px));
  $("size").value = cardPx;
  const width = isPhone ? cardPx * CARD_SHAPE : cardPx;
  $("cardFrame").style.width = `${width}px`;
  $("cardFrame").style.height = `${width * (isPhone ? PHONE_FRAME_HEIGHT : CARD_SHAPE)}px`;
}
function openCard() {
  if (isPhone) $("size").max = Math.min(Number($("size").max), Math.floor(window.innerWidth / CARD_SHAPE)); // 枠を画面からはみ出させない
  drawCard(loadSaved() ?? cardPx); show("card");
}
function acceptCard() {
  const isZoomed = isPhone && Math.abs((window.visualViewport?.scale ?? 1) - 1) > 0.02;
  $("zoomed").hidden = !isZoomed;
  if (isZoomed) return;
  if (isPhone) { save(); calibratedOn = JSON.stringify(screenInfo()); show("sound"); openSound(); loadMain(); return; }
  const size = pictureSizePx(video.pictureWidthMm, pxPerMm(cardPx));
  const zoom = window.innerWidth > 0 ? Math.max(0.25, window.outerWidth / window.innerWidth) : 1; // ページの拡大。だいたいの値で、正しい判定は全画面でする
  if (!fits(size, { width: screen.width, height: screen.height }) && !fits(size, { width: screen.width / zoom, height: screen.height / zoom })) { tooSmall(); return; }
  save(); calibratedOn = JSON.stringify(screenInfo());
  $("picture").style.width = `${size.width}px`; $("picture").style.height = `${size.height}px`;
  show("sound"); openSound(); loadMain();
}

// 2. 音と、動画の読みこみ（始める前に全部読みこむので、途中で止まらない）
function videoError(code) {
  finished = true; player.pause(); $("stage").classList.remove("on"); leaveFullscreen();
  stop("動画を読みこめませんでした", `インターネットのつながりを確かめて、ページを開き直してください。（エラー ${code}）`);
}
function openSound() {
  const s = $("soundPlayer"); s.src ||= SOUND_CHECK_SRC;
  if (isPhone) return; // スマホの音量は本体のボタンで決まり、ページからは分からない
  let saved = null; try { saved = localStorage.getItem(STORE_VOLUME); } catch { /* 保存が使えないときは、初めてとして扱う */ }
  const v = Number(saved);
  if (saved === null || !(v > 0 && v <= 1)) return;
  s.volume = v; $("soundHow").textContent = "前に決めた音の大きさを、そのまま使います。三角のボタンを押して、「サー」という音が聞こえるかだけ確かめてください。";
}
function acceptSound() {
  const s = $("soundPlayer"); s.pause(); player.volume = s.volume;
  try { localStorage.setItem(STORE_VOLUME, String(s.volume)); } catch { /* 保存できなくても続けられる */ }
  show("ready");
}
const audible = () => !$("soundPlayer").muted && $("soundPlayer").volume > 0;
let loading = false;
async function loadMain() {
  if (loading) return; loading = true;
  try {
    const res = await fetch(video.src);
    if (!res.ok) throw new Error(String(res.status));
    const total = Number(res.headers.get("content-length")) || 0, chunks = []; let got = 0;
    for (const reader = res.body.getReader(); ;) {
      const { done, value } = await reader.read(); if (done) break;
      chunks.push(value); got += value.length;
      if (total) $("start").textContent = `動画を読みこんでいます ${Math.min(99, Math.floor((got / total) * 100))}%`;
    }
    if (total && got !== total) throw new Error("途中で切れました");
    player.src = URL.createObjectURL(new Blob(chunks, { type: "video/mp4" }));
    await new Promise((ok, ng) => {
      player.oncanplay = ok;
      if (isPhone) setTimeout(ok, PHONE_READY_WAIT_MS); // 押すまで準備を始めないスマホがある
      player.onerror = () => ng(new Error(`再生 ${player.error?.code}`));
    });
    player.onerror = () => videoError(`再生 ${player.error?.code}`);
    $("start").disabled = false; $("start").textContent = isPhone ? "動画を見る" : "全画面で動画を見る";
  } catch (e) { videoError(e.message); }
}

// 3. 見る
function leaveFullscreen() { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
function enterFullscreen() { // 返事が来ないブラウザーがあるので、待つ時間を決める
  const late = new Promise((_, reject) => setTimeout(() => reject(new Error("fullscreen timed out")), FULLSCREEN_WAIT_MS));
  return Promise.race([$("stage").requestFullscreen(), late]);
}
function startPlayer() {
  $("stage").classList.add("on"); $("paused").hidden = true;
  player.play().catch((e) => { if (e.name !== "AbortError") videoError(e.name); });
}
function fitPhonePicture() { // 入らないときは false
  const scale = pxPerMm(cardPx), mm = phonePictureMm({ width: window.innerWidth, height: window.innerHeight }, scale);
  if (mm === null) return false;
  const size = pictureSizePx(mm, scale);
  $("picture").style.width = `${size.width}px`; $("picture").style.height = `${size.height}px`;
  shownWidthPx = size.width;
  return true;
}
function playOnPhone() { // 押した直後に再生しないと、音が出ないスマホがあるので、待つ処理を入れない
  $("turn").hidden = !isPortrait();
  if (isPortrait()) return;
  const isPlaying = $("stage").classList.contains("on"), hasRoom = fitPhonePicture();
  $("tooNarrow").hidden = hasRoom || !isPlaying;
  if (!hasRoom && isPlaying) return; // 見ている途中なら、向きを直してもう一度押せるようにする
  if (!hasRoom) { stop("動画が小さくなりすぎます", "スマホを横向きにしたまま、ページを開き直してください。それでも出るときは、実験者に知らせてください。"); return; }
  startPlayer();
  $("stage").requestFullscreen?.().catch(() => {}); // できないスマホでは、今の画面のまま流す
}
function onPhoneResize() {
  if (finished || !$("stage").classList.contains("on")) return;
  if (isPortrait() || !fitPhonePicture()) { player.pause(); $("paused").hidden = false; }
}
async function play() {
  if (isPhone) { playOnPhone(); return; }
  if (JSON.stringify(screenInfo()) !== calibratedOn) { openCard(); return; }
  try { await enterFullscreen(); } catch { stop("全画面にできませんでした", "ChromeかEdgeの新しい版で、もう一度開いてください。"); return; }
  await settle();
  const size = pictureSizePx(video.pictureWidthMm, pxPerMm(cardPx));
  if (!fits(size, { width: window.innerWidth, height: window.innerHeight })) { leaveFullscreen(); tooSmall(); return; }
  shownWidthPx = window.innerWidth;
  startPlayer();
}
function onFullscreenChange() {
  if (document.fullscreenElement || finished || !$("stage").classList.contains("on")) return;
  player.pause(); $("paused").hidden = false;
}
function finish() {
  finished = true; leaveFullscreen(); $("stage").classList.remove("on");
  $("code").textContent = confirmCode(key, shownWidthPx, pxPerMm(cardPx)); show("done");
}

$("size").addEventListener("input", () => drawCard(Number($("size").value)));
$("smaller").addEventListener("click", () => drawCard(cardPx - 1));
$("larger").addEventListener("click", () => drawCard(cardPx + 1));
$("cardOk").addEventListener("click", acceptCard);
$("retry").addEventListener("click", openCard);
$("soundPlayer").addEventListener("playing", () => { $("soundOk").disabled = !audible(); });
$("soundPlayer").addEventListener("volumechange", () => { $("soundOk").disabled = !audible() || $("soundPlayer").paused; });
$("soundOk").addEventListener("click", acceptSound);
player.addEventListener("ended", finish);
player.addEventListener("timeupdate", () => { if (!player.seeking) seenUntil = Math.max(seenUntil, player.currentTime); });
player.addEventListener("seeking", () => { if (isSkip(player.currentTime, seenUntil)) player.currentTime = seenUntil; }); // スマホの通知などから先へ飛ばせないように
player.addEventListener("pause", () => { // キーボードの停止ボタンなどで止まったとき
  if (!finished && !player.ended && $("stage").classList.contains("on")) $("paused").hidden = false;
});
$("start").addEventListener("click", play);
$("resume").addEventListener("click", play);
document.addEventListener("fullscreenchange", onFullscreenChange);
window.addEventListener("resize", () => {
  if (isPhone) { onPhoneResize(); return; }
  if (calibratedOn && !finished && !document.fullscreenElement && !$("stage").classList.contains("on") && JSON.stringify(screenInfo()) !== calibratedOn) openCard();
});

if (!video) stop("リンクが正しくありません", "アンケートに書いてあるリンクから、もう一度開いてください。");
else if (device === "tablet") stop("スマートフォンで開いてください", "タブレットでは見られません。");
else openCard();
