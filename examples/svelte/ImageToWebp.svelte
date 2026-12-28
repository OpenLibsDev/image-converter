<script>
  import ImageConverter from "@openlibsdev/image-converter";

  let { quality = 0.8, maxSize = 800 } = $props();
  let file = $state(null);
  let out = $state(null);   // { name, blob }

  // decode any image (HEIC, PSD, TIFF, PDF … too) and convert it to WebP
  $effect(() => {
    const f = file, q = quality, max = maxSize;
    if (!f) return;
    let live = true;
    (async () => {
      const [image] = await ImageConverter.decodeFile(f);   // one item per page
      const blob = await ImageConverter.convert(image, { format: "webp", quality: q, resize: true, maxW: max, maxH: max });
      if (live) out = { name: ImageConverter.outputName(f.name, "webp"), blob };
    })();
    return () => { live = false; };
  });

  // a URL for the link and the picture, freed when the result changes
  let url = $derived(out && URL.createObjectURL(out.blob));
  $effect(() => {
    const u = url;
    return () => u && URL.revokeObjectURL(u);
  });
</script>

<input type="file" accept="image/*,.heic,.psd,.tif,.tiff,.pdf" onchange={e => (file = e.target.files[0] || null)} />
{#if out}
  <p>
    <a href={url} download={out.name}>{out.name}</a> · {out.blob.size} bytes<br />
    <img src={url} alt="" style="max-width: 100%" />
  </p>
{/if}
