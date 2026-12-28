# Image converter

[![npm](https://img.shields.io/npm/v/@openlibsdev/image-converter?label=npm&color=0d6efd)](https://www.npmjs.com/package/@openlibsdev/image-converter) [![CI](https://github.com/OpenLibsDev/image-converter/actions/workflows/ci.yml/badge.svg)](https://github.com/OpenLibsDev/image-converter/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-198754)](https://github.com/OpenLibsDev/image-converter/blob/main/LICENSE) [![Texts in 29 languages](https://img.shields.io/badge/texts-29_languages-6f42c1)](https://openlibs.dev/en/lib/image-converter/)

**Image conversion: decode raster images, HEIC and PDF pages; crop, resize, rotate, flip, filter, reach a target file size; encode to 20+ formats; pack many files into a ZIP.**

[Live app](https://openlibs.dev/en/app/image-converter/) · [Documentation](https://openlibs.dev/en/lib/image-converter/) · [Demo page](demo/index.html) · [npm](https://www.npmjs.com/package/@openlibsdev/image-converter) · [All OpenLibs libraries](https://openlibs.dev/en/lib/)

<a href="https://openlibs.dev/en/app/image-converter/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/OpenLibsDev/image-converter/main/.github/screenshots/dark.png">
    <img src="https://raw.githubusercontent.com/OpenLibsDev/image-converter/main/.github/screenshots/light.png" alt="Image converter: the app" width="880">
  </picture>
</a>

`@openlibsdev/image-converter` is the code of the free [Image converter](https://openlibs.dev/en/app/image-converter/) app on OpenLibs, in two parts:

- **the library** — `import ImageConverter from "@openlibsdev/image-converter"`: an ES module with no interface and no texts, for your own UI;
- **the app** — `import { init } from "@openlibsdev/image-converter/ui"`: the same app as on openlibs.dev, with its HTML template, styles, texts in 29 languages and a light and a dark theme, built on [App-Kit](https://github.com/OpenLibsDev/app-kit).

It runs in the browser: files are processed on the device and are not uploaded anywhere. Free, no sign-up.

**Documentation in 29 languages:** [العربية](https://openlibs.dev/ar/lib/image-converter/) · [བོད་ཡིག](https://openlibs.dev/bo/lib/image-converter/) · [Català](https://openlibs.dev/ca/lib/image-converter/) · [Čeština](https://openlibs.dev/cs/lib/image-converter/) · [Deutsch](https://openlibs.dev/de/lib/image-converter/) · [English](https://openlibs.dev/en/lib/image-converter/) · [Español](https://openlibs.dev/es/lib/image-converter/) · [Euskara](https://openlibs.dev/eu/lib/image-converter/) · [فارسی](https://openlibs.dev/fa/lib/image-converter/) · [Français](https://openlibs.dev/fr/lib/image-converter/) · [עברית](https://openlibs.dev/he/lib/image-converter/) · [हिन्दी](https://openlibs.dev/hi/lib/image-converter/) · [Hrvatski](https://openlibs.dev/hr/lib/image-converter/) · [Magyar](https://openlibs.dev/hu/lib/image-converter/) · [Bahasa Indonesia](https://openlibs.dev/id/lib/image-converter/) · [Íslenska](https://openlibs.dev/is/lib/image-converter/) · [Italiano](https://openlibs.dev/it/lib/image-converter/) · [日本語](https://openlibs.dev/ja/lib/image-converter/) · [한국어](https://openlibs.dev/ko/lib/image-converter/) · [Polski](https://openlibs.dev/pl/lib/image-converter/) · [Português](https://openlibs.dev/pt/lib/image-converter/) · [Português (Brasil)](https://openlibs.dev/pt-BR/lib/image-converter/) · [Română](https://openlibs.dev/ro/lib/image-converter/) · [Русский](https://openlibs.dev/ru/lib/image-converter/) · [Shqip](https://openlibs.dev/sq/lib/image-converter/) · [Türkçe](https://openlibs.dev/tr/lib/image-converter/) · [Українська](https://openlibs.dev/uk/lib/image-converter/) · [简体中文](https://openlibs.dev/zh-Hans/lib/image-converter/) · [繁體中文](https://openlibs.dev/zh-Hant/lib/image-converter/)

## Install

```sh
npm install @openlibsdev/image-converter
```

The app also needs `@openlibsdev/app-kit` and `bootstrap`:

```sh
npm install @openlibsdev/app-kit bootstrap
```

Or install nothing: the import maps below load everything from jsDelivr.

## The library

```js
import ImageConverter from "@openlibsdev/image-converter";

const file = document.querySelector("input[type=file]").files[0];
const [image] = await ImageConverter.decodeFile(file);   // one item per page
const blob = await ImageConverter.convert(image, { format: "webp", quality: 0.8, resize: true, maxW: 800, maxH: 800 });
const name = ImageConverter.outputName(file.name, "webp");
```

Without a build step:

```html
<script type="module">
  import ImageConverter from "https://cdn.jsdelivr.net/npm/@openlibsdev/image-converter@1.1.0/+esm";
</script>
```

### Files loaded at run time

Some files are loaded only when they are needed (`@imagemagick/magick-wasm`, `@imagemagick/magick-wasm/magick.wasm`, `dejavu-fonts/`, `google-fonts/`, `imagetracerjs`, `jspdf`, `pdfjs-dist/build/pdf.worker.min.js`). The library finds them through the page's import map, so add these entries (or point them at your own copies):

```html
<script type="importmap">
{
  "imports": {
    "@imagemagick/magick-wasm": "https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.35/dist/index.js",
    "@imagemagick/magick-wasm/magick.wasm": "https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.35/dist/magick.wasm",
    "dejavu-fonts/": "https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/",
    "google-fonts/": "https://fonts.googleapis.com/",
    "imagetracerjs": "https://cdn.jsdelivr.net/npm/imagetracerjs@1.2.6/+esm",
    "jspdf": "https://cdn.jsdelivr.net/npm/jspdf@4.2.1/+esm",
    "pdfjs-dist/build/pdf.worker.min.js": "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js"
  }
}
</script>
```

### API

- `ImageConverter.APP` — Name, version and release date of the library: {name, version, created}.
- `ImageConverter.DEFAULT_FORMAT` — Output format used when none or an unknown one is given ("png").
- `ImageConverter.DEFAULT_SETTINGS` — Default settings.
- `ImageConverter.FILTERS` — Filters.
- `ImageConverter.FORMATS` — Output formats.
- `ImageConverter.canDecode(file)` — Whether a file can be opened.
- `ImageConverter.convert(image, settings)` — Converts an image with the settings and returns a Blob.
- `ImageConverter.decodeFile(file)` — Decodes a file into images, one per page: [{name, size, dataUrl, w, h}].
- `ImageConverter.normalizeFormat(fmt)` — Returns a known output format: also accepts old MIME names ("image/jpeg"); anything unknown becomes the default format.
- `ImageConverter.normalizeSettings(s)` — Fills in the missing settings.
- `ImageConverter.outputName(name, format)` — File name with the extension of the new format.
- `ImageConverter.projectData(settings)` — Settings as a project object to save: {app, version, settings}.
- `ImageConverter.readProject(data)` — Settings from a project object, or null when it is not a project of this converter.
- `ImageConverter.render(image, settings, background)` — Draws one queued picture on a canvas with its crop, resize, 90-degree turn, mirroring and filter applied: { canvas, ctx, w, h } (the page encodes it with the shared save block).
- `ImageConverter.setPdfWorkerUrl(url)` — Sets the address of the pdf.js worker.
- `ImageConverter.zip(items)` — Packs files into one ZIP Blob.

The full reference, in 29 languages: https://openlibs.dev/en/lib/image-converter/ · TypeScript types: `index.d.ts`.

## React, Vue and Svelte

Ready components, one file each: they draw when they mount, follow new props and clean up when they unmount.

- React 18 and 19: [`examples/react/ImageToWebp.jsx`](https://github.com/OpenLibsDev/image-converter/blob/main/examples/react/ImageToWebp.jsx)
- Vue 3 (`<script setup>`): [`examples/vue/ImageToWebp.vue`](https://github.com/OpenLibsDev/image-converter/blob/main/examples/vue/ImageToWebp.vue)
- Svelte 5 (runes): [`examples/svelte/ImageToWebp.svelte`](https://github.com/OpenLibsDev/image-converter/blob/main/examples/svelte/ImageToWebp.svelte)

Install the library with npm, and give the page the import map of the files it loads at run time (above). With server rendering (Next.js, Nuxt, SvelteKit), show the component only in the browser. On the [documentation page](https://openlibs.dev/en/lib/image-converter/#usage) each one opens as a ready Vite project on StackBlitz.

## The app

The whole app in a page of yours: Bootstrap 5.3 for the look, an import map for the modules, an element where the app goes.

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Image converter</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/css/bootstrap.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css">
  <script type="importmap">
  {
    "imports": {
      "@openlibsdev/image-converter": "https://cdn.jsdelivr.net/npm/@openlibsdev/image-converter@1.1.0/src/image-converter.js",
      "@openlibsdev/image-converter/ui": "https://cdn.jsdelivr.net/npm/@openlibsdev/image-converter@1.1.0/src/image-converter_ui.js",
      "@openlibsdev/image-converter/": "https://cdn.jsdelivr.net/npm/@openlibsdev/image-converter@1.1.0/",
      "@openlibsdev/image-forge": "https://cdn.jsdelivr.net/npm/@openlibsdev/image-forge@1.1.0/src/image-forge.js",
      "@openlibsdev/image-forge/ui": "https://cdn.jsdelivr.net/npm/@openlibsdev/image-forge@1.1.0/src/image-forge_ui.js",
      "@openlibsdev/image-forge/": "https://cdn.jsdelivr.net/npm/@openlibsdev/image-forge@1.1.0/",
      "@openlibsdev/app-kit": "https://cdn.jsdelivr.net/npm/@openlibsdev/app-kit@1.0.0/src/app-kit/app-kit.js",
      "@openlibsdev/app-kit/shared/": "https://cdn.jsdelivr.net/npm/@openlibsdev/app-kit@1.0.0/src/shared/",
      "@openlibsdev/font-forge": "https://cdn.jsdelivr.net/npm/@openlibsdev/font-forge@1.1.0/src/font-forge.js",
      "@openlibsdev/font-forge/ui": "https://cdn.jsdelivr.net/npm/@openlibsdev/font-forge@1.1.0/src/font-forge_ui.js",
      "@openlibsdev/font-forge/": "https://cdn.jsdelivr.net/npm/@openlibsdev/font-forge@1.1.0/",
      "@openlibsdev/text-to-speech": "https://cdn.jsdelivr.net/npm/@openlibsdev/text-to-speech@1.0.0/src/text-to-speech.js",
      "@openlibsdev/text-to-speech/ui": "https://cdn.jsdelivr.net/npm/@openlibsdev/text-to-speech@1.0.0/src/text-to-speech_ui.js",
      "@openlibsdev/text-to-speech/": "https://cdn.jsdelivr.net/npm/@openlibsdev/text-to-speech@1.0.0/",
      "@imagemagick/magick-wasm": "https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.35/dist/index.js",
      "@imagemagick/magick-wasm/magick.wasm": "https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.35/dist/magick.wasm",
      "@popperjs/core": "https://cdn.jsdelivr.net/npm/@popperjs/core@2.11.8/+esm",
      "@simonwep/pickr": "https://cdn.jsdelivr.net/npm/@simonwep/pickr@1.10.2/dist/pickr.min.mjs",
      "@simonwep/pickr/dist/themes/classic.min.css": "https://cdn.jsdelivr.net/npm/@simonwep/pickr@1.10.2/dist/themes/classic.min.css",
      "bootstrap": "https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/js/bootstrap.esm.min.js",
      "dejavu-fonts/": "https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/",
      "google-fonts/": "https://fonts.googleapis.com/",
      "harfbuzzjs": "https://cdn.jsdelivr.net/npm/harfbuzzjs@1.6.4/dist/index.mjs",
      "imagetracerjs": "https://cdn.jsdelivr.net/npm/imagetracerjs@1.2.6/+esm",
      "jspdf": "https://cdn.jsdelivr.net/npm/jspdf@4.2.1/+esm",
      "jszip": "https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm",
      "pdfjs-dist": "https://esm.sh/pdfjs-dist@3.11.174",
      "pdfjs-dist/build/pdf.worker.min.js": "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js"
    }
  }
  </script>
</head>
<body>
  <main class="container py-3">
    <div data-ol-mount></div>
  </main>
  <script type="module">
    import { init } from "@openlibsdev/image-converter/ui";
    const app = await init({ lang: "en" });
  </script>
</body>
</html>
```

`init(options)` builds the app and resolves with it (`App` in `ui.d.ts`):

- `lang` — the language of its texts, one of the 29 below; `"en"` by default;
- `mount` — where it goes: an element or a CSS selector; by default the element with `data-ol-mount`, else the end of `<body>`;
- `template` — the address of your own template (see below).

The running app: `app.setLang("de")`, `app.log("ok", "Done")`, `app.project()` (the project as an object), `app.exportProject()`, `app.openProject(data)`, `app.t(key)` …

### Language and theme

The texts come in 29 languages: `ar`, `bo`, `ca`, `cs`, `de`, `en`, `es`, `eu`, `fa`, `fr`, `he`, `hi`, `hr`, `hu`, `id`, `is`, `it`, `ja`, `ko`, `pl`, `pt`, `pt-BR`, `ro`, `ru`, `sq`, `tr`, `uk`, `zh-Hans`, `zh-Hant`. Switch without a reload with `app.setLang(code)` or with the event the OpenLibs apps listen to:

```js
document.dispatchEvent(new CustomEvent("app:lang", { detail: { code: "de" } }));
```

The app sets `<html lang dir>`: Arabic, Hebrew and Persian go right to left.

The light or dark look is Bootstrap's `data-bs-theme` on `<html>`. After you switch it, tell the app, so that what it draws itself (canvases, previews) follows:

```js
document.documentElement.setAttribute("data-bs-theme", "dark");
document.dispatchEvent(new CustomEvent("app:theme", { detail: { mode: "dark", dark: true } }));
```

### The template

The app's markup is `src/image-converter_tpl.html`: blocks (`<template data-block="name">`) that go into App-Kit's frame — the title bar, the toolbar, the "Settings" and "Result" cards, the windows. Its texts are keys (`data-i18n="key"`), filled from `src/locales/<lang>.json`.

- **One block of your own**: put `<template data-block="name">…</template>` into your page; the app takes it instead of its own.
- **A template of your own**: copy `src/image-converter_tpl.html`, change it, and pass its address: `init({ template: "/my/image-converter_tpl.html" })`.
- **Only some blocks**: a template that builds on this one gives only the blocks it changes: `<template data-extends="@openlibsdev/image-converter/src/image-converter_tpl.html"></template>` and then its blocks (the address is found through the import map).

Keep the `id` and `data-*` attributes the code uses; the classes and the layout are yours. The common styles are `src/shared/layout.css` of App-Kit (linked by the app when the page does not), its own are in `src/image-converter.css`.

### Working offline

The toolbar gets an **Offline** button: it keeps the app and everything it needs on the device, so the app opens and works without the network. It needs one file on your site, App-Kit's service worker: copy `src/app-kit/offline-worker.js` of `@openlibsdev/app-kit` next to your page as `sw.js` and register it there:

```html
<script>
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
</script>
```

Without it there is no button, so a page never shows one that cannot work. The worker serves only the files the button kept (your site's files from the network first, so an update is never mixed with old code; the kept copy only without the network); every other request of your site goes to the network as before. The button's texts come in the 29 languages.

### Demo

`demo/index.html` is a page with the app, a light / dark switch and a language menu. Serve the package folder and open it:

```sh
npx serve .
# then http://localhost:3000/demo/
```

It loads the package's own files from `../src/` and the rest from jsDelivr. Its `sw.js` is App-Kit's worker: the Offline button works there too.

## Dependencies

| Package | Version | License |
|---|---|---|
| [@imagemagick/magick-wasm](https://github.com/dlemstra/magick-wasm) | 0.0.35 | Apache-2.0 |
| [@popperjs/core](https://github.com/floating-ui/floating-ui) | 2.11.8 | MIT |
| [@simonwep/pickr](https://github.com/simonwep/pickr#readme) | 1.10.2 | MIT |
| [bootstrap](https://getbootstrap.com/) | 5.3.9 | MIT |
| [bootstrap-icons](https://icons.getbootstrap.com/) | 1.11.3 | MIT |
| [dejavu-fonts-ttf](https://dejavu-fonts.github.io/) | 2.37.3 | Bitstream-Vera |
| [Google Fonts](https://fonts.google.com/) |  | OFL-1.1 (each font its own) |
| [harfbuzzjs](https://harfbuzz.github.io/harfbuzzjs) | 1.6.4 | MIT |
| [imagetracerjs](https://github.com/jankovicsandras/imagetracerjs#readme) | 1.2.6 | Unlicense |
| [jspdf](https://github.com/parallax/jsPDF) | 4.2.1 | MIT |
| [jszip](https://github.com/Stuk/jszip) | 3.10.1 | (MIT OR GPL-3.0-or-later) |
| [pdfjs-dist](https://mozilla.github.io/pdf.js/) | 3.11.174 | Apache-2.0 |

Each is loaded from its own address (jsDelivr, esm.sh, unpkg or the import map you give); this package holds none of their files.

## Contributing

Bug reports, ideas and better translations are welcome: see [CONTRIBUTING.md](https://github.com/OpenLibsDev/image-converter/blob/main/CONTRIBUTING.md). A security problem: please report it privately, as [SECURITY.md](https://github.com/OpenLibsDev/image-converter/blob/main/SECURITY.md) says.

## License

MIT © 2026 OpenLibs team · [openlibs.dev](https://openlibs.dev)
