# ImageConverter

**Image conversion: decode raster images, HEIC and PDF pages; crop, resize, rotate, flip, filter, reach a target file size; encode to 20+ formats; pack many files into a ZIP.**

[Live demo](https://openlibs.dev/en/app/image-converter/) · [Documentation](https://openlibs.dev/en/lib/image-converter/) · [npm](https://www.npmjs.com/package/@openlibsdev/image-converter) · [All packages of @openlibsdev](https://www.npmjs.com/org/openlibsdev) · [All OpenLibs libraries](https://openlibs.dev/en/lib/)

An ES module without a UI, the engine of the free [Image converter app](https://openlibs.dev/en/app/image-converter/) on OpenLibs. It runs in the browser; files are processed locally and are not uploaded anywhere. The library has no interface texts, so the language of your UI is up to you.

## Install

```sh
npm install @openlibsdev/image-converter
```

```js
import ImageConverter from "@openlibsdev/image-converter";
```

Or straight in a page, without a build step (jsDelivr resolves the dependencies):

```html
<script type="module">
  import ImageConverter from "https://cdn.jsdelivr.net/npm/@openlibsdev/image-converter@1.0.0/+esm";
</script>
```

### Files loaded at run time

The library loads some files only when they are needed (`pdfjs-dist/build/pdf.worker.min.js`, `@imagemagick/magick-wasm/magick.wasm`, `google-fonts/`, `dejavu-fonts/`). It finds them through the page's import map, so add these entries (or point them at your own copies):

```html
<script type="importmap">
{
  "imports": {
    "pdfjs-dist/build/pdf.worker.min.js": "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js",
    "@imagemagick/magick-wasm/magick.wasm": "https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.35/dist/magick.wasm",
    "google-fonts/": "https://fonts.googleapis.com/",
    "dejavu-fonts/": "https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/"
  }
}
</script>
```

## Usage

```js
import ImageConverter from "@openlibsdev/image-converter";

const file = document.querySelector("input[type=file]").files[0];
const [image] = await ImageConverter.decodeFile(file);   // one item per page
const blob = await ImageConverter.convert(image, { format: "webp", quality: 0.8, resize: true, maxW: 800, maxH: 800 });
const name = ImageConverter.outputName(file.name, "webp");
```

## API

- `ImageConverter.decodeFile(file)` — Decodes a file into images, one per page: [{name, size, dataUrl, w, h}].
- `ImageConverter.convert(image, settings)` — Converts an image with the settings and returns a Blob.
- `ImageConverter.zip(items)` — Packs files into one ZIP Blob.
- `ImageConverter.canDecode(file)` — Whether a file can be opened.
- `ImageConverter.normalizeSettings(s)` — Fills in the missing settings.
- `ImageConverter.outputName(name, format)` — File name with the extension of the new format.
- `ImageConverter.FORMATS` — Output formats.
- `ImageConverter.FILTERS` — Filters.
- `ImageConverter.DEFAULT_SETTINGS` — Default settings.
- `ImageConverter.setPdfWorkerUrl(url)` — Sets the address of the pdf.js worker.
- `ImageConverter.APP` — Name, version and release date of the library: {name, version, created}.
- `ImageConverter.DEFAULT_FORMAT` — Output format used when none or an unknown one is given ("png").
- `ImageConverter.normalizeFormat(fmt)` — Returns a known output format: also accepts old MIME names ("image/jpeg"); anything unknown becomes the default format.
- `ImageConverter.projectData(settings)` — Settings as a project object to save: {app, version, settings}.
- `ImageConverter.readProject(data)` — Settings from a project object, or null when it is not a project of this converter.
- `ImageConverter.render(image, settings, background)` — Draws one queued picture on a canvas with its crop, resize, 90-degree turn, mirroring and filter applied: { canvas, ctx, w, h } (the page encodes it with the shared save block).


The full reference, in 29 languages: https://openlibs.dev/en/lib/image-converter/ · TypeScript types: `index.d.ts`.


## Dependencies

| Package | Version | License |
|---|---|---|

| `@openlibsdev/image-forge` | `^1.0.0` | MIT |
| `jszip` | `^3.10.1` | (MIT OR GPL-3.0-or-later) |
| `pdfjs-dist` | `^3.11.174` | Apache-2.0 |


Every third-party component and its license: https://openlibs.dev/en/licenses/


## Browser support

Current Chrome, Edge, Firefox and Safari (desktop and mobile). The library is an ES module and needs a browser or a bundler that resolves bare imports.


## License

MIT © OpenLibsDev. Third-party dependencies keep their own licenses (listed above).
