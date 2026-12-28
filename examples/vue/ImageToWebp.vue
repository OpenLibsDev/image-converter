<script setup>
import { ref, watch, watchEffect } from "vue";
import ImageConverter from "@openlibsdev/image-converter";

const props = defineProps({ quality: { type: Number, default: 0.8 }, maxSize: { type: Number, default: 800 } });
const file = ref(null);
const out = ref(null);   // { name, blob }
const url = ref(null);

// decode any image (HEIC, PSD, TIFF, PDF … too) and convert it to WebP
watchEffect(async onCleanup => {
  const f = file.value, { quality, maxSize } = props;
  if (!f) return;
  let live = true;
  onCleanup(() => { live = false; });
  const [image] = await ImageConverter.decodeFile(f);   // one item per page
  const blob = await ImageConverter.convert(image, { format: "webp", quality, resize: true, maxW: maxSize, maxH: maxSize });
  if (live) out.value = { name: ImageConverter.outputName(f.name, "webp"), blob };
});

// a URL for the link and the picture, freed when the result changes
watch(out, (o, _, onCleanup) => {
  if (!o) return;
  const u = URL.createObjectURL(o.blob);
  url.value = u;
  onCleanup(() => URL.revokeObjectURL(u));
});
</script>

<template>
  <input type="file" accept="image/*,.heic,.psd,.tif,.tiff,.pdf" @change="file = $event.target.files[0] || null" />
  <p v-if="out && url">
    <a :href="url" :download="out.name">{{ out.name }}</a> · {{ out.blob.size }} bytes<br />
    <img :src="url" alt="" style="max-width: 100%" />
  </p>
</template>
