/*!
 * image-converter — image conversion engine (ESM).
 *
 * Logic only: it never touches the host page. No element lookups, no
 * markup, no event wiring, no storage, no user-facing text — all of that
 * lives in image-converter_ui.js. Offscreen <canvas>/<img> objects are used
 * internally as the image-processing surface; they are never attached to
 * the document.
 *
 * What it does:
 *   - decodeFile(file)        -> page images (raster, HEIC via image-forge,
 *                                every page of a PDF via pdf.js)
 *   - convert(image, settings)-> Blob in the requested format (crop, resize,
 *                                rotate, flip, filter, target file size)
 *   - zip(items)              -> one ZIP Blob of converted files
 *   - project helpers         -> settings in/out of a project JSON
 *
 * Dependencies are bare specifiers resolved by the host page's import map:
 *   "@openlibsdev/image-forge"                      every encoder (and HEIC decoding)
 *   "jszip"                            ZIP archive
 *   "pdfjs-dist"                       PDF page rendering
 *   "pdfjs-dist/build/pdf.worker.min.js" the pdf.js worker script — its URL
 *                                      is taken from the same import map via
 *                                      import.meta.resolve(), so this file
 *                                      contains no addresses of its own.
 *
 * License: MIT.
 *
 * Live demo:     https://openlibs.dev/en/app/image-converter/
 * Documentation: https://openlibs.dev/en/lib/image-converter/
 * Source:        https://github.com/OpenLibsDev/image-converter
 */
import ImageForge from "@openlibsdev/image-forge";

const APP = {
  name: "Image-Converter",
  version: "1.0.0",
  created: "2026-10-14"
};

/* ===== Filters (CSS canvas filters) ===== */
const FILTERS = {
  none: "none",
  grayscale: "grayscale(100%)",
  sepia: "sepia(100%)",
  invert: "invert(100%)",
  bright: "brightness(1.2)",
  contrast: "contrast(1.3)",
  saturate: "saturate(1.6)",
  blur: "blur(2px)"
};

/* ===== Output formats =====
   Keys are image-forge format names (what ImageForge.encode() and
   ImageForge.mimeFor() accept), not MIME strings: only image-forge knows
   which MIME type goes with which format. This table holds only what the
   converter itself needs: file extension, whether the format has a
   quality setting (lossy), and whether it needs an opaque background. */
const DEFAULT_FORMAT = "png";
const FORMATS = {
  png:  { ext: "png",  lossy: false },
  jpeg: { ext: "jpg",  lossy: true,  bg: "#ffffff" },
  webp: { ext: "webp", lossy: true },
  avif: { ext: "avif", lossy: true },
  gif:  { ext: "gif",  lossy: false },
  bmp:  { ext: "bmp",  lossy: false, bg: "#ffffff" },
  ico:  { ext: "ico",  lossy: false },
  svg:  { ext: "svg",  lossy: false },
  pdf:  { ext: "pdf",  lossy: true,  bg: "#ffffff" }
};

const DEFAULT_SETTINGS = Object.freeze({
  format: DEFAULT_FORMAT, quality: 0.9, filter: "none", rotate: 0, flipH: false, flipV: false,
  targetKB: 0, resize: false, maxW: 1920, maxH: 1080, autoConvert: true
});

/* Older versions named formats by MIME string ("image/x-icon"); such values
   can still be found in saved settings and project files. They are mapped
   to the current names through ImageForge.mimeFor() — no MIME table of its
   own here. Anything unknown falls back to the default format, so a
   conversion never fails on FORMATS[...] === undefined. */
function normalizeFormat(fmt) {
  if (Object.prototype.hasOwnProperty.call(FORMATS, fmt)) return fmt;
  const byMime = Object.keys(FORMATS).find(k => ImageForge.mimeFor(k) === fmt);
  return byMime || DEFAULT_FORMAT;
}

/* Settings object with every field present and the format normalized. */
function normalizeSettings(s) {
  const out = Object.assign({}, DEFAULT_SETTINGS, s || {});
  out.format = normalizeFormat(out.format);
  return out;
}

function outputName(name, format) {
  return String(name).replace(/\.[^.]+$/, "") + "." + FORMATS[normalizeFormat(format)].ext;
}

/* ===== Lazily loaded dependencies ===== */
let JSZipLib = null, pdfjsLib = null, pdfWorkerUrl = null;

async function ensureJSZip() {
  if (!JSZipLib) { const m = await import("jszip"); JSZipLib = m.default || m; }
  return JSZipLib;
}

/* The pdf.js worker URL — set explicitly, or resolved from the page's
   import map entry "pdfjs-dist/build/pdf.worker.min.js". */
function setPdfWorkerUrl(url) { pdfWorkerUrl = url || null; }

async function ensurePdfjs() {
  if (!pdfjsLib) { const m = await import("pdfjs-dist"); pdfjsLib = m.default || m; }
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    let url = pdfWorkerUrl;
    if (!url) {
      try { url = import.meta.resolve("pdfjs-dist/build/pdf.worker.min.js"); }
      catch (e) { throw new Error('image-converter: add "pdfjs-dist/build/pdf.worker.min.js" to the page import map (or call setPdfWorkerUrl())'); }
    }
    pdfjsLib.GlobalWorkerOptions.workerSrc = url;
  }
  return pdfjsLib;
}

/* ===== Decoding ===== */
function loadImage(src, timeoutMs) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;
    const timer = setTimeout(() => { if (!settled) { settled = true; reject(new Error("image load timeout")); } }, timeoutMs || 20000);
    img.onload = () => { if (!settled) { settled = true; clearTimeout(timer); resolve(img); } };
    img.onerror = () => { if (!settled) { settled = true; clearTimeout(timer); reject(new Error("image could not be decoded")); } };
    img.src = src;
  });
}

function readAsDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("file could not be read"));
    r.readAsDataURL(blob);
  });
}

function isPdf(file) { return file.type === "application/pdf" || /\.pdf$/i.test(file.name); }
function isHeic(file) { return file.type === "image/heic" || file.type === "image/heif" || /\.(heic|heif)$/i.test(file.name); }
function isImage(file) { return file.type.startsWith("image/") || /\.(avif|ico|bmp|svg|gif|png|jpe?g|webp|tiff?|psd|dds|exr|tga)$/i.test(file.name); }

/* Can decodeFile() read this file at all? */
function canDecode(file) { return isPdf(file) || isHeic(file) || isImage(file); }

async function decodeRaster(file, dataUrl) {
  const url = dataUrl || await readAsDataURL(file);
  const img = await loadImage(url);
  return [{ name: file.name, size: file.size, dataUrl: url, w: img.naturalWidth || img.width || 0, h: img.naturalHeight || img.height || 0 }];
}

async function decodePdf(file) {
  const pdfjs = await ensurePdfjs();
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    pages.push({ name: file.name.replace(/\.pdf$/i, "") + "-p" + i + ".png", size: null, dataUrl: canvas.toDataURL("image/png"), w: canvas.width, h: canvas.height });
  }
  return pages;
}

/* File -> array of source images { name, size, dataUrl, w, h }: one for an
   image, one per page for a PDF. HEIC/HEIF is decoded by image-forge.
   Throws for a file it cannot read (check canDecode() first). */
async function decodeFile(file) {
  if (isPdf(file)) return decodePdf(file);
  if (isHeic(file)) return decodeRaster(file, await ImageForge.decodeImage(file));
  if (isImage(file)) {
    try { return await decodeRaster(file); }
    catch (e) {
      /* formats the browser cannot display (TIFF, PSD, DDS, EXR, TGA, ...): decode with ImageMagick */
      return decodeRaster(file, await ImageForge.decodeImage(file));
    }
  }
  throw new Error("unsupported file type: " + (file.type || file.name));
}

/* ===== Conversion ===== */

/* Draws a source image with crop, resize, rotation, flip and filter applied.
   image.crop, when present, is { x, y, w, h } as fractions of the source. */
async function render(image, settings, background) {
  const img = await loadImage(image.dataUrl);
  const iw = img.naturalWidth || img.width || 512;
  const ih = img.naturalHeight || img.height || 512;
  let sx = 0, sy = 0, sw = iw, sh = ih;
  if (image.crop) {
    sx = Math.max(0, Math.round(image.crop.x * iw));
    sy = Math.max(0, Math.round(image.crop.y * ih));
    sw = Math.max(1, Math.round(image.crop.w * iw));
    sh = Math.max(1, Math.round(image.crop.h * ih));
  }
  let w = sw, h = sh;
  if (settings.resize) {
    const r = Math.min(settings.maxW / w, settings.maxH / h, 1);
    w = Math.max(1, Math.round(w * r));
    h = Math.max(1, Math.round(h * r));
  }
  const rot = ((settings.rotate % 360) + 360) % 360;
  const swap = rot === 90 || rot === 270;
  const cw = swap ? h : w, ch = swap ? w : h;
  const canvas = document.createElement("canvas");
  canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, cw, ch); }
  ctx.save();
  ctx.translate(cw / 2, ch / 2);
  if (rot) ctx.rotate(rot * Math.PI / 180);
  ctx.scale(settings.flipH ? -1 : 1, settings.flipV ? -1 : 1);
  const filter = FILTERS[settings.filter] || "none";
  if (filter !== "none") ctx.filter = filter;
  ctx.drawImage(img, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
  ctx.restore();
  ctx.filter = "none";
  return { canvas, ctx, w: cw, h: ch };
}

/* Every encoder goes through image-forge (ImageMagick/wasm), including the
   formats the browser could encode natively, so the output is the same in
   every browser. The Blob type comes from ImageForge.mimeFor(). */
async function encodeVia(canvas, format, opts) {
  const bytes = await ImageForge.encode(canvas.toDataURL("image/png"), format, opts);
  return new Blob([bytes], { type: ImageForge.mimeFor(format) });
}

function encodeQuality(canvas, format, quality) {
  return encodeVia(canvas, format, { quality: Math.round((quality == null ? 0.92 : quality) * 100) });
}

/* Highest quality whose result fits targetBytes (binary search). */
async function encodeToSize(canvas, format, targetBytes, steps) {
  let lo = 10, hi = 100, best = null;
  for (let i = 0; i < (steps || 7); i++) {
    const q = Math.round((lo + hi) / 2);
    const blob = await encodeQuality(canvas, format, q / 100);
    if (blob.size <= targetBytes) { best = blob; lo = q; } else { hi = q; }
  }
  return best || encodeQuality(canvas, format, 0.1);
}

/* One source image -> Blob in settings.format. */
async function convert(image, settings) {
  const s = normalizeSettings(settings);
  const cfg = FORMATS[s.format];
  const { canvas, ctx, w, h } = await render(image, s, cfg.bg);
  const targetBytes = s.targetKB > 0 ? s.targetKB * 1024 : 0;
  switch (s.format) {
    case "png":  return encodeQuality(canvas, "PNG", s.quality);
    case "jpeg": return targetBytes ? encodeToSize(canvas, "JPEG", targetBytes) : encodeQuality(canvas, "JPEG", s.quality);
    case "webp": return targetBytes ? encodeToSize(canvas, "WEBP", targetBytes) : encodeQuality(canvas, "WEBP", s.quality);
    case "avif": return targetBytes ? encodeToSize(canvas, "AVIF", targetBytes, 6) : encodeQuality(canvas, "AVIF", s.quality);
    case "bmp":  return encodeVia(canvas, "BMP");
    case "gif":  return encodeVia(canvas, "GIF");
    case "ico":  return encodeVia(canvas, "ICO"); // one frame at the chosen size
    case "svg": {
      // bitmap tracing: an arbitrary photo has no vector source
      const bytes = await ImageForge.encode(ctx.getImageData(0, 0, w, h), "SVG");
      return new Blob([bytes], { type: ImageForge.mimeFor("SVG") });
    }
    case "pdf": {
      const bytes = await ImageForge.encode(canvas, "PDF", { width: w, height: h, format: "JPEG", quality: s.quality });
      return new Blob([bytes], { type: ImageForge.mimeFor("PDF") });
    }
  }
  throw new Error("unsupported format: " + s.format);
}

/* items: [{ name, blob }] -> one ZIP Blob. */
async function zip(items) {
  const JSZip = await ensureJSZip();
  const archive = new JSZip();
  items.forEach(i => archive.file(i.name, i.blob));
  return archive.generateAsync({ type: "blob" });
}

/* ===== Project files ===== */
function projectData(settings) {
  return { app: APP.name, version: APP.version, settings: normalizeSettings(settings) };
}

/* Parsed project JSON -> settings, or null when it is not a project file. */
function readProject(data) {
  return data && data.settings ? normalizeSettings(data.settings) : null;
}

const ImageConverter = {
  APP, FILTERS, FORMATS, DEFAULT_FORMAT, DEFAULT_SETTINGS,
  normalizeFormat, normalizeSettings, outputName,
  canDecode, decodeFile, render, convert, zip, projectData, readProject, setPdfWorkerUrl
};

export default ImageConverter;
export {
  APP, FILTERS, FORMATS, DEFAULT_FORMAT, DEFAULT_SETTINGS,
  normalizeFormat, normalizeSettings, outputName,
  canDecode, decodeFile, render, convert, zip, projectData, readProject, setPdfWorkerUrl
};
