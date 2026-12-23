// Type definitions for @openlibsdev/image-converter 1.1.0: the library (src/image-converter.js).
// Made from the library's own exports. Documentation: https://openlibs.dev/en/lib/image-converter/

/** Image conversion: decode raster images, HEIC and PDF pages; crop, resize, rotate, flip, filter, reach a target file size; encode to 20+ formats; pack many files into a ZIP. */
declare const ImageConverter: {
  /** Name, version and release date of the library: {name, version, created}. */
  readonly APP: { readonly name: string; readonly version: string; readonly created?: string; readonly [key: string]: any };
  /** Output format used when none or an unknown one is given ("png"). */
  readonly DEFAULT_FORMAT: string;
  /** Default settings. */
  readonly DEFAULT_SETTINGS: Record<string, any>;
  /** Filters. */
  readonly FILTERS: Record<string, any>;
  /** Output formats. */
  readonly FORMATS: Record<string, any>;
  /** Whether a file can be opened. */
  readonly canDecode: (file?: any) => any;
  /** Converts an image with the settings and returns a Blob. */
  readonly convert: (image?: any, settings?: any) => Promise<any>;
  /** Decodes a file into images, one per page: [{name, size, dataUrl, w, h}]. */
  readonly decodeFile: (file?: any) => Promise<any>;
  /** Returns a known output format: also accepts old MIME names ("image/jpeg"); anything unknown becomes the default format. */
  readonly normalizeFormat: (fmt?: any) => any;
  /** Fills in the missing settings. */
  readonly normalizeSettings: (s?: any) => any;
  /** File name with the extension of the new format. */
  readonly outputName: (name?: any, format?: any) => any;
  /** Settings as a project object to save: {app, version, settings}. */
  readonly projectData: (settings?: any) => any;
  /** Settings from a project object, or null when it is not a project of this converter. */
  readonly readProject: (data?: any) => any;
  /** Draws one queued picture on a canvas with its crop, resize, 90-degree turn, mirroring and filter applied: { canvas, ctx, w, h } (the page encodes it with the shared save block). */
  readonly render: (image?: any, settings?: any, background?: any) => Promise<any>;
  /** Sets the address of the pdf.js worker. */
  readonly setPdfWorkerUrl: (url?: any) => any;
  /** Packs files into one ZIP Blob. */
  readonly zip: (items?: any) => Promise<any>;
};
export default ImageConverter;

export declare const APP: typeof ImageConverter["APP"];
export declare const DEFAULT_FORMAT: typeof ImageConverter["DEFAULT_FORMAT"];
export declare const DEFAULT_SETTINGS: typeof ImageConverter["DEFAULT_SETTINGS"];
export declare const FILTERS: typeof ImageConverter["FILTERS"];
export declare const FORMATS: typeof ImageConverter["FORMATS"];
export declare const canDecode: typeof ImageConverter["canDecode"];
export declare const convert: typeof ImageConverter["convert"];
export declare const decodeFile: typeof ImageConverter["decodeFile"];
export declare const normalizeFormat: typeof ImageConverter["normalizeFormat"];
export declare const normalizeSettings: typeof ImageConverter["normalizeSettings"];
export declare const outputName: typeof ImageConverter["outputName"];
export declare const projectData: typeof ImageConverter["projectData"];
export declare const readProject: typeof ImageConverter["readProject"];
export declare const render: typeof ImageConverter["render"];
export declare const setPdfWorkerUrl: typeof ImageConverter["setPdfWorkerUrl"];
export declare const zip: typeof ImageConverter["zip"];
