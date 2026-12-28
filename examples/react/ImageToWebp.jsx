import { useEffect, useState } from "react";
import ImageConverter from "@openlibsdev/image-converter";

export default function ImageToWebp({ quality = 0.8, maxSize = 800 }) {
  const [file, setFile] = useState(null);
  const [out, setOut] = useState(null);   // { name, blob }
  const [url, setUrl] = useState(null);

  // decode any image (HEIC, PSD, TIFF, PDF … too) and convert it to WebP
  useEffect(() => {
    if (!file) return;
    let live = true;
    (async () => {
      const [image] = await ImageConverter.decodeFile(file);   // one item per page
      const blob = await ImageConverter.convert(image, { format: "webp", quality, resize: true, maxW: maxSize, maxH: maxSize });
      if (live) setOut({ name: ImageConverter.outputName(file.name, "webp"), blob });
    })();
    return () => { live = false; };
  }, [file, quality, maxSize]);

  // a URL for the link and the picture, freed when the result changes
  useEffect(() => {
    if (!out) return;
    const u = URL.createObjectURL(out.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [out]);

  return (
    <>
      <input type="file" accept="image/*,.heic,.psd,.tif,.tiff,.pdf" onChange={e => setFile(e.target.files[0] || null)} />
      {out && url && (
        <p>
          <a href={url} download={out.name}>{out.name}</a> · {out.blob.size} bytes<br />
          <img src={url} alt="" style={{ maxWidth: "100%" }} />
        </p>
      )}
    </>
  );
}
