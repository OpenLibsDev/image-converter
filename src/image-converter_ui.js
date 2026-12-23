/*!
 * image-converter_ui — the page side of image-converter: binds the markup of
 * image-converter.html (its ids and <template> elements) to the engine in
 * image-converter.js. Everything that touches the page lives here: the
 * file queue, settings controls, before/after compare, crop, undo/redo,
 * the on-page journal and the interface language. The engine itself never
 * touches the page.
 *
 * A page imports this one module and gets both: it re-exports
 * image-converter.js in full (default + named) and adds init().
 *
 *   init({ lang, mount }) -> Promise<App-Kit app>      mount: where the app goes when the page does not hold it yet: texts, intro, help, journal, autosave (the queue) and shortcuts come from
 *   App-Kit; the undo of the queue and Export / Import stay this page's own.
 *
 * License: MIT.
 */
import { Modal } from "bootstrap";
import { createApp } from "@openlibsdev/app-kit";
import { block as tplBlock } from "@openlibsdev/app-kit/shared/tpl.js";
import ImageConverter, {
  APP, DEFAULT_SETTINGS, normalizeSettings,
  canDecode, decodeFile, render, zip, projectData, readProject
} from "./image-converter.js";
import ImageForge from "@openlibsdev/image-forge";
import { mountSaveBlock, saveFile } from "@openlibsdev/image-forge/ui";
const appRoot = () => document.querySelector("[data-ol-app]");   // the app, as its template put it into the page

/* The shared "Processing and saving" block (mountSaveBlock, image-forge_ui.js): the format, quality, size
   and processing of every file, and its Download button (one file, or a ZIP of all of them). This page keeps its own
   crop, 90-degree turns / mirroring, filters and target size. Its state is kept in settings.save. */
let saveBlock = null;

/* this module: the library (all of it, by name and in the default export) and the app's interface, init() */
export * from "./image-converter.js";
export default Object.assign({ init: init }, ImageConverter);
export { init };

/* The page's own stylesheet is injected here when the module loads, not
   linked statically from image-converter.html (the <head> belongs to the
   site template). */
(function injectOwnCss() {
  if (document.querySelector('link[href$="image-converter.css"]')) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL("./image-converter.css", import.meta.url).href;   // next to this module, wherever the page is
  document.head.appendChild(link);
})();

const SETTINGS_KEY = "imgconv_settings";
const $ = (id) => document.getElementById(id);

/* ===== Interface language ===== */
let app = null;   // App-Kit: texts, intro, help, journal, autosave, shortcuts (the undo of the queue is this page's own)
function t(key, params) { return app ? app.t(key, params) : key; }

/* ===== State ===== */
const state = { images: [], settings: normalizeSettings(DEFAULT_SETTINGS) };
let seq = 0;
let isConverting = false;
let convRun = null;      // the conversion under way (a promise), so Download can wait for it
let settingsRev = 0;     // goes up with every change of the settings: a result made with older ones is not used
let history = [];
let historyIndex = -1;

function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch (_) {} }
function loadSettings() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)); } catch (_) {}
  state.settings = normalizeSettings(saved && typeof saved === "object" ? Object.assign({}, state.settings, saved) : state.settings);
}

function fmtBytes(b) {
  if (b == null) return "—";
  if (b < 1024) return b + " B";
  if (b < 1048576) return (b / 1024).toFixed(1) + " KB";
  return (b / 1048576).toFixed(2) + " MB";
}
function tick() { return new Promise(r => setTimeout(r, 0)); }

/* ===== Journal ===== */
/* the journal window is shared by every module: src/app-kit/app-kit.js (createJournal) (filter, copy, clear, 29 languages) */
function log(type, msg) { if (app) app.log(type, msg); }

/* ===== Undo / redo ===== */
function cloneState() {
  return { images: state.images.map(im => Object.assign({}, im)), settings: Object.assign({}, state.settings) };
}
function pushHistory() {
  history = history.slice(0, historyIndex + 1);
  history.push(cloneState());
  historyIndex = history.length - 1;
  updateUndoRedo();
  if (app) app.touch();
}
function restore(snap) {
  state.images = snap.images.map(im => Object.assign({}, im));
  state.settings = Object.assign({}, snap.settings);
  outdated();
  syncSettingsUI();
  renderQueue(); sizeChanged();
}
/* The settings changed: the results made with the old ones go (they are made again when needed), so a file is never
   saved in a format, size or quality that is no longer chosen. im: only that picture (its crop changed). */
function outdated(im) {
  if (im) im.rev = (im.rev || 0) + 1; else settingsRev++;
  (im ? [im] : state.images).forEach(x => { if (x.status !== "working") Object.assign(x, { status: "pending", outBlob: null, outSize: null, outName: null }); });
}
/* "Save as" shows the size of the picture (one picture: its size after cropping and turning) */
function sizeChanged() { if (saveBlock) saveBlock.refresh(); }
function pictureSize() {
  if (state.images.length !== 1) return null;   // several pictures: each keeps its proportions inside the size asked for
  const im = state.images[0];
  if (!(im.w > 0 && im.h > 0)) return null;
  const w = im.crop ? Math.max(1, Math.round(im.crop.w * im.w)) : im.w, h = im.crop ? Math.max(1, Math.round(im.crop.h * im.h)) : im.h;
  const rot = ((state.settings.rotate % 360) + 360) % 360;
  return rot === 90 || rot === 270 ? { width: h, height: w } : { width: w, height: h };
}
function undo() {
  if (historyIndex <= 0) { log("hint", t("logNothingUndo")); return; }
  historyIndex--; restore(history[historyIndex]); updateUndoRedo(); log("action", t("logUndo"));
}
function redo() {
  if (historyIndex >= history.length - 1) { log("hint", t("logNothingRedo")); return; }
  historyIndex++; restore(history[historyIndex]); updateUndoRedo(); log("action", t("logRedo"));
}
function updateUndoRedo() {
  $("undoBtn").disabled = historyIndex <= 0;
  $("redoBtn").disabled = historyIndex >= history.length - 1;
}

/* ===== Work for autosave: queued images and settings; conversion results
   are not kept, they are produced again. Nothing while the queue is empty. */
function getWork() {
  if (!state.images.length) return null;
  return {
    settings: Object.assign({}, state.settings),
    images: state.images.map(im => Object.assign({}, im, { status: "pending", outBlob: null, outSize: null, outName: null }))
  };
}
function restoreWork(saved) {
  if (!saved || !Array.isArray(saved.images)) return;
  state.images = saved.images.map(im => Object.assign({}, im));
  seq = state.images.reduce((m, im) => Math.max(m, +im.id || 0), seq);
  state.settings = normalizeSettings(Object.assign({}, state.settings, saved.settings || {}));
  syncSettingsUI(); renderQueue(); sizeChanged(); pushHistory(); saveSettings();
}

/* ===== Texts the page sets itself ===== */
function ownTexts() { syncSettingsUI(); renderQueue(); }

/* ===== Settings controls ===== */
function syncSettingsUI() {
  const s = state.settings;
  $("autoChk").checked = s.autoConvert;
  $("filterSel").value = s.filter;
  $("targetKB").value = s.targetKB || 0;
  $("flipH").classList.toggle("active", !!s.flipH);
  $("flipV").classList.toggle("active", !!s.flipV);
  $("rotL").title = t("rotateLeft") + " (" + (((s.rotate % 360) + 360) % 360) + "°)";
  if (saveBlock) saveBlock.setState(s.save || legacySave(s));
  syncTarget();
}
/* settings of an older version (format / quality / resize) as the block's state */
function legacySave(s) {
  return { format: s.format || "png", quality: Math.round((s.quality || 0.9) * 100), resizeOn: !!s.resize, resizeW: s.maxW || 1920, resizeH: s.maxH || 1080 };
}

/* ===== Queue ===== */
let queueSig = null;
function renderQueue() {
  // "File name" of the save block follows the files (one file's own name, or this app's for the ZIP of several)
  const sig = state.images.map(i => i.id).join(",");
  if (saveBlock && sig !== queueSig) { queueSig = sig; saveBlock.refresh(); }
  const body = $("queueBody"); body.innerHTML = "";
  if (!state.images.length) {
    const e = tplBlock(appRoot(), "empty");   // the template's "empty" block
    e.querySelector(".ic-empty").textContent = t("noImages");
    body.appendChild(e); return;
  }
  const statusText = { pending: "statusPending", working: "statusWorking", done: "statusDone", error: "statusError" };
  const statusCls = { pending: "text-bg-secondary", working: "text-bg-warning", done: "text-bg-success", error: "text-bg-danger" };
  state.images.forEach(im => {
    const st = im.status || "pending";
    const node = tplBlock(appRoot(), "row");   // the template's "row" block
    node.querySelector("tr").setAttribute("data-row", im.id);
    const thumb = node.querySelector(".ic-thumb"); thumb.src = im.dataUrl; thumb.setAttribute("data-open", im.id); thumb.title = t("compareOpen");
    if (im.crop) node.querySelector(".ic-cropmark").classList.remove("d-none");
    node.querySelector(".ic-name").textContent = im.name;
    node.querySelector(".ic-size").textContent = fmtBytes(im.size);
    node.querySelector(".ic-dims").textContent = im.w ? (im.w + "×" + im.h) : "—";
    const badge = node.querySelector(".ic-status"); badge.classList.add(statusCls[st]); badge.textContent = t(statusText[st]);
    node.querySelector(".ic-out").textContent = im.outSize != null ? fmtBytes(im.outSize) : "—";
    const cb = node.querySelector(".ic-cropbtn"); cb.setAttribute("data-crop", im.id); cb.title = t("cropOpen");
    const db = node.querySelector(".ic-dlbtn"); db.setAttribute("data-dl", im.id); db.title = t("download"); if (!im.outBlob) db.disabled = true;
    const rb = node.querySelector(".ic-rmbtn"); rb.setAttribute("data-rm", im.id); rb.title = t("remove");
    body.appendChild(node);
  });
}

/* ===== Compare (before / after) ===== */
let cmpModal = null, cmpUrl = null, cmpDragging = false, cmpAspect = 1;
function cmpSet(clientX) {
  const r = $("cmpStage").getBoundingClientRect();
  if (!r.width) return;
  const pos = Math.max(0, Math.min(100, (clientX - r.left) / r.width * 100));
  $("cmpBefore").style.setProperty("--ic-cmp-clip", "inset(0 " + (100 - pos) + "% 0 0)");
  $("cmpDivider").style.setProperty("--ic-cmp-left", pos + "%");
}
function layoutCmpStage() {
  const cmp = $("cmp"), st = $("cmpStage"); if (!cmp || !st) return;
  const r = cmp.getBoundingClientRect(); const cw = r.width, ch = r.height;
  if (!cw || !ch) return;
  let w = cw, h = cw / cmpAspect;
  if (h > ch) { h = ch; w = ch * cmpAspect; }
  st.style.setProperty("--ic-stage-w", w + "px"); st.style.setProperty("--ic-stage-h", h + "px");
  st.style.setProperty("--ic-stage-left", ((cw - w) / 2) + "px"); st.style.setProperty("--ic-stage-top", ((ch - h) / 2) + "px");
}
function resetCmpSplit() {
  $("cmpBefore").style.removeProperty("--ic-cmp-clip");
  $("cmpDivider").style.removeProperty("--ic-cmp-left");
}
function openCompare(im) {
  $("compareTitle").textContent = im.name + (im.outSize != null ? "  (" + fmtBytes(im.size) + " → " + fmtBytes(im.outSize) + ")" : "");
  if (cmpUrl) { URL.revokeObjectURL(cmpUrl); cmpUrl = null; }
  // the stage uses the proportions of the RESULT (rotation included), so a
  // rotated result is not squeezed; refined once the image has loaded
  let aw = im.w || 1, ah = im.h || 1;
  const rot = ((state.settings.rotate % 360) + 360) % 360;
  if (rot === 90 || rot === 270) { const tmp = aw; aw = ah; ah = tmp; }
  cmpAspect = aw && ah ? aw / ah : 1;
  $("cmpBefore").src = im.dataUrl;
  const rightLabel = $("cmpLabelRight");
  if (im.outBlob && im.outBlob.type !== ImageForge.mimeFor("PDF")) {
    cmpUrl = URL.createObjectURL(im.outBlob);
    $("cmpAfter").src = cmpUrl;
    rightLabel.textContent = t("cmpAfter");
  } else {
    $("cmpAfter").src = im.dataUrl;
    rightLabel.textContent = im.outBlob ? t("cmpNoPreview") : t("cmpNoResult");
  }
  resetCmpSplit();
  if (!cmpModal) cmpModal = new Modal($("compareModal"));
  cmpModal.show();
}

/* ===== Crop ===== */
let cropModal = null, cropId = null, cropDragging = false, cropStart = null, cropRect = null;
function cropShowSel(r) {
  const sel = $("cropSel");
  if (!r) { sel.classList.remove("ic-visible"); return; }
  sel.classList.add("ic-visible");
  sel.style.setProperty("--ic-crop-left", r.x + "px"); sel.style.setProperty("--ic-crop-top", r.y + "px");
  sel.style.setProperty("--ic-crop-w", r.w + "px"); sel.style.setProperty("--ic-crop-h", r.h + "px");
}
function openCrop(im) {
  cropId = im.id; cropRect = null;
  const img = $("cropImg");
  img.onload = () => {
    if (im.crop) {
      const iw = img.clientWidth, ih = img.clientHeight;
      cropRect = { x: im.crop.x * iw, y: im.crop.y * ih, w: im.crop.w * iw, h: im.crop.h * ih };
      cropShowSel(cropRect);
    } else cropShowSel(null);
  };
  img.src = im.dataUrl;
  cropShowSel(null);
  if (!cropModal) cropModal = new Modal($("cropModal"));
  cropModal.show();
}
function cropPoint(e) {
  const img = $("cropImg"); const r = img.getBoundingClientRect();
  return { x: Math.max(0, Math.min(img.clientWidth, e.clientX - r.left)), y: Math.max(0, Math.min(img.clientHeight, e.clientY - r.top)) };
}
function applyCrop() {
  const im = state.images.find(i => i.id == cropId);
  if (!im) return;
  const img = $("cropImg");
  if (cropRect && cropRect.w > 4 && cropRect.h > 4) {
    const iw = img.clientWidth || 1, ih = img.clientHeight || 1;
    im.crop = { x: cropRect.x / iw, y: cropRect.y / ih, w: cropRect.w / iw, h: cropRect.h / ih };
    log("action", t("logCropSet", { name: im.name }));
  } else {
    im.crop = null;
  }
  outdated(im); renderQueue(); sizeChanged(); pushHistory(); maybeAutoConvert();
}
function clearCrop() {
  const im = state.images.find(i => i.id == cropId);
  cropRect = null; cropShowSel(null);
  if (im && im.crop) { im.crop = null; outdated(im); renderQueue(); sizeChanged(); pushHistory(); log("action", t("logCropReset", { name: im.name })); maybeAutoConvert(); }
}

/* ===== Adding files ===== */
async function addFiles(fileList) {
  let added = 0;
  for (const f of Array.from(fileList)) {
    if (!canDecode(f)) continue;
    try {
      const pages = await decodeFile(f);
      pages.forEach(p => state.images.push(Object.assign({ id: ++seq, status: "pending", outBlob: null, outSize: null, outName: null }, p)));
      added += pages.length;
    } catch (e) {
      console.error(e);
      log("error", t(/\.pdf$/i.test(f.name) ? "logPdfError" : "logReadError", { name: f.name }));
    }
  }
  if (added) { renderQueue(); sizeChanged(); pushHistory(); log("action", t("logImagesAdded", { n: added })); maybeAutoConvert(); }
}

/* ===== Converting ===== */
function convertAll() {
  if (isConverting) return convRun;
  if (!state.images.length) { log("hint", t("logConvertNothing")); return Promise.resolve(); }
  convRun = runConversion(state.images.slice());
  return convRun;
}
/* Each picture with the settings as they are when its turn comes. A result the settings (or its crop) changed under
   while it was being made is dropped, and the run goes on until every picture has one for the present settings. */
async function runConversion(list) {
  isConverting = true;
  log("action", t("logConvertStart", { n: list.length }));
  try {
    while (list.length) {
      for (const im of list) {
        if (state.images.indexOf(im) < 0) continue;   // removed meanwhile
        const key = () => settingsRev + ":" + (im.rev || 0), was = key();
        try {
          im.status = "working"; renderQueue();
          await tick();
          const r = await convertOne(im);
          if (key() !== was) { im.status = "pending"; continue; }
          im.outBlob = r.blob; im.outSize = r.blob.size;
          im.outName = String(im.name).replace(/\.[^.]+$/, "") + "." + r.ext;
          im.status = "done";
          log("action", t("logConvertDone", { name: im.outName }));
        } catch (e) {
          console.error(e);
          if (key() !== was) { im.status = "pending"; continue; }
          im.status = "error";
          log("error", t("logConvertError", { name: im.name }) + " — " + (e && e.message ? e.message : e));
        } finally {
          try { renderQueue(); } catch (e) { console.error(e); }
        }
      }
      list = state.images.filter(im => !im.outBlob && im.status === "pending");
    }
    log("action", t("logAllDone"));
  } finally {
    isConverting = false; convRun = null;
  }
}
/* "Target size" works where the quality sets the file's size: formats with lossy compression */
const TARGET_FORMATS = ["jpeg", "webp", "avif", "jxl", "heic", "jp2", "j2k", "j2c", "jpc"];
function syncTarget() {
  const on = !saveBlock || TARGET_FORMATS.indexOf(String(saveBlock.getState().format)) >= 0;
  $("targetKB").disabled = !on;
  $("targetHint").textContent = on ? "" : t("targetLossyOnly");
}
/* One queued picture: this page's crop / turns / mirroring / filter on a canvas, then the shared block's processing and
   format. "Target size": the highest quality whose file fits (binary search over 1-100); when even the lowest is too
   big, that smallest file, and the person is told. */
async function convertOne(im) {
  const { canvas } = await render(im, Object.assign({}, state.settings, { resize: false }), null);
  const fmt = String(saveBlock.getState().format), target = (state.settings.targetKB || 0) * 1024;
  if (target && TARGET_FORMATS.indexOf(fmt) >= 0) {
    let lo = 1, hi = 100, best = null, low = null;
    while (lo <= hi) {
      const q = (lo + hi) >> 1, r = await saveBlock.encode(canvas, { quality: q });
      if (r.blob.size <= target) { best = r; lo = q + 1; } else { hi = q - 1; if (q === 1) low = r; }
    }
    if (best) return best;
    if (!low) low = await saveBlock.encode(canvas, { quality: 1 });
    log("warn", t("logTargetMissed", { name: im.name, size: fmtBytes(low.blob.size), target: fmtBytes(target) }));
    return low;
  }
  return saveBlock.encode(canvas);
}
async function downloadResult() {
  if (!state.images.length) { log("hint", t("logNothingDownload")); return; }
  if (convRun) await convRun;                                    // a conversion under way: its results first
  if (state.images.some(i => !i.outBlob)) await convertAll();   // every file without a result for the present settings
  const done = state.images.filter(i => i.outBlob);
  if (done.length === 1) {
    // one file: the name in "File name" (the file's own name, or the one typed there) with the new format's extension
    const typed = String(saveBlock.getState().name || "").trim().replace(PIC_EXT, "");
    const name = typed ? typed + done[0].outName.slice(done[0].outName.lastIndexOf(".")) : done[0].outName;
    saveFile(done[0].outBlob, name); log("action", t("logConvertDone", { name: name }));
  }
  else await downloadAll();
}
/* a picture format at the end of a name typed in "File name" */
const PIC_EXT = /\.(?:png|apng|jpe?g|jfif|webp|avif|gif|bmp|tiff?|ico|svg|jxl|heic|heif|pdf)$/i;
/* the default of "File name": one file's own name (without its extension), or this app's name for the ZIP of several */
function autoName() { return state.images.length === 1 ? String(state.images[0].name).replace(/\.[^.]+$/, "") || APP.name : APP.name; }
async function mountSave() {
  saveBlock = await mountSaveBlock($("saveBlock"), {
    name: autoName,
    naturalSize: pictureSize,
    download: downloadResult,
    onChange: function (st) { state.settings.save = st; syncTarget(); outdated(); renderQueue(); pushHistory(); log("action", t("logSettings")); saveSettings(); maybeAutoConvert(); },
    log: function (level, msg) { if (level === "error") log("error", msg); }
  });
  saveBlock.setState(state.settings.save || legacySave(state.settings));
  syncTarget();
}
function maybeAutoConvert() {
  if (state.settings.autoConvert && state.images.length && !isConverting) convertAll();
}


/* Files of one archive need different names: photo.jpg, photo.webp and photo.heic all become photo.png,
   so the second is photo-2.png, the third photo-3.png (case does not count: some systems ignore it). */
function uniqueNames(items) {
  const used = new Set();
  return items.map(it => {
    const m = /^(.*?)(\.[^.]*)?$/.exec(it.name), base = m[1], ext = m[2] || "";
    let name = it.name, n = 2;
    while (used.has(name.toLowerCase())) name = base + "-" + (n++) + ext;
    used.add(name.toLowerCase());
    return { name, blob: it.blob };
  });
}

async function downloadAll() {
  if (convRun) await convRun;                                    // a conversion under way: its results first
  if (state.images.some(i => !i.outBlob)) await convertAll();   // every file without a result for the present settings
  const done = state.images.filter(i => i.outBlob);
  if (!done.length) { log("hint", t("logNothingDownload")); return; }
  const zipName = (saveBlock ? String(saveBlock.getState().name || "").trim().replace(/\.zip$/i, "") : "") || APP.name;
  saveFile(await zip(uniqueNames(done.map(i => ({ name: i.outName, blob: i.outBlob })))), zipName + ".zip");
  log("action", t("logDownloadAll", { n: done.length }));
}

/* ===== Project import / export ===== */
function exportProject() {
  saveFile(new Blob([JSON.stringify(projectData(state.settings), null, 2)], { type: "application/json" }), APP.name + "-project.json");
  log("action", t("logExport"));
}
function importProject(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let settings = null;
    try { settings = readProject(JSON.parse(reader.result)); } catch (_) {}
    if (settings) { state.settings = settings; outdated(); syncSettingsUI(); renderQueue(); sizeChanged(); pushHistory(); log("action", t("logImport")); }
    else log("error", t("logImportError"));
  };
  reader.readAsText(file);
}

/* ===== Wiring ===== */
function wire() {
  // the strip under the app is the site's (at the end of its page); a window of the OS has none
  if ($("footVersion")) $("footVersion").textContent = APP.version;

  // errors anywhere on the page show up in the journal (no dev tools on a phone)
  window.addEventListener("error", e => { try { log("error", "JS: " + (e.message || (e.error && e.error.message) || e.error)); } catch (_) {} });
  window.addEventListener("unhandledrejection", e => { try { log("error", "Promise: " + ((e.reason && e.reason.message) || e.reason)); } catch (_) {} });


  const dz = $("dropzone"), fi = $("fileInput");
  dz.addEventListener("click", () => fi.click());
  fi.addEventListener("change", () => { addFiles(fi.files); fi.value = ""; });
  ["dragenter", "dragover"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add("dragover"); }));
  ["dragleave", "drop"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove("dragover"); }));
  dz.addEventListener("drop", e => { if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files); });

  const onSettings = () => { outdated(); syncSettingsUI(); renderQueue(); sizeChanged(); pushHistory(); log("action", t("logSettings")); saveSettings(); maybeAutoConvert(); };
  $("autoChk").addEventListener("change", () => { state.settings.autoConvert = $("autoChk").checked; syncSettingsUI(); pushHistory(); log("action", t("logSettings")); saveSettings(); maybeAutoConvert(); });
  $("filterSel").addEventListener("change", () => { state.settings.filter = $("filterSel").value; onSettings(); });
  $("targetKB").addEventListener("change", () => { state.settings.targetKB = Math.max(0, parseInt($("targetKB").value, 10) || 0); onSettings(); });
  $("rotL").addEventListener("click", () => { state.settings.rotate = (((state.settings.rotate - 90) % 360) + 360) % 360; onSettings(); });
  $("rotR").addEventListener("click", () => { state.settings.rotate = (state.settings.rotate + 90) % 360; onSettings(); });
  $("flipH").addEventListener("click", () => { state.settings.flipH = !state.settings.flipH; onSettings(); });
  $("flipV").addEventListener("click", () => { state.settings.flipV = !state.settings.flipV; onSettings(); });

  $("convertBtn").addEventListener("click", convertAll);
  $("downloadAllBtn").addEventListener("click", downloadAll);
  $("clearBtn").addEventListener("click", () => { state.images = []; renderQueue(); sizeChanged(); pushHistory(); log("action", t("logCleared")); });
  $("undoBtn").addEventListener("click", undo);
  $("redoBtn").addEventListener("click", redo);

  $("queueBody").addEventListener("click", e => {
    const op = e.target.closest("[data-open]");
    if (op) { const im = state.images.find(i => i.id == op.getAttribute("data-open")); if (im) openCompare(im); return; }
    const cr = e.target.closest("[data-crop]");
    if (cr) { const im = state.images.find(i => i.id == cr.getAttribute("data-crop")); if (im) openCrop(im); return; }
    const dl = e.target.closest("[data-dl]"), rm = e.target.closest("[data-rm]");
    if (dl) {
      const im = state.images.find(i => i.id == dl.getAttribute("data-dl"));
      if (im && im.outBlob) { saveFile(im.outBlob, im.outName); log("action", t("logDownload", { name: im.outName })); }
    } else if (rm) {
      const id = rm.getAttribute("data-rm");
      const im = state.images.find(i => i.id == id);
      state.images = state.images.filter(i => i.id != id);
      renderQueue(); sizeChanged(); pushHistory(); if (im) log("action", t("logRemoved", { name: im.name }));
    }
  });


  const cmpEl = $("cmp");
  cmpEl.addEventListener("pointerdown", e => { cmpDragging = true; cmpSet(e.clientX); try { cmpEl.setPointerCapture(e.pointerId); } catch (_) {} });
  cmpEl.addEventListener("pointermove", e => { if (cmpDragging) cmpSet(e.clientX); });
  cmpEl.addEventListener("pointerup", () => { cmpDragging = false; });
  cmpEl.addEventListener("pointercancel", () => { cmpDragging = false; });
  $("cmpAfter").addEventListener("error", () => { $("cmpLabelRight").textContent = t("cmpNoPreview"); });
  $("cmpAfter").addEventListener("load", () => {
    const a = $("cmpAfter");
    if (a.naturalWidth && a.naturalHeight) cmpAspect = a.naturalWidth / a.naturalHeight;
    if ($("compareModal").classList.contains("show")) { layoutCmpStage(); resetCmpSplit(); }
  });
  $("compareModal").addEventListener("hidden.bs.modal", () => { if (cmpUrl) { URL.revokeObjectURL(cmpUrl); cmpUrl = null; } });
  $("compareModal").addEventListener("shown.bs.modal", () => { layoutCmpStage(); resetCmpSplit(); });
  window.addEventListener("resize", () => { if ($("compareModal").classList.contains("show")) layoutCmpStage(); });

  const cw = $("cropWrap");
  cw.addEventListener("pointerdown", e => { e.preventDefault(); cropDragging = true; cropStart = cropPoint(e); cropRect = { x: cropStart.x, y: cropStart.y, w: 0, h: 0 }; cropShowSel(cropRect); try { cw.setPointerCapture(e.pointerId); } catch (_) {} });
  cw.addEventListener("pointermove", e => { if (!cropDragging) return; const p = cropPoint(e); cropRect = { x: Math.min(cropStart.x, p.x), y: Math.min(cropStart.y, p.y), w: Math.abs(p.x - cropStart.x), h: Math.abs(p.y - cropStart.y) }; cropShowSel(cropRect); });
  cw.addEventListener("pointerup", () => { cropDragging = false; });
  cw.addEventListener("pointercancel", () => { cropDragging = false; });
  $("cropApplyBtn").addEventListener("click", applyCrop);
  $("cropClearBtn").addEventListener("click", clearCrop);

  let dragId = null;
  const qb = $("queueBody");
  qb.addEventListener("dragstart", e => { const tr = e.target.closest("tr[data-row]"); if (!tr) return; dragId = tr.getAttribute("data-row"); tr.classList.add("dragging"); if (e.dataTransfer) e.dataTransfer.effectAllowed = "move"; });
  qb.addEventListener("dragover", e => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = "move"; });
  qb.addEventListener("drop", e => {
    e.preventDefault();
    const tr = e.target.closest("tr[data-row]"); if (!tr || dragId == null) return;
    const targetId = tr.getAttribute("data-row");
    if (targetId === dragId) return;
    const from = state.images.findIndex(i => i.id == dragId);
    const to = state.images.findIndex(i => i.id == targetId);
    if (from < 0 || to < 0) return;
    const moved = state.images.splice(from, 1)[0];
    state.images.splice(to, 0, moved);
    renderQueue(); pushHistory(); log("action", t("logReordered"));
  });
  qb.addEventListener("dragend", () => { dragId = null; document.querySelectorAll("tr.dragging").forEach(el => el.classList.remove("dragging")); });

  document.addEventListener("keydown", e => {
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
    if (document.querySelector(".modal.show")) return;
    const ctrl = e.ctrlKey || e.metaKey;
    // this page's own keys (Ctrl+S, Ctrl+J… come from App-Kit): undo / redo of the queue, Ctrl+O adds pictures, Enter converts
    if (ctrl && e.code === "KeyZ" && !e.shiftKey) { e.preventDefault(); undo(); }
    else if (ctrl && (e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey))) { e.preventDefault(); redo(); }
    else if (ctrl && e.code === "KeyO") { e.preventDefault(); $("fileInput").click(); }
    else if (e.key === "Enter" && tag !== "BUTTON" && tag !== "A") { e.preventDefault(); convertAll(); }
  });
  $("exportZipBtn").addEventListener("click", downloadAll);
  $("exportSaveBtn").addEventListener("click", exportProject);
  $("importSaveBtn").addEventListener("click", () => { const f = $("importProject").files[0]; if (f) importProject(f); });
}

let started = null;
function init(options) {
  if (started) return started;
  const o = options || {};
  started = (async () => {
    app = await createApp({
      slug: "image-converter", name: APP.name, version: APP.version, base: new URL("./", import.meta.url), lang: o.lang || "en",
      template: o.template || new URL("./image-converter_tpl.html", import.meta.url), mount: o.mount,
      features: { undo: "own", project: false },     // the queue keeps the pictures themselves; Export / Import are this page's own
      work: { get: getWork, restore: restoreWork },   // the autosave keeps the queued pictures and the settings
      ownKeys: ["KeyO"],
      onText: ownTexts
    });
    wire();
    loadSettings();
    await mountSave();
    ownTexts();
    history = []; historyIndex = -1;
    pushHistory();   // the starting point for undo
    return app;
  })();
  return started;
}
